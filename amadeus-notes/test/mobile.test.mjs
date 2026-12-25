// Tests for the mobile bridge (lib/mobile.js): the token entry, the cookie gate,
// the same API routes behind it, config persistence, rotation and port changes.
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createStore } from "../lib/store.js";
import {
  DEFAULT_MOBILE_PORT,
  MOBILE_ROUTE,
  createMobileBridge,
  createMobileControlRoute,
  mobileUrls,
  normalizeMobileConfig,
} from "../lib/mobile.js";

// ---------------------------------------------------------------- helpers
function makeStore() {
  const dir = mkdtempSync(path.join(tmpdir(), "amadeus-mobile-"));
  return {
    dir,
    store: createStore(dir),
    cleanup() { try { rmSync(dir, { recursive: true, force: true }); } catch {} },
  };
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", reject);
    srv.listen(0, "0.0.0.0", () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

function occupy(port, host = "0.0.0.0") {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", reject);
    srv.listen(port, host, () => resolve(srv));
  });
}

function closeServer(srv) {
  return new Promise((resolve) => { srv.close(() => resolve()); srv.closeAllConnections?.(); });
}

function readBody(req) {
  return new Promise((resolve) => {
    let buf = "";
    req.setEncoding("utf8");
    req.on("data", (c) => { buf += c; });
    req.on("end", () => resolve(buf));
  });
}

function sendJson(res, status, obj) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(obj));
}

/** The real handlers live in lib/index.js (which needs DSH); here a tiny slice of them. */
function stubRoutes(store) {
  return [
    {
      kind: "exact",
      path: "/amadeus-notes/state",
      handler: async (req, res) => {
        if (req.method !== "GET") { res.writeHead(405); res.end(); return; }
        sendJson(res, 200, { ok: true, ...store.snapshot() });
      },
    },
    {
      kind: "exact",
      path: "/amadeus-notes/tasks",
      handler: async (req, res) => {
        if (req.method === "GET") { sendJson(res, 200, { ok: true, tasks: store.listTasks() }); return; }
        if (req.method !== "POST") { res.writeHead(405); res.end(); return; }
        let body = {};
        try { body = JSON.parse(await readBody(req) || "{}"); } catch {}
        if (body.op === "create") {
          sendJson(res, 200, { ok: true, task: store.createTask(body.input || {}) });
          return;
        }
        sendJson(res, 200, { ok: false, error: "unknown op" });
      },
    },
    {
      kind: "prefix",
      path: "/amadeus-notes/media",
      raw: true,
      handler: async (req, res) => {
        if (req.method === "GET") { sendJson(res, 200, { ok: true, files: [] }); return; }
        req.resume();
        sendJson(res, 200, { ok: true, received: true });
      },
    },
  ];
}

async function enableBridge(store, dir, extra = {}, port) {
  const bridge = createMobileBridge({ store, routes: stubRoutes(store), dir, ...extra });
  const started = await bridge.handleOp({ op: "enable", port });
  return { bridge, started };
}

// ---------------------------------------------------------------- pure helpers
test("mobile config: defaults, port and token validation", () => {
  assert.deepEqual(normalizeMobileConfig(null), { enabled: false, port: DEFAULT_MOBILE_PORT, token: "" });
  assert.deepEqual(normalizeMobileConfig({ enabled: true, port: 80, token: "short" }), { enabled: false, port: DEFAULT_MOBILE_PORT, token: "" });
  assert.deepEqual(normalizeMobileConfig({ enabled: true, port: 2048, token: "abcdefghijklmnop" }), { enabled: true, port: 2048, token: "abcdefghijklmnop" });
  assert.equal(normalizeMobileConfig({ enabled: true, port: 2048, token: "bad token!" }).enabled, false);
  assert.equal(normalizeMobileConfig({ port: 70000 }).port, DEFAULT_MOBILE_PORT);
});

