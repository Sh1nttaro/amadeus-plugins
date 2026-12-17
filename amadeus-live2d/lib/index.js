import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readdirSync, existsSync, readFileSync, writeFileSync, mkdirSync, createReadStream, createWriteStream, mkdtempSync, rmSync, statSync, openSync, readSync, closeSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, basename, extname, sep } from 'node:path';
import { defineTool } from '@deepseek-ai/dsh-tools';

const name = 'amadeus-live2d';
const inject = ['tools'];

const COMPANION_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'companion');

let port = 0;
let companion = null;
let activeModelId = '';
/** The companion's saved settings: while it is switched off it is not even running. */
function saved() { try { return JSON.parse(readFileSync(join(COMPANION_DIR, 'settings.json'), 'utf8')) || {}; } catch { return {}; } }
let speakLog = [];
function logSpeak(entry) { speakLog.push(entry); if (speakLog.length > 100) speakLog.shift(); }

// The companion only listens to us: a random token in its environment, sent with every request.
const TOKEN = randomBytes(24).toString('hex');

function electronBinary() {
  // A standalone Electron from the shared runtime folder (setup/install-runtime.ps1 puts it there):
  // the DSH binary itself cannot be used — its single-instance lock makes it exit at once.
  const runtime = process.env.AMADEUS_RUNTIME || 'W:\\amadeus-runtime';
  const cand = process.env.AMADEUS_COMPANION_ELECTRON || join(runtime, 'electron', 'electron.exe');
  if (!existsSync(cand)) throw new Error('Не найден Electron (' + cand + '). Установите runtime: amadeus-live2d\\setup\\install-runtime.ps1');
  return cand;
}

let starting = null;
let failedAt = 0;
const RETRY_AFTER_MS = 10000;
const EXIT_SOFTWARE = 75;                                        // the companion gave the GPU up: start it again at once
process.once('exit', () => { try { companion?.kill(); } catch {} });

function ensureCompanion() {
  if (companion && port > 0) return Promise.resolve();
  if (starting) return starting;
  if (Date.now() - failedAt < RETRY_AFTER_MS) return Promise.reject(new Error('Компаньон Live2D недоступен, повторю попытку чуть позже.'));
  starting = new Promise((resolve, reject) => {
    const env = { ...process.env, AMADEUS_PARENT_PID: String(process.pid), AMADEUS_TOKEN: TOKEN };
    if (providerKey && !env.LITELLM_API_KEY) env.LITELLM_API_KEY = providerKey;
    delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(electronBinary(), [COMPANION_DIR], { stdio: ['ignore', 'pipe', 'pipe'], env, windowsHide: true });
    companion = child;
    const fail = (e) => {
      clearTimeout(timer);
      failedAt = Date.now();
      try { child.kill(); } catch {}
      reject(e);
    };
    const timer = setTimeout(() => fail(new Error('Компаньон Live2D не запустился (таймаут).')), 30000);
    let buf = '';
    const onData = (chunk) => {
      buf = (buf + chunk.toString()).slice(-4096);
      const m = buf.match(/\{"type":"ready","port":(\d+)\}/);
      if (m) {
        port = Number(m[1]);
        clearTimeout(timer);
        child.stdout.off('data', onData);
        child.stdout.resume();
        resolve();
      }
    };
    child.stdout.on('data', onData);
    child.stderr.resume();
    child.on('error', fail);
    child.on('exit', (code) => {
      if (companion === child) { companion = null; port = 0; }
      if (code === EXIT_SOFTWARE) { failedAt = 0; setTimeout(() => ensureCompanion().catch(() => {}), 300); }
    });
  }).catch((e) => { failedAt = Date.now(); throw e; }).finally(() => { starting = null; });
  return starting;
}

async function httpOnce(path, body, timeoutMs = 30000) {
  await ensureCompanion();
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'x-amadeus-token': TOKEN, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ac.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (data.ok === false) throw new Error(data.error || 'Ошибка компаньона Live2D.');
    return data;
  } finally {
    clearTimeout(t);
  }
}
/** Switched off, the companion ends by itself; a request that met it ending goes to a new one. */
async function http(path, body, timeoutMs = 30000) {
  try { return await httpOnce(path,body,timeoutMs); }
  catch (e) {
    if (/^\/(chat-message|chat-requeue|speak|provider)\b/.test(path)) throw e;   // background traffic never wakes it up
    if (!(e instanceof TypeError) || saved().hidden !== true) throw e;       // TypeError: no connection (an answer with an error is an Error)
    for (let i = 0; i < 40 && companion; i++) await new Promise((r) => setTimeout(r, 100));
    return httpOnce(path,body,timeoutMs);
  }
}

// What a tool step looks like to a person: the agent's raw tool names are not speech.
const TOOL_STATUS = [
  [/^(Read|NotebookRead)$/, 'читаю файл'],
  [/^(Write|MultiEdit|Edit|NotebookEdit)$/, 'правлю файл'],
  [/^Bash$/, 'запускаю команду'],
  [/^(Grep|Glob)$/, 'ищу в проекте'],
  [/^(WebFetch|WebSearch)$/, 'смотрю в интернете'],
  [/^(Task|Agent)$/, 'запускаю подагента'],
  [/^TodoWrite$/, 'планирую шаги'],
];
function toolStatus(name) {
  const raw = String(name || '').trim();
  if (!raw) return 'Работаю…';
  for (const [re, label] of TOOL_STATUS) if (re.test(raw)) return label;
  if (raw.startsWith('mcp__')) { const [, server = '', ...rest] = raw.split('__'); return `${server}: ${rest.join('__')}`; }
  return raw;
}
// Her own cosmetic tools: showing an emotion is not a work step, so the bubble stays on the previous phase.
const COSMETIC_TOOLS = new Set(['live2d_act', 'live2d_speak', 'live2d_wear', 'list_live2d_actions', 'list_live2d_props', 'list_live2d_characters', 'load_live2d_model']);

