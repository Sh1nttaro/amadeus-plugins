// Mobile access bridge for amadeus-notes: an optional LAN HTTP server that serves
// the plugin's own API (the same handlers the DSH webServer gets) plus a standalone
// mobile shell, behind a per-install token. Disabled by default and managed from the
// page via /amadeus-notes/mobile (see src/mobile-dialog.jsx). The data stays where it
// always was: tasks.json, widgets.json, desktop.json and media/ in the store folder,
// so the phone, DSH and the agent all edit the same files.
import http from 'node:http';
import net from 'node:net';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_DIR = path.join(__dirname, '..', 'mobile');
const CLIENT_FILE = path.join(__dirname, 'client.js');

export const MOBILE_ROUTE = '/amadeus-notes/mobile';
export const DEFAULT_MOBILE_PORT = 19390;
const COOKIE_NAME = 'an-mobile';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
const TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/;
const ENTRY_RE = /^\/m\/([A-Za-z0-9_-]+)\/?$/;

const SHELL_HEADERS_HTML = 'text/html; charset=utf-8';
const JS_TYPE = 'application/javascript; charset=utf-8';

// Public files of the mobile shell; everything else needs the token cookie.
const STATIC_FILES = new Map([
  ['/', { file: path.join(MOBILE_DIR, 'index.html'), type: SHELL_HEADERS_HTML }],
  ['/manifest.webmanifest', { file: path.join(MOBILE_DIR, 'manifest.webmanifest'), type: 'application/manifest+json; charset=utf-8' }],
  ['/sw.js', { file: path.join(MOBILE_DIR, 'sw.js'), type: JS_TYPE }],
  ['/icons/icon-192.png', { file: path.join(MOBILE_DIR, 'icon-192.png'), type: 'image/png' }],
  ['/icons/icon-512.png', { file: path.join(MOBILE_DIR, 'icon-512.png'), type: 'image/png' }],
  ['/vendor/react.js', { file: path.join(MOBILE_DIR, 'vendor', 'react.production.min.js'), type: JS_TYPE }],
  ['/vendor/react-dom.js', { file: path.join(MOBILE_DIR, 'vendor', 'react-dom.production.min.js'), type: JS_TYPE }],
  ['/vendor/jsx-runtime.js', { file: path.join(MOBILE_DIR, 'jsx-runtime.js'), type: JS_TYPE }],
  ['/vendor/loader.js', { file: path.join(MOBILE_DIR, 'loader.js'), type: JS_TYPE }],
  ['/vendor/boot.js', { file: path.join(MOBILE_DIR, 'boot.js'), type: JS_TYPE }],
  ['/vendor/client.js', { file: CLIENT_FILE, type: JS_TYPE }],
]);

const UNAUTHORIZED_HTML = [
  '<!doctype html><html lang="ru"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  '<title>Нужна ссылка</title></head>',
  '<body style="margin:0;padding:28px 20px;font-family:system-ui,sans-serif;line-height:1.5;color:#0f1115;background:#fff">',
  '<h3 style="margin:0 0 8px;font-size:17px">Нужна ссылка с токеном</h3>',
  '<p style="margin:0;color:#61666b;font-size:14px">Откройте ссылку из DSH: «Задачи и виджеты» → «С телефоном» → QR-код или список адресов.</p>',
  '</body></html>',
].join('');

// ------------------------------------------------------------------ config
export function generateMobileToken() {
  return randomBytes(24).toString('base64url');
}

function validPort(port) {
  return Number.isInteger(port) && port >= 1024 && port <= 65535;
}

/** Fills in defaults, so a hand-edited mobile.json can never break the bridge. */
export function normalizeMobileConfig(raw) {
  const port = Number(raw && raw.port);
  const token = raw && typeof raw.token === 'string' && TOKEN_RE.test(raw.token) ? raw.token : '';
  return {
    enabled: !!(raw && raw.enabled === true && token),
    port: validPort(port) ? port : DEFAULT_MOBILE_PORT,
    token,
  };
}

function readConfig(file) {
  try { return normalizeMobileConfig(JSON.parse(readFileSync(file, 'utf8'))); }
  catch { return normalizeMobileConfig(null); }
}

function writeConfig(file, config) {
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  writeFileSync(tmp, JSON.stringify(config, null, 2), 'utf8');
  renameSync(tmp, file);
}

// ------------------------------------------------------------------ addresses
function isTailscaleIp(ip) {
  const parts = String(ip || '').split('.').map(Number);
  return parts.length === 4 && parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127;
}