test("mobile urls: LAN first, Tailscale labelled, loopback skipped", () => {
  const interfaces = {
    lo: [{ family: "IPv4", address: "127.0.0.1", internal: true }],
    wlan: [{ family: "IPv4", address: "192.168.0.7", internal: false }],
    tailscale: [{ family: "IPv4", address: "100.101.5.6", internal: false }],
    eth: [{ family: "IPv6", address: "fe80::1", internal: false }],
  };
  const urls = mobileUrls(19390, "tok1234567890abcd", interfaces);
  assert.deepEqual(urls.map((u) => u.label), ["Локальная сеть", "Tailscale"]);
  assert.equal(urls[0].url, "http://192.168.0.7:19390/m/tok1234567890abcd");
  assert.ok(urls[1].url.startsWith("http://100.101.5.6:19390/m/"));
  assert.deepEqual(mobileUrls(19390, "", interfaces), []);
});

// ---------------------------------------------------------------- bridge
test("mobile bridge: token link sets a cookie and opens the same API", async () => {
  const { dir, store, cleanup } = makeStore();
  const port = await freePort();
  const { bridge, started } = await enableBridge(store, dir, {
    interfaces: () => ({ wlan: [{ family: "IPv4", address: "192.168.0.7", internal: false }] }),
  }, port);
  try {
    assert.equal(started.ok, true);
    assert.equal(started.running, true);
    assert.equal(started.port, port);
    assert.match(started.token, /^[A-Za-z0-9_-]{16,64}$/);
    assert.equal(started.urls[0].url, `http://192.168.0.7:${port}/m/${started.token}`);
    const base = `http://127.0.0.1:${port}`;

    // Without the token: JSON 401 for the API, an explanatory page for the shell.
    const denied = await fetch(base + "/amadeus-notes/state");
    assert.equal(denied.status, 401);
    assert.equal((await denied.json()).ok, false);
    const deniedHtml = await fetch(base + "/", { headers: { accept: "text/html" } });
    assert.equal(deniedHtml.status, 401);
    assert.match(await deniedHtml.text(), /Нужна ссылка с токеном/);
    assert.equal((await fetch(base + "/m/wrong-token-000000")).status, 401);

    // The QR link: 302 + HttpOnly cookie for the root.
    const entry = await fetch(`${base}/m/${started.token}`, { redirect: "manual" });
    assert.equal(entry.status, 302);
    assert.equal(entry.headers.get("location"), "/");
    const cookie = entry.headers.getSetCookie()[0].split(";")[0];
    assert.equal(cookie, `an-mobile=${started.token}`);
    assert.match(entry.headers.getSetCookie()[0], /HttpOnly/);

    // Static shell pieces.
    const html = await fetch(base + "/", { headers: { cookie } });
    assert.equal(html.status, 200);
    const htmlText = await html.text();
    assert.match(htmlText, /manifest\.webmanifest/);
    assert.match(htmlText, /\/vendor\/boot\.js/);
    assert.equal((await fetch(base + "/manifest.webmanifest", { headers: { cookie } })).status, 200);
    const client = await fetch(base + "/vendor/client.js", { headers: { cookie } });
    assert.equal(client.status, 200);
    assert.match(await client.text(), /__ModuleLoader__/);
    const icon = await fetch(base + "/icons/icon-192.png", { headers: { cookie } });
    assert.equal(icon.status, 200);
    assert.equal(icon.headers.get("content-type"), "image/png");
    assert.equal((await fetch(base + "/vendor/react.js", { headers: { cookie } })).status, 200);
    assert.equal((await fetch(base + "/missing", { headers: { cookie } })).status, 404);
    assert.equal((await fetch(base + "/lib/index.js", { headers: { cookie } })).status, 404);

    // The API behind the cookie: state, create, CSRF rules, raw upload route, header auth.
    const state = await fetch(base + "/amadeus-notes/state", { headers: { cookie } });
    assert.equal(state.status, 200);
    assert.deepEqual((await state.json()).tasks, []);
    const created = await fetch(base + "/amadeus-notes/tasks", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ op: "create", input: { title: "С телефона" } }),
    });
    assert.equal(created.status, 200);
    const createdBody = await created.json();
    assert.equal(createdBody.ok, true);
    assert.equal(createdBody.task.title, "С телефона");
    assert.equal(store.listTasks().length, 1);

    const plain = await fetch(base + "/amadeus-notes/tasks", {
      method: "POST",
      headers: { cookie, "content-type": "text/plain" },
      body: JSON.stringify({ op: "create", input: { title: "x" } }),
    });
    assert.equal(plain.status, 403);
    const foreign = await fetch(base + "/amadeus-notes/tasks", {
      method: "POST",
      headers: { cookie, "content-type": "application/json", "sec-fetch-site": "cross-site" },
      body: JSON.stringify({ op: "create", input: { title: "x" } }),
    });
    assert.equal(foreign.status, 403);
    const raw = await fetch(base + "/amadeus-notes/media", {
      method: "POST",
      headers: { cookie, "content-type": "application/octet-stream" },
      body: "bytes",
    });
    assert.equal(raw.status, 200);
    assert.equal((await raw.json()).received, true);
    const byHeader = await fetch(base + "/amadeus-notes/state", { headers: { "x-an-token": started.token } });
    assert.equal(byHeader.status, 200);
    assert.equal(store.listTasks().length, 1);
  } finally {
    await bridge.stop();
    cleanup();
  }
});