// The agent's reply, streamed into the companion: phases (connecting/thinking/tool/answer) + the text.
// This is the only feed: it knows which chat (session) a text belongs to.
function trackAgentSpeech(ctx) {
  if (typeof ctx.on !== 'function') return;
  const trackers = new Map();
  const forAgent = (agent) => {
    const id = (agent && agent.session && agent.session.id) || (agent && agent.id) || 'default';
    let t = trackers.get(id);
    if (!t) { t = { id: String(id), speech: '', phase: 'idle', status: '', lastAt: 0, fresh: true, out: [], sending: false }; trackers.set(id, t); }
    return t;
  };
  const send = (t, final, force, extra) => {
    const now = Date.now();
    if (!force && !final && now - t.lastAt < 200) return;
    t.lastAt = now;
    post(t, { session: t.id, text: t.speech, final, phase: t.phase, status: t.status, ...extra });
  };
  // One message at a time per session: the end of an answer must never overtake its text. While one is
  // on its way, newer text replaces the unsent older one.
  const post = (t, m) => {
    if (!companion || !port) return;                     // only when the companion is running
    logSpeak({ t: Date.now(), session: t.id, phase: m.phase, text: String(m.text || '').slice(0, 160), final: m.final });
    const last = t.out[t.out.length - 1];
    if (last && last.phase === 'answer' && !last.final && m.phase === 'answer') t.out[t.out.length - 1] = m; else t.out.push(m);
    if (!t.sending) pump(t);
  };
  const pump = async (t) => {
    t.sending = true;
    while (t.out.length) { try { await http('/speak', t.out.shift(), 5000); } catch {} }
    t.sending = false;
  };
  const setPhase = (t, phase, status, final) => {
    if (t.phase === phase && t.status === status) return;
    t.phase = phase; t.status = status;
    send(t, final, true);
  };
  ctx.on('agent/assistant-stream', (payload) => {
    const frame = payload && payload.frame;
    if (!frame) return;
    const t = forAgent(payload && payload.agent);
    if (frame.type === 'start') {
      t.speech = '';
      if (t.fresh) {                                     // the first step of a new turn: the previous answer is not read any further
        t.fresh = false; t.phase = 'connecting'; t.status = 'Подключаюсь…';
        send(t, false, true, { turn: true });
      } else setPhase(t, 'connecting', 'Подключаюсь…', false);
      return;
    }
    if (frame.type === 'end') return;
    const chunk = frame.chunk;
    if (!chunk) return;
    switch (chunk.type) {
      case 'reasoning-delta': setPhase(t, 'thinking', 'Думаю…', false); return;
      case 'tool-call-delta':
        if (COSMETIC_TOOLS.has(String(chunk.name || ''))) return;      // her own body is not a work step
        setPhase(t, 'tool', toolStatus(chunk.name), false); return;
      case 'text-delta':
        if (typeof chunk.text === 'string') t.speech += chunk.text;
        t.phase = 'answer'; t.status = '';
        send(t, false, false);
        return;
      case 'finish':
        if (t.speech) send(t, true, true);
        t.speech = '';
        return;
    }
  });
  ctx.on('agent/status', (payload) => {
    if (!payload || payload.status !== 'idle') return;
    const t = forAgent(payload.agent);
    t.speech = ''; t.fresh = true;
    if (t.phase === 'answer' || t.phase === 'error') { t.phase = 'idle'; t.status = ''; }
    else setPhase(t, 'idle', '', true);
    post(t, { session: t.id, phase: 'end', text: '', final: true });   // the turn is over (or was cancelled)
    if (trackers.size > 50) for (const [id, x] of trackers) if (x !== t && x.fresh) { trackers.delete(id); break; }
  });
  ctx.on('agent/error', (payload) => {
    const t = forAgent(payload && payload.agent);
    const error = payload && payload.error;
    setPhase(t, 'error', String((error && error.message) || error || 'Ошибка').slice(0, 240), false);
  });
}

const looseOutput = {
  schema: { type: 'object', additionalProperties: true },
  render: (_args, value) => [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }],
};

const MODELS_DIR = join(COMPANION_DIR, 'models');
const RENDERER_DIR = join(COMPANION_DIR, 'renderer');
const PROPS_DIR = join(COMPANION_DIR, 'props');

// bubble.html with a stand-in for the Electron preload: speech and tail side come
// from the parent settings tab via postMessage.
const BUBBLE_PREVIEW_SHIM = `<base href="/amadeus-live2d/bubble-preview/">
<script>
(function () {
  var speech = [], side = [];
  window.amadeus = {
    onSpeech: function (f) { speech.push(f); return function () {}; },
    onBubbleSide: function (f) { side.push(f); return function () {}; },
    speak: function () {},
    bubbleInteractive: function () {}
  };
  window.addEventListener("message", function (e) {
    var d = e.data;
    if (!d || d.source !== "amadeus-bubble-preview") return;
    if (d.side) side.forEach(function (f) { f(d.side); });
    if (d.speech) speech.forEach(function (f) { f(d.speech); });
  });
})();
</script>`;
let bubblePreviewCache = null;
function bubblePreviewHtml() {
  if (bubblePreviewCache) return bubblePreviewCache;
  const html = readFileSync(join(RENDERER_DIR, 'bubble.html'), 'utf8');
  bubblePreviewCache = html
    .replace('<head>', '<head>\n' + BUBBLE_PREVIEW_SHIM)
    .replace('</body>', '<script type="module">window.parent.postMessage({ source: "amadeus-bubble-preview", ready: true }, "*");</script>\n</body>');
  return bubblePreviewCache;
}