/** Every LAN/Tailscale IPv4 address a phone on the same network can open. */
export function mobileUrls(port, token, interfaces = networkInterfaces()) {
  if (!token) return [];
  const urls = [];
  for (const list of Object.values(interfaces || {})) {
    for (const item of list || []) {
      if (!item || (item.family !== 'IPv4' && item.family !== 4) || item.internal) continue;
      urls.push({
        label: isTailscaleIp(item.address) ? 'Tailscale' : 'Локальная сеть',
        ip: item.address,
        url: `http://${item.address}:${port}/m/${token}`,
      });
    }
  }
  // Home Wi-Fi first, Tailscale (outside home) after it.
  return urls.sort((a, b) => Number(b.ip.startsWith('192.168.')) - Number(a.ip.startsWith('192.168.')));
}

// ------------------------------------------------------------------ http helpers
function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve) => {
    let buf = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => { buf += chunk; if (buf.length > 4 * 1024 * 1024) req.destroy(); });
    req.on('end', () => { try { const v = buf ? JSON.parse(buf) : {}; resolve(v && typeof v === 'object' ? v : {}); } catch { resolve({}); } });
    req.on('close', () => resolve({}));
  });
}

function methodNotAllowed(res, allow) {
  res.writeHead(405, { allow });
  res.end();
}