test("mobile bridge: rotate kills old cookies, disable stops the server", async () => {
  const { dir, store, cleanup } = makeStore();
  const port = await freePort();
  const { bridge, started } = await enableBridge(store, dir, { interfaces: () => ({}) }, port);
  try {
    const base = `http://127.0.0.1:${port}`;
    const oldCookie = `an-mobile=${started.token}`;
    assert.equal((await fetch(base + "/amadeus-notes/state", { headers: { cookie: oldCookie } })).status, 200);

    const rotated = await bridge.handleOp({ op: "rotate" });
    assert.equal(rotated.ok, true);
    assert.notEqual(rotated.token, started.token);
    assert.equal((await fetch(base + "/amadeus-notes/state", { headers: { cookie: oldCookie } })).status, 401);
    assert.equal((await fetch(base + "/amadeus-notes/state", { headers: { cookie: `an-mobile=${rotated.token}` } })).status, 200);

    const disabled = await bridge.handleOp({ op: "disable" });
    assert.equal(disabled.ok, true);
    assert.equal(disabled.enabled, false);
    assert.equal(disabled.running, false);
    const saved = JSON.parse(readFileSync(path.join(dir, "mobile.json"), "utf8"));
    assert.equal(saved.enabled, false);
    assert.equal(saved.token, rotated.token);
    await assert.rejects(fetch(base + "/amadeus-notes/state", { headers: { cookie: `an-mobile=${rotated.token}` } }));

    // A fresh bridge over the same folder remembers the token but stays off until restore().
    const again = createMobileBridge({ store, routes: stubRoutes(store), dir, interfaces: () => ({}) });
    assert.equal(again.status().enabled, false);
    assert.equal(again.status().token, rotated.token);
    assert.equal(again.status().running, false);
  } finally {
    await bridge.stop();
    cleanup();
  }
});

test("mobile bridge: restore starts an enabled bridge, state survives a restart", async () => {
  const { dir, store, cleanup } = makeStore();
  const port = await freePort();
  const first = createMobileBridge({ store, routes: stubRoutes(store), dir, interfaces: () => ({}) });
  try {
    assert.equal((await first.handleOp({ op: "enable", port })).running, true);
    assert.ok(existsSync(path.join(dir, "mobile.json")));
    await first.stop();

    const second = createMobileBridge({ store, routes: stubRoutes(store), dir, interfaces: () => ({}) });
    assert.equal(second.status().enabled, true);
    assert.equal(second.status().running, false);
    await second.restore();
    assert.equal(second.status().running, true);
    assert.equal(second.status().port, port);
    const state = await fetch(`http://127.0.0.1:${port}/amadeus-notes/state`, { headers: { "x-an-token": second.status().token } });
    assert.equal(state.status, 200);
    await second.stop();
  } finally {
    await first.stop();
    cleanup();
  }
});