// The card preview: the first icon/portrait image in the model folder, or null.
// Mirrors amadeus-v2 live2dFindPreviewIcon (texture atlases are never a preview).
const previewCache = new Map();
function findPreviewHost(modelDir) {
  if (!previewCache.has(modelDir)) previewCache.set(modelDir, scanPreview(modelDir));
  return previewCache.get(modelDir);
}
function scanPreview(modelDir) {
  try {
    const files = [];
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.')) continue;
        const full = join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.isFile() && /\.(png|jpe?g|webp)$/i.test(entry.name)) files.push(relative(modelDir, full));
      }
    };
    walk(modelDir);
    const rank = (name) => {
      const stem = basename(name, extname(name)).toLowerCase();
      if (/^(icon|preview|thumbnail|portrait|avatar)$/.test(stem)) return 0;
      if (/icon|avatar|preview|thumb|portrait|头像|ico/.test(stem)) return 1;
      return 2;
    };
    const candidates = files.filter((name) => !/texture/.test(basename(name, extname(name)).toLowerCase()));
    candidates.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
    return candidates.length ? candidates[0].split(sep).join('/') : null;
  } catch {
    return null;
  }
}

// Build the full catalog in the HOST (no companion spawn) so the Settings tab lists instantly.
function fullModelHost(id) {
  try {
    const char = JSON.parse(readFileSync(join(MODELS_DIR, id, 'character.json'), 'utf8'));
    const cat = JSON.parse(readFileSync(join(MODELS_DIR, id, 'catalog.json'), 'utf8'));
    const motions = (cat.motions || []).map((g) => ({
      key: g.key,
      label: g.label || g.key,
      items: (g.items || []).map((it, i) => ({ index: i, label: it.label, original: it.original || '' })),
    }));
    const expressions = (cat.expressions || []).map((e) => ({ name: e.key, label: e.label || e.key, original: e.original || '' }));
    return {
      id,
      name: char.displayName || id,
      description: char.description || 'Live2D модель',
      motions: motions.reduce((n, g) => n + g.items.length, 0),
      expressions: expressions.length,
      actions: { motions, expressions },
      preview: findPreviewHost(join(MODELS_DIR, id)) ? '/amadeus-live2d/preview/' + id : '',
    };
  } catch {
    return { id, name: id, description: 'Live2D модель', motions: 0, expressions: 0, actions: { motions: [], expressions: [] }, preview: '' };
  }
}

function listModelsHost() {
  previewCache.clear(); // the list is the "refresh": pick up added/removed models
  try {
    return readdirSync(MODELS_DIR, { withFileTypes: true })
      .filter((e) => e.isDirectory() && existsSync(join(MODELS_DIR, e.name, 'character.json')))
      .map((e) => fullModelHost(e.name));
  } catch {
    return [];
  }
}

const UPLOAD_LIMIT = 2 * 1024 * 1024 * 1024;
const DOWNLOADS_DIR = join(homedir(), 'Downloads');

const peekCache = new Map();
/** What a zip holds, from its central directory only: 'live2d' | 'cubism2' | 'none' | 'unknown' (rar/7z). */
function peekArchive(file) {
  if (!/\.zip$/i.test(file)) return 'unknown';
  let st;
  try { st = statSync(file); } catch { return 'unknown'; }
  const key = file + ':' + st.size + ':' + st.mtimeMs;
  if (peekCache.has(key)) return peekCache.get(key);
  let kind = 'unknown';
  let fd = -1;
  try {
    fd = openSync(file, 'r');
    const tail = Math.min(st.size, 65557);
    const buf = Buffer.alloc(tail);
    readSync(fd, buf, 0, tail, st.size - tail);
    let eocd = -1;
    for (let i = tail - 22; i >= 0; i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    if (eocd >= 0) {
      const cdSize = buf.readUInt32LE(eocd + 12);
      const cdOffset = buf.readUInt32LE(eocd + 16);
      if (cdSize > 0 && cdSize < 64 * 1024 * 1024 && cdOffset !== 0xffffffff) {
        const cd = Buffer.alloc(cdSize);
        readSync(fd, cd, 0, cdSize, cdOffset);
        const names = cd.toString('latin1').toLowerCase();
        kind = names.includes('.model3.json') || names.includes('.moc3') ? 'live2d'
          : /\.moc(?![a-z0-9])|model\.json/.test(names) ? 'cubism2'
          : /\.(zip|rar|7z)(?![a-z0-9])/.test(names) ? 'unknown' : 'none';
      }
    }
  } catch { kind = 'unknown'; }
  finally { if (fd >= 0) try { closeSync(fd); } catch {} }
  peekCache.set(key, kind);
  return kind;
}

/** Archives downloaded in the last 60 days, newest first; "imported" when a model came from it. */
function recentArchives() {
  const importedFrom = new Set();
  try {
    for (const e of readdirSync(MODELS_DIR, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      try {
        const c = JSON.parse(readFileSync(join(MODELS_DIR, e.name, 'character.json'), 'utf8'));
        if (c.source && c.source.archive) importedFrom.add(String(c.source.archive).toLowerCase());
      } catch {}
    }
  } catch {}
  const since = Date.now() - 60 * 24 * 3600 * 1000;
  try {
    return readdirSync(DOWNLOADS_DIR, { withFileTypes: true })
      .filter((e) => e.isFile() && /\.(zip|rar|7z)$/i.test(e.name))
      .map((e) => { const st = statSync(join(DOWNLOADS_DIR, e.name)); return { name: e.name, size: st.size, mtime: st.mtimeMs }; })
      .filter((f) => f.mtime >= since)
      .sort((a, b) => b.mtime - a.mtime)
      .slice(0, 30)
      .map((f) => ({ ...f, imported: importedFrom.has(f.name.toLowerCase()), kind: peekArchive(join(DOWNLOADS_DIR, f.name)) }));
  } catch {
    return [];
  }
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(body);
}

/** The body of a request into a file, not more than limit bytes. */
function saveUpload(req, file, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const out = createWriteStream(file);
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) { req.destroy(); out.destroy(); reject(new Error('Файл больше ' + Math.round(limit / 1024 / 1024) + ' МБ.')); }
    });
    req.pipe(out);
    out.on('finish', resolve);
    out.on('error', reject);
    req.on('error', reject);
    req.on('aborted', () => { out.destroy(); reject(new Error('Загрузка прервана.')); });
  });
}