/** True when something already accepts connections on 127.0.0.1:port. */
function portAnswers(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port });
    const done = (busy) => { socket.destroy(); resolve(busy); };
    socket.setTimeout(400, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

function tokenEquals(candidate, expected) {
  if (!expected || typeof candidate !== 'string') return false;
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

function cookieValue(header, name) {
  for (const part of String(header || '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return '';
}

function sendUnauthorized(req, res, wantsHtml) {
  if (wantsHtml) {
    res.writeHead(401, { 'content-type': SHELL_HEADERS_HTML, 'cache-control': 'no-store' });
    res.end(UNAUTHORIZED_HTML);
    return;
  }
  sendJson(res, 401, { ok: false, error: 'Нужна ссылка с токеном из DSH' });
}

function serveStatic(req, res, entry) {
  let body;
  try { body = readFileSync(entry.file); }
  catch { sendJson(res, 404, { ok: false, error: 'Файл не найден' }); return; }
  res.writeHead(200, {
    'content-type': entry.type,
    'content-length': String(body.length),
    'cache-control': entry.type === SHELL_HEADERS_HTML ? 'no-store' : 'no-cache',
    'x-content-type-options': 'nosniff',
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

// ------------------------------------------------------------------ bridge
/**
 * Creates the mobile bridge over a store and its API routes.
 * `routes` is the array returned by buildRoutes() in lib/index.js.
 */
export function createMobileBridge({ store, routes = [], dir = store.dir, interfaces } = {}) {
  const configFile = path.join(dir, 'mobile.json');
  let config = readConfig(configFile);
  let server = null;
  let lastError = '';

  function persist(next) {
    config = next;
    try { writeConfig(configFile, config); }
    catch (e) { lastError = 'Не удалось сохранить настройки: ' + String((e && e.message) || e); }
  }

  // `interfaces` may be a snapshot object (tests) or a getter (so newly joined Wi-Fi is picked up).
  function currentInterfaces() {
    if (typeof interfaces === 'function') return interfaces();
    return interfaces || networkInterfaces();
  }

  function status() {
    return {
      ok: true,
      enabled: config.enabled,
      running: !!server,
      port: server ? server.address().port : config.port,
      token: config.token,
      urls: mobileUrls(config.port, config.token, currentInterfaces()),
      error: lastError,
    };
  }

  function fail(message) {
    return { ...status(), ok: false, error: message || lastError || 'Ошибка' };
  }

  function authorize(req) {
    return tokenEquals(cookieValue(req.headers.cookie, COOKIE_NAME), config.token)
      || tokenEquals(String(req.headers['x-an-token'] || ''), config.token);
  }

  function findRoute(pathname) {
    for (const route of routes) {
      if (route.kind === 'prefix') {
        if (pathname === route.path || pathname.startsWith(route.path + '/')) return route;
      } else if (pathname === route.path) return route;
    }
    return null;
  }

  // Same CSRF rules as the DSH routes: no cross-site requests, no non-JSON POSTs.
  function callRoute(req, res, route) {
    const foreign = String(req.headers['sec-fetch-site'] || '') === 'cross-site';
    const plain = req.method === 'POST' && !route.raw && !/^application\/json\b/i.test(String(req.headers['content-type'] || ''));
    if (foreign || plain) { req.resume(); sendJson(res, 403, { ok: false, error: 'forbidden' }); return; }
    Promise.resolve()
      .then(() => route.handler(req, res))
      .catch((e) => { if (!res.headersSent) sendJson(res, 200, { ok: false, error: String((e && e.message) || e) }); else res.destroy(); });
  }

  function handleRequest(req, res) {
    let pathname;
    try { pathname = new URL(req.url || '/', 'http://amadeus.local').pathname; }
    catch { sendJson(res, 400, { ok: false, error: 'Некорректный адрес' }); return; }

    // The link from the QR code: exchange the token for an HttpOnly cookie once.
    const entry = ENTRY_RE.exec(pathname);
    if (entry) {
      if (req.method !== 'GET' && req.method !== 'HEAD') { methodNotAllowed(res, 'GET, HEAD'); return; }
      if (!tokenEquals(entry[1], config.token)) { sendUnauthorized(req, res, String(req.headers.accept || '').includes('text/html')); return; }
      res.writeHead(302, {
        'set-cookie': `${COOKIE_NAME}=${config.token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE}`,
        'cache-control': 'no-store',
        location: '/',
      });
      res.end();
      return;
    }

    const wantsHtml = pathname === '/' || String(req.headers.accept || '').includes('text/html');
    if (!authorize(req)) { sendUnauthorized(req, res, wantsHtml); return; }

    const asset = STATIC_FILES.get(pathname);
    if (asset) {
      if (req.method !== 'GET' && req.method !== 'HEAD') { methodNotAllowed(res, 'GET, HEAD'); return; }
      serveStatic(req, res, asset);
      return;
    }

    const route = findRoute(pathname);
    if (route) { callRoute(req, res, route); return; }
    sendJson(res, 404, { ok: false, error: 'Не найдено' });
  }

  async function startServer() {
    if (server) return;
    // Windows lets a 0.0.0.0 bind coexist with an existing 127.0.0.1 listener
    // (for example DSH itself), so ask loopback first and treat an answer as busy.
    if (await portAnswers(config.port)) {
      lastError = 'Порт ' + config.port + ' уже занят';
      throw new Error(lastError);
    }
    return new Promise((resolve, reject) => {
      const srv = http.createServer(handleRequest);
      srv.on('clientError', (_err, socket) => { try { socket.destroy(); } catch {} });
      let settled = false;
      srv.once('error', (e) => {
        lastError = e && e.code === 'EADDRINUSE' ? 'Порт ' + config.port + ' уже занят' : String((e && e.message) || e);
        if (!settled) { settled = true; reject(new Error(lastError)); }
      });
      srv.listen(config.port, '0.0.0.0', () => {
        settled = true;
        server = srv;
        lastError = '';
        resolve();
      });
    });
  }

  function stopServer() {
    if (!server) return Promise.resolve();
    const srv = server;
    server = null;
    return new Promise((resolve) => {
      srv.close(() => resolve());
      if (typeof srv.closeAllConnections === 'function') srv.closeAllConnections();
    });
  }

  async function handleOp(body) {
    const op = body && body.op;
    lastError = '';
    if (op === 'enable') {
      const port = body.port === undefined ? config.port : Number(body.port);
      if (!validPort(port)) return fail('Порт должен быть целым числом от 1024 до 65535.');
      const token = config.token || generateMobileToken();
      persist({ enabled: true, port, token });
      try { await startServer(); }
      catch (e) {
        const message = lastError || String((e && e.message) || e);
        persist({ ...config, enabled: false });
        return fail(message);
      }
      return status();
    }
    if (op === 'disable') {
      persist({ ...config, enabled: false });
      await stopServer();
      return status();
    }
    if (op === 'rotate') {
      persist({ ...config, token: generateMobileToken() });
      return status();
    }
    if (op === 'port') {
      const port = Number(body.port);
      if (!validPort(port)) return fail('Порт должен быть целым числом от 1024 до 65535.');
      const previous = config;
      const wasRunning = !!server;
      if (wasRunning) await stopServer();
      persist({ ...config, port });
      if (config.enabled) {
        try { await startServer(); }
        catch (e) {
          const message = lastError || String((e && e.message) || e);
          persist(previous);
          if (wasRunning) { try { await startServer(); } catch {} }
          return fail(message);
        }
      }
      return status();
    }
    return fail('Неизвестная операция: ' + String(op));
  }

  /** Starts the server at DSH startup when the bridge was left enabled. */
  function restore() {
    if (!config.enabled || server) return Promise.resolve();
    return startServer().catch(() => {});
  }

  return {
    status,
    handleOp,
    start: startServer,
    stop: stopServer,
    restore,
    urls: () => mobileUrls(config.port, config.token, currentInterfaces()),
  };
}

/** Same-origin control route for the DSH page: GET status, POST { op }. */
export function createMobileControlRoute(mobile) {
  return {
    kind: 'exact',
    path: MOBILE_ROUTE,
    handler: async (req, res) => {
      if (req.method === 'GET') { sendJson(res, 200, mobile.status()); return; }
      if (req.method !== 'POST') { methodNotAllowed(res, 'GET, POST'); return; }
      const body = await readJson(req);
      sendJson(res, 200, await mobile.handleOp(body));
    },
  };
}