test("mobile bridge: port op validates, and a busy port rolls back", async () => {
  const { dir, store, cleanup } = makeStore();
  const port = await freePort();
  const busyPort = await freePort();
  const blocker = await occupy(busyPort);
  const { bridge, started } = await enableBridge(store, dir, { interfaces: () => ({}) }, port);
  try {
    assert.equal(started.running, true);
    const bad = await bridge.handleOp({ op: "port", port: 80 });
    assert.equal(bad.ok, false);
    assert.match(bad.error, /1024/);
    const notNumber = await bridge.handleOp({ op: "port", port: "abc" });
    assert.equal(notNumber.ok, false);

    const taken = await bridge.handleOp({ op: "port", port: busyPort });
    assert.equal(taken.ok, false);
    assert.match(taken.error, /занят/);
    const status = bridge.status();
    assert.equal(status.port, port);
    assert.equal(status.running, true);
    const state = await fetch(`http://127.0.0.1:${port}/amadeus-notes/state`, { headers: { "x-an-token": status.token } });
    assert.equal(state.status, 200);

    const unknown = await bridge.handleOp({ op: "whatever" });
    assert.equal(unknown.ok, false);
    assert.match(unknown.error, /Неизвестная операция/);
  } finally {
    await closeServer(blocker);
    await bridge.stop();
    cleanup();
  }
});

test("mobile bridge: a loopback-only listener on the port also counts as busy", async () => {
  // On Windows a 0.0.0.0 bind succeeds next to 127.0.0.1:port (DSH itself listens that way),
  // so the bridge probes loopback first instead of relying on EADDRINUSE.
  const { dir, store, cleanup } = makeStore();
  const port = await freePort();
  const dshLike = await freePort();
  const blocker = await occupy(dshLike, "127.0.0.1");
  const { bridge, started } = await enableBridge(store, dir, { interfaces: () => ({}) }, port);
  try {
    assert.equal(started.running, true);
    const taken = await bridge.handleOp({ op: "port", port: dshLike });
    assert.equal(taken.ok, false);
    assert.match(taken.error, new RegExp(`${dshLike} уже занят`));
    const status = bridge.status();
    assert.equal(status.port, port);
    assert.equal(status.running, true);
    const state = await fetch(`http://127.0.0.1:${port}/amadeus-notes/state`, { headers: { "x-an-token": status.token } });
    assert.equal(state.status, 200);
  } finally {
    await closeServer(blocker);
    await bridge.stop();
    cleanup();
  }
});

test("mobile bridge: the DSH control route reports status and accepts ops", async () => {
  const { dir, store, cleanup } = makeStore();
  const port = await freePort();
  const bridge = createMobileBridge({ store, routes: stubRoutes(store), dir, interfaces: () => ({}) });
  const route = createMobileControlRoute(bridge);
  assert.equal(route.path, MOBILE_ROUTE);
  assert.equal(route.kind, "exact");
  const srv = http.createServer((req, res) => { route.handler(req, res).catch(() => { res.writeHead(500); res.end(); }); });
  await new Promise((resolve) => srv.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const initial = await (await fetch(base + MOBILE_ROUTE)).json();
    assert.equal(initial.ok, true);
    assert.equal(initial.enabled, false);
    assert.equal(initial.running, false);

    const enabled = await (await fetch(base + MOBILE_ROUTE, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ op: "enable", port }),
    })).json();
    assert.equal(enabled.ok, true);
    assert.equal(enabled.enabled, true);
    assert.equal(enabled.running, true);
    assert.equal(enabled.port, port);

    const method = await fetch(base + MOBILE_ROUTE, { method: "DELETE" });
    assert.equal(method.status, 405);
  } finally {
    await closeServer(srv);
    await bridge.stop();
    cleanup();
  }
});