function readJson(req) {
  return new Promise((resolve) => {
    let buf = '';
    req.setEncoding('utf8');
    req.on('data', (c) => { buf += c; if (buf.length > 48 * 1024 * 1024) req.destroy(); });
    req.on('end', () => { try { const v = buf ? JSON.parse(buf) : {}; resolve(v && typeof v === 'object' ? v : {}); } catch { resolve({}); } });
    req.on('close', () => resolve({}));
  });
}

// ---------------------------------------------------------------- the DSH provider key (speech recognition)
// Whisper runs on the same LiteLLM the user connected in DSH: the key is read from the DSH credential
// store (never written anywhere) and handed to the companion through its environment / a local route.
let providerKey = '';
function watchProviderKey(ctx) {
  if (typeof ctx.inject !== 'function') return;
  try {
    ctx.inject(['credentials'], async (c) => {
      try {
        const hit = await c.credentials.resolve('LITELLM_API_KEY');
        if (hit && typeof hit.value === 'string' && hit.value) {
          providerKey = hit.value;
          if (companion && port) http('/provider', { key: providerKey }, 5000).catch(() => {});
        }
      } catch {}
    });
  } catch {}
}


// ---------------------------------------------------------------- the companion's own chat
// A DSH Workspace "live2D" (a folder next to the default workspace) with one chat per character,
// titled with the character's name. Voice messages and the menu's text box go there.
const CHAT_FILE = join(COMPANION_DIR, 'chat.json');
const clientLog = [];
function companionChatDir() {
  let base = join(homedir(), 'Documents', 'deepseek-harness');
  try {
    const reg = JSON.parse(readFileSync(join(homedir(), '.dsh', 'storages', 'workspace.json'), 'utf8'));
    const def = reg.tables.workspaces[reg.global.defaultWorkspaceId];
    if (def && def.path) base = dirname(def.path);
  } catch {}
  const dir = join(base, 'live2D');
  try { mkdirSync(dir, { recursive: true }); } catch {}
  return dir;
}
function readChat() { try { return JSON.parse(readFileSync(CHAT_FILE, 'utf8')); } catch { return { sessions: {} }; } }

// ---------------------------------------------------------------- her body, in her own prompt
// The agent can only choose from what she actually has, and asking costs a step: so the catalog of
// the character on screen rides in the system prompt as one line, refreshed when the character changes.
const catalogCache = new Map();
function characterCatalog(id) {
  if (!id) return null;
  if (catalogCache.has(id)) return catalogCache.get(id);
  let data = null;
  try {
    const cat = JSON.parse(readFileSync(join(MODELS_DIR, id, 'catalog.json'), 'utf8'));
    const man = JSON.parse(readFileSync(join(MODELS_DIR, id, 'character.json'), 'utf8'));
    const pick = (x) => String((x && (x.label || x.original || x.key)) || '').trim();
    const uniq = (list) => [...new Set(list.filter(Boolean))];
    const emotions = (Array.isArray(cat.expressions) ? cat.expressions : []).map(pick);
    // User emotions (models/<id>/emotions.json) are part of her face too.
    try {
      const raw = JSON.parse(readFileSync(join(MODELS_DIR, id, 'emotions.json'), 'utf8'));
      const arr = Array.isArray(raw) ? raw : (Array.isArray(raw.emotions) ? raw.emotions : []);
      for (const e of arr) if (e && typeof e.name === 'string' && e.name) emotions.push(e.name);
    } catch {}
    data = {
      title: String(man.displayName || man.id || id),
      emotions: uniq(emotions),
      motions: uniq((Array.isArray(cat.motions) ? cat.motions : []).flatMap((g) => (Array.isArray(g.items) ? g.items : []).map(pick))),
    };
  } catch { data = null; }
  catalogCache.set(id, data);
  return data;
}
function bodyPrompt() {
  const s = saved();
  if (s.hidden === true) return '';            // she is switched off: no body to act with
  const cat = characterCatalog(String(s.activeModelId || activeModelId || ''));
  if (!cat) return '';
  const parts = [`Твоё тело на экране — персонаж «${cat.title}» (live2D).`];
  if (cat.emotions.length) parts.push(`Эмоции: ${cat.emotions.join(', ')}.`);
  if (cat.motions.length) parts.push(`Движения: ${cat.motions.join(', ')}.`);
  parts.push('Когда в ответе есть чувство, покажи его телом: вызови live2d_act с подписью эмоции или движения — не чаще одного раза за ответ, без театра. Нет подходящего — не вызывай.');
  parts.push('Взгляд сам идёт за курсором, а когда он замер — на активное окно; перевести его можно так: live2d_act с look «window», «cursor» или «front».');
  return parts.join(' ');
}
function publishBody(ctx) {
  if (typeof ctx.inject !== 'function') return;
  try {
    ctx.inject(['systemPrompt'], (c) => {
      try {
        c.systemPrompt.section({ name: 'amadeus:live2d-body', order: 9950, text: () => bodyPrompt() });
      } catch {}
    });
  } catch {}
}

// The gaze has three resting places: the window in use, the cursor, and straight ahead.
const LOOK_TARGETS = {
  window: 'window', окно: 'window',
  cursor: 'cursor', курсор: 'cursor',
  front: 'front', вперёд: 'front', вперед: 'front', прямо: 'front', нейтрально: 'front',
};

function apply(ctx) {
  watchProviderKey(ctx);
  publishBody(ctx);
  // Pre-boot the Live2D companion (Electron sidecar) in the background so the
  // first card click does not wait for the ~10s companion boot.
  if (saved().hidden !== true) ensureCompanion().catch(() => {});   // switched off: not started at all
  // Stream the agent's reply text into the companion's bubble/orb.
  trackAgentSpeech(ctx);

  ctx.tools.register(defineTool({
    name: 'list_live2d_characters',
    description: 'List the Live2D characters available in the companion (each has a stable id).',
    parameters: {},
    output: looseOutput,
    async execute() { const r = await http('/list_models'); return r.models; },
  }));

  ctx.tools.register(defineTool({
    name: 'load_live2d_model',
    description: 'Show a Live2D character on screen by its id (from list_live2d_characters).',
    parameters: { id: { type: 'string', required: true, description: 'Character id.' } },
    output: looseOutput,
    async execute(args) { const r = await http('/load_model', { id: args.id }); if (r.ok && r.result && r.result.ok) activeModelId = args.id; return r; },
  }));

  // One verb for everything she can show with her body: an emotion, a motion, a gesture, or nothing.
  // Names are matched against the character's own catalog, so the agent may pass the Russian label.
  ctx.tools.register(defineTool({
    name: 'live2d_act',
    description: 'Покажи что-то телом персонажа: эмоцию, движение, жест, взгляд — или верни лицо в покой. ' +
      'Передавай подпись из каталога персонажа (по-русски или оригинальную), например эмоции «Прищур», «Пот», «Плачет», движение «Ожидание». ' +
      'Взгляд переводится через look: «window» — на активное окно, «cursor» — на курсор, «front» — снова прямо. ' +
      'Вызывай, когда в ответе есть чувство, не чаще одного раза на ответ. Точный список — list_live2d_actions.',
    parameters: {
      emotion: { type: 'string', description: 'Подпись выражения, например «Прищур» или «Пот».' },
      motion: { type: 'string', description: 'Подпись движения, например «Ожидание».' },
      gesture: { type: 'string', description: 'Подпись аксессуара, который показывается на секунду.' },
      look: { type: 'string', description: 'Куда посмотреть: «window» — на активное окно, «cursor» — на курсор, «front» — прямо перед собой.' },
      seconds: { type: 'integer', description: 'Сколько держать (по умолчанию 3; 0 — до следующего действия).' },
      clear: { type: 'boolean', description: 'true — вернуть нейтральное лицо и остановить движение.' },
    },
    output: looseOutput,
    async execute(args) {
      const a = args && typeof args === 'object' ? args : {};
      if (a.clear === true) { await http('/command', { name: 'return_to_idle', args: {} }); return { ok: true, cleared: true }; }
      const catalog = (await http('/list_actions')).result || {};
      const expressions = Array.isArray(catalog.expressions) ? catalog.expressions : [];
      const groups = Array.isArray(catalog.motions) ? catalog.motions : [];
      const hold = Number.isFinite(Number(a.seconds)) ? Number(a.seconds) : undefined;
      // "Прищур" -> the entry whose key/label/original matches, case- and prefix-tolerant.
      const find = (list, want, fields) => {
        const n = String(want ?? '').trim().toLowerCase();
        if (!n) return null;
        const by = (test) => list.find((x) => fields.some((f) => test(String(x[f] ?? '').trim().toLowerCase())));
        return by((v) => v === n) || by((v) => v.startsWith(n)) || by((v) => v.includes(n)) || null;
      };
      const applied = {};
      const problems = [];
      // /command answers { ok, result }, and the renderer's own refusal lives inside result.
      const refusal = (r, fallback) => {
        const inner = r && r.result && typeof r.result === 'object' ? r.result : r;
        return inner && inner.ok === false ? String(inner.error || fallback) : '';
      };
      // A motion stops every expression, so the face is set last: motion first, then emotion.
      if (a.motion) {
        let group = null, index = 0, item = null;
        for (const g of groups) {
          const items = Array.isArray(g.items) ? g.items : [];
          const found = find(items, a.motion, ['label', 'original', 'key']);
          if (found) { group = g; index = Math.max(0, items.indexOf(found)); item = found; break; }
        }
        if (!group) {
          const g = find(groups, a.motion, ['key', 'label']);
          if (g) { group = g; index = 0; item = (g.items || [])[0] || null; }
        }
        if (!group) problems.push('нет движения «' + a.motion + '»');
        else {
          const bad = refusal(await http('/command', { name: 'play_motion', args: { group: group.key || '', index, seconds: hold } }), 'движение не применилось');
          if (bad) problems.push(bad); else applied.motion = (item && (item.label || item.original)) || group.label || group.key;
        }
      }
      if (a.emotion) {
        const hit = find(expressions, a.emotion, ['key', 'label', 'original']);
        if (!hit) problems.push('нет выражения «' + a.emotion + '»');
        else {
          const args = { name: hit.key || hit.original, seconds: hold };
          if (hit.params && typeof hit.params === 'object') args.params = hit.params;   // a user emotion is a set of parameter values
          const bad = refusal(await http('/command', { name: 'set_expression', args }), 'выражение не применилось');
          if (bad) problems.push(bad); else applied.emotion = hit.label || hit.key;
        }
      }
      if (a.gesture) {
        // Accessories are not part of the catalog: a name that does not exist comes back as an error.
        try { await http('/props', { op: 'show', name: a.gesture }); applied.gesture = a.gesture; }
        catch (e) { problems.push(String((e && e.message) || 'жест не найден')); }
      }
      if (a.look) {
        const want = LOOK_TARGETS[String(a.look).trim().toLowerCase()];
        if (!want) problems.push('не знаю, куда смотреть: «' + a.look + '» — есть window, cursor, front');
        else {
          const bad = refusal(await http('/command', { name: 'look_at', args: { target: want } }), 'взгляд не перевёлся');
          if (bad) problems.push(bad); else applied.look = want;
        }
      }
      if (!Object.keys(applied).length) {
        return {
          ok: false,
          error: problems.join('; ') || 'Ничего не выбрано.',
          available: {
            emotions: expressions.map((e) => e.label || e.key),
            motions: groups.flatMap((g) => (Array.isArray(g.items) ? g.items : []).map((i) => i.label || i.original)),
          },
        };
      }
      return problems.length ? { ok: true, applied, problems } : { ok: true, applied };
    },
  }));

  ctx.tools.register(defineTool({
    name: 'list_live2d_actions',
    description: 'Точный список выражений и движений активного персонажа (эти подписи принимает live2d_act).',
    parameters: {},
    output: looseOutput,
    async execute() { const r = await http('/list_actions'); return r.result; },
  }));

  ctx.tools.register(defineTool({
    name: 'live2d_speak',
    description: 'Show text in the Live2D character speech bubble.',
    parameters: { text: { type: 'string', required: true, description: 'Text to display.' } },
    output: looseOutput,
    async execute(args) { return http('/speak', { text: args.text }); },
  }));

  ctx.tools.register(defineTool({
    name: 'list_live2d_props',
    description: 'List the accessories (worn or not) and gestures available for the active Live2D character.',
    parameters: {},
    output: looseOutput,
    async execute() { const r = await http('/props', { op: 'list' }); return { accessories: r.items.filter((p) => p.kind === 'accessory').map((p) => ({ name: p.name, worn: p.on })), gestures: r.items.filter((p) => p.kind === 'gesture').map((p) => p.name) }; },
  }));

  ctx.tools.register(defineTool({
    name: 'live2d_wear',
    description: 'Put an accessory on the active Live2D character or take it off (name from list_live2d_props).',
    parameters: {
      name: { type: 'string', required: true, description: 'Accessory name.' },
      on: { type: 'boolean', required: true, description: 'true = put on, false = take off.' },
    },
    output: looseOutput,
    async execute(args) {
      const n = String(args.name || '').toLowerCase();
      const r = await http('/props', { op: 'list' });
      const p = r.items.find((x) => x.kind === 'accessory' && (x.id === n || x.name.toLowerCase() === n)) || r.items.find((x) => x.kind === 'accessory' && n && x.name.toLowerCase().includes(n));
      if (!p) throw new Error('Такого аксессуара нет.');
      await http('/props', { op: 'wear', id: p.id, on: args.on === true });
      return { ok: true, name: p.name, worn: args.on === true };
    },
  }));

  // Same-origin HTTP routes for the Settings UI (client half).
  ctx.inject(['webServer'], (hostCtx) => {
    const host = hostCtx.webServer;
    if (!host || typeof host.register !== 'function') return;
    const IMPORT_TIMEOUT = 10 * 60 * 1000;
    // Another site open in the browser must not reach these routes: its requests are marked cross-site,
    // and it cannot send JSON without a preflight that nobody answers.
    const webServer = {
      register: ({ handler, raw = false, ...r }) => host.register({
        ...r,
        handler: async (req, res) => {
          const foreign = String(req.headers['sec-fetch-site'] || '') === 'cross-site';
          const plain = req.method === 'POST' && !raw && !/^application\/json\b/i.test(String(req.headers['content-type'] || ''));
          if (foreign || plain) { req.resume(); sendJson(res, 403, { ok: false, error: 'forbidden' }); return; }
          try { await handler(req, res); }
          catch (e) { if (!res.headersSent) sendJson(res, 200, { ok: false, error: String((e && e.message) || e) }); else res.destroy(); }
        },
      }),
    };

    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/list',
      handler: async (req, res) => {
        if (req.method !== 'GET') { res.writeHead(405, { allow: 'GET' }); res.end(); return; }
        try { sendJson(res, 200, { models: listModelsHost() }); }
        catch (e) { sendJson(res, 200, { models: [], error: e.message }); }
      },
    });

    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/active',
      handler: async (req, res) => {
        if (req.method !== 'GET') { res.writeHead(405, { allow: 'GET' }); res.end(); return; }
        if (!activeModelId && companion && port > 0) {
          try { const r = await http('/active', undefined, 3000); if (typeof r.active === 'string') activeModelId = r.active; } catch {}
        } else if (!activeModelId) activeModelId = String(saved().activeModelId || '');
        sendJson(res, 200, { active: activeModelId });
      },
    });

    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/select',
      handler: async (req, res) => {
        if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); res.end(); return; }
        const body = await readJson(req);
        try { const r = await http('/select', { id: body.id }); if (r.ok) activeModelId = body.id; sendJson(res, 200, r); }
        catch (e) { sendJson(res, 200, { ok: false, error: e.message }); }
      },
    });

    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/remove',
      handler: async (req, res) => {
        if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); res.end(); return; }
        const body = await readJson(req);
        try { const r = await http('/remove', { id: body.id }); if (r.ok && activeModelId === body.id) activeModelId = ''; sendJson(res, 200, r); }
        catch (e) { sendJson(res, 200, { ok: false, error: e.message }); }
      },
    });

    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/load',
      handler: async (req, res) => {
        if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); res.end(); return; }
        const body = await readJson(req);
        try { const r = await http('/load_model', { id: body.id }); if (r.ok) activeModelId = body.id; sendJson(res, 200, r); }
        catch (e) { sendJson(res, 500, { ok: false, error: e.message }); }
      },
    });

    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/command',
      handler: async (req, res) => {
        if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); res.end(); return; }
        const body = await readJson(req);
        try { const r = await http('/command', body); sendJson(res, 200, r.result || r); }
        catch (e) { sendJson(res, 500, { ok: false, error: e.message }); }
      },
    });

    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/settings',
      handler: async (req, res) => {
        if (req.method === 'GET') {
          try { const r = await http('/settings'); sendJson(res, 200, r); }
          catch (e) { sendJson(res, 200, { ok: false, error: e.message }); }
          return;
        }
        if (req.method === 'POST') {
          const body = await readJson(req);
          try { const r = await http('/settings', body); sendJson(res, 200, r); }
          catch (e) { sendJson(res, 200, { ok: false, error: e.message }); }
          return;
        }
        res.writeHead(405, { allow: 'GET,POST' }); res.end();
      },
    });

    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/speak',
      handler: async (req, res) => {
        if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); res.end(); return; }
        const body = await readJson(req);
        const text = typeof body.text === 'string' ? body.text.trim().slice(0, 500) : '';
        if (!text) { sendJson(res, 200, { ok: false, error: 'Нет текста.' }); return; }
        try { await http('/speak', { text }); sendJson(res, 200, { ok: true }); }
        catch (e) { sendJson(res, 200, { ok: false, error: e.message }); }
      },
    });

    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/voice-test',
      handler: async (req, res) => {
        if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); res.end(); return; }
        const body = await readJson(req);
        try { sendJson(res, 200, await http('/voice-test', body, 300000)); }
        catch (e) { sendJson(res, 200, { ok: false, error: e.message }); }
      },
    });

    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/speak-log',
      handler: (req, res) => {
        sendJson(res, 200, { log: speakLog, now: Date.now() });
      },
    });

    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/transcribe',
      handler: async (req, res) => {
        if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); res.end(); return; }
        const body = await readJson(req);
        try { const r = await http('/transcribe', body); sendJson(res, 200, r); }
        catch (e) { sendJson(res, 200, { ok: false, error: e.message }); }
      },
    });

    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/companion-chat',
      handler: async (req, res) => {
        try {
          const st = readChat();
          if (req.method === 'POST') {                          // remember the Workspace / a character's chat
            const b = await readJson(req);
            if (typeof b.workspaceId === 'string') st.workspaceId = b.workspaceId;
            if (typeof b.modelId === 'string') { st.sessions = st.sessions || {}; if (typeof b.sessionId === 'string' && b.sessionId) st.sessions[b.modelId] = b.sessionId; else delete st.sessions[b.modelId]; }
            writeFileSync(CHAT_FILE, JSON.stringify(st, null, 2));
            sendJson(res, 200, { ok: true });
            return;
          }
          if (!activeModelId && companion && port > 0) {
            try { const r = await http('/active', undefined, 3000); if (typeof r.active === 'string') activeModelId = r.active; } catch {}
          }
          let model = null;
          if (activeModelId) { const m = listModelsHost().find((x) => x.id === activeModelId); model = { id: activeModelId, name: (m && m.name) || activeModelId }; }
          sendJson(res, 200, { ok: true, path: companionChatDir(), workspaceId: st.workspaceId || '', sessions: st.sessions || {}, model });
        } catch (e) { sendJson(res, 200, { ok: false, error: e.message }); }
      },
    });

    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/client-log',
      handler: async (req, res) => {
        if (req.method === 'POST') { const b = await readJson(req); if (b && b.msg) { clientLog.push(new Date().toISOString().slice(11, 19) + ' ' + String(b.msg).slice(0, 600)); if (clientLog.length > 40) clientLog.shift(); } }
        sendJson(res, 200, { ok: true, log: clientLog });
      },
    });

    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/chat-message',
      handler: async (req, res) => {
        if (req.method !== 'GET') { res.writeHead(405, { allow: 'GET' }); res.end(); return; }
        if (!companion || !port) { sendJson(res, 200, { ok: true, text: '' }); return; }   // polling does not wake it up
        try { const r = await http('/chat-message'); sendJson(res, 200, r); }
        catch (e) { sendJson(res, 200, { ok: false, error: e.message }); }
      },
    });

    // ---- Accessories and gestures
    const uploads = new Map();
    const PROP_OPS = ['list', 'import_dialog', 'update', 'wear', 'place', 'reset', 'share', 'event', 'seconds', 'remove', 'show', 'adjust'];
    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/props',
      handler: async (req, res) => {
        if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); res.end(); return; }
        const body = await readJson(req);
        if (!PROP_OPS.includes(body.op)) { sendJson(res, 200, { ok: false, error: 'Неизвестная операция.' }); return; }
        sendJson(res, 200, await http('/props', body, IMPORT_TIMEOUT));
      },
    });

    // ---- Parameter map: per-model sliders (set/reset) and user emotions (save/remove).
    const PARAM_OPS = ['set', 'reset', 'save', 'remove'];
    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/parameters',
      handler: async (req, res) => {
        try {
          if (req.method === 'GET') { sendJson(res, 200, await http('/parameters')); return; }
          if (req.method !== 'POST') { res.writeHead(405, { allow: 'GET, POST' }); res.end(); return; }
          const body = await readJson(req);
          if (!PARAM_OPS.includes(body.op)) { sendJson(res, 200, { ok: false, error: 'Неизвестная операция.' }); return; }
          const result = await http('/parameters', body, 15000);
          if (body.op === 'save' || body.op === 'remove') catalogCache.delete(String(activeModelId || ''));
          sendJson(res, 200, result);
        } catch (e) { sendJson(res, 200, { ok: false, error: e.message }); }
      },
    });
    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/props-upload',
      raw: true,                                         // the picture or archive itself is the body
      handler: async (req, res) => {
        if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); res.end(); return; }
        const name = basename(String(new URL(req.url, 'http://x').searchParams.get('name') || ''));
        if (!/\.(png|jpe?g|webp|gif|zip|rar|7z)$/i.test(name)) { sendJson(res, 200, { ok: false, error: 'Перетащите картинку (PNG, WebP, GIF, JPEG) или архив .zip, .rar, .7z.' }); req.resume(); return; }
        // Files dropped together come one after another under one batch name, and are imported as one folder
        // (front.png + back.png are one thing); the last one says so.
        const q = new URL(req.url, 'http://x').searchParams, batch = String(q.get('batch') || ''), last = q.get('last') !== '0';
        const dir = (batch && uploads.get(batch)) || mkdtempSync(join(tmpdir(), 'amadeus-upload-'));
        if (batch && !last) uploads.set(batch, dir);
        let done = last;
        try {
          await saveUpload(req, join(dir, name), 300 * 1024 * 1024);
          if (!last) { sendJson(res, 200, { ok: true }); return; }
          const files = readdirSync(dir), plain = files.filter((f) => !/\.(zip|rar|7z)$/i.test(f)), packed = files.filter((f) => !plain.includes(f));
          sendJson(res, 200, await http('/props', { op: 'import', paths: [...packed.map((f) => join(dir, f)), ...(plain.length > 1 ? [dir] : plain.map((f) => join(dir, f)))] }, IMPORT_TIMEOUT));
        } catch (e) { done = true; throw e; }
        finally { if (done) { uploads.delete(batch); rmSync(dir, { recursive: true, force: true }); } }
      },
    });
    webServer.register({
      kind: 'prefix',
      path: '/amadeus-live2d/prop-image',
      handler: (req, res) => {
        const m = decodeURIComponent(new URL(req.url, 'http://x').pathname).match(/^\/amadeus-live2d\/prop-image\/([a-z0-9][a-z0-9-]{0,60})\/(image\d+\.(png|jpg|webp|gif))$/);
        const file = m && join(PROPS_DIR, m[1], m[2]);
        if (!file || !existsSync(file)) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'content-type': 'image/' + m[3].replace('jpg', 'jpeg'), 'cache-control': 'max-age=300', 'x-content-type-options': 'nosniff' });
        createReadStream(file).pipe(res);
      },
    });

    // ---- Import: native dialog, drag-and-drop upload, recent archives in Downloads ----
    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/import-dialog',
      handler: async (req, res) => {
        if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); res.end(); return; }
        const body = await readJson(req);
        try { sendJson(res, 200, await http('/import_dialog', { kind: body.kind === 'folder' ? 'folder' : 'archive' }, IMPORT_TIMEOUT)); }
        catch (e) { sendJson(res, 200, { ok: false, error: e.message }); }
      },
    });

    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/import-upload',
      raw: true,                                         // the archive itself is the body
      handler: async (req, res) => {
        if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); res.end(); return; }
        const name = basename(String(new URL(req.url, 'http://x').searchParams.get('name') || ''));
        if (!/\.(zip|rar|7z)$/i.test(name)) { sendJson(res, 200, { ok: false, error: 'Перетащите архив .zip, .rar или .7z (папку — через кнопку «Папка…»).' }); req.resume(); return; }
        const dir = mkdtempSync(join(tmpdir(), 'amadeus-upload-'));
        const file = join(dir, name);
        try {
          await saveUpload(req, file, UPLOAD_LIMIT);
          sendJson(res, 200, await http('/import', { paths: [file] }, IMPORT_TIMEOUT));
        } catch (e) {
          sendJson(res, 200, { ok: false, error: e.message });
        } finally {
          rmSync(dir, { recursive: true, force: true });
        }
      },
    });

    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/downloads',
      handler: async (req, res) => {
        if (req.method !== 'GET') { res.writeHead(405, { allow: 'GET' }); res.end(); return; }
        sendJson(res, 200, { dir: DOWNLOADS_DIR, files: recentArchives() });
      },
    });

    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/import-downloads',
      handler: async (req, res) => {
        if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); res.end(); return; }
        const body = await readJson(req);
        const name = basename(String(body.name || ''));
        const file = join(DOWNLOADS_DIR, name);
        if (!/\.(zip|rar|7z)$/i.test(name) || !existsSync(file)) { sendJson(res, 200, { ok: false, error: 'Файл не найден в папке «Загрузки».' }); return; }
        try { sendJson(res, 200, await http('/import', { paths: [file] }, IMPORT_TIMEOUT)); }
        catch (e) { sendJson(res, 200, { ok: false, error: e.message }); }
      },
    });

    webServer.register({
      kind: 'exact',
      path: '/amadeus-live2d/rename',
      handler: async (req, res) => {
        if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); res.end(); return; }
        const body = await readJson(req);
        try { sendJson(res, 200, await http('/rename', body)); }
        catch (e) { sendJson(res, 200, { ok: false, error: e.message }); }
      },
    });

    // The real companion bubble (bubble.html + its assets) for the live preview in
    // the settings tab. The page talks to the settings tab over postMessage instead
    // of the Electron preload, so it renders exactly what the desktop bubble shows.
    webServer.register({
      kind: 'prefix',
      path: '/amadeus-live2d/bubble-preview',
      handler: (req, res) => {
        try {
          const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/amadeus-live2d\/bubble-preview\/?/, '');
          if (rel === '' || rel === 'index.html') {
            res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
            res.end(bubblePreviewHtml());
            return;
          }
          if (!/^assets\/bubble-[A-Za-z0-9_-]+\.(js|css)$/.test(rel)) { res.writeHead(404); res.end(); return; }
          const file = join(RENDERER_DIR, rel);
          if (!existsSync(file)) { res.writeHead(404); res.end(); return; }
          res.writeHead(200, { 'content-type': rel.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8', 'cache-control': 'no-cache' });
          createReadStream(file).pipe(res);
        } catch { res.writeHead(500); res.end(); }
      },
    });

    webServer.register({
      kind: 'prefix',
      path: '/amadeus-live2d/preview',
      handler: (req, res) => {
        try {
          const id = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/amadeus-live2d\/preview\/?/, '');
          if (!/^(?!\.+$)[A-Za-z0-9._-]+$/.test(id)) { res.writeHead(400); res.end(); return; }
          const rel = findPreviewHost(join(MODELS_DIR, id));
          if (!rel) { res.writeHead(404); res.end(); return; }
          const file = join(MODELS_DIR, id, rel);
          if (!existsSync(file)) { res.writeHead(404); res.end(); return; }
          const type = /\.jpe?g$/i.test(rel) ? 'image/jpeg' : /\.webp$/i.test(rel) ? 'image/webp' : 'image/png';
          res.writeHead(200, { 'content-type': type, 'cache-control': 'max-age=300' });
          createReadStream(file).pipe(res);
        } catch { res.writeHead(500); res.end(); }
      },
    });
  });
}

export { apply, inject, name };
