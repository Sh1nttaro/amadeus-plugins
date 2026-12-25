// DOM test for amadeus-notes/lib/client.js: mounts the real React + MUI tree in
// jsdom against mocked plugin routes and drives the UI through the DOM.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { createRequire } = require("node:module");

const ROOT = path.resolve(__dirname, "..");
const req = createRequire(path.join(ROOT, "package.json"));
const { JSDOM } = req("jsdom");
const WidgetBox = require(path.join(ROOT, "companion", "renderer", "widgetbox.js"));

// ---------------------------------------------------------------- environment
const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>", {
  url: "http://127.0.0.1:19387/",
  pretendToBeVisual: true,
});
const w = dom.window;

global.window = w;
global.self = w;
global.document = w.document;
global.getComputedStyle = w.getComputedStyle.bind(w);
global.MutationObserver = w.MutationObserver;
global.requestAnimationFrame = (fn) => w.requestAnimationFrame(fn);
global.cancelAnimationFrame = (id) => w.cancelAnimationFrame(id);
// Expose every DOM constructor the library code may reference (Event, Node, DocumentFragment, …).
for (const key of Object.getOwnPropertyNames(w)) {
  if (!/^[A-Z]/.test(key)) continue;
  const value = w[key];
  if (typeof value !== "function") continue;
  try { global[key] = value; } catch (e) { /* ignore read-only globals */ }
}
w.matchMedia = w.matchMedia || ((query) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener() {},
  removeListener() {},
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent() { return false; },
}));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = req("react");
const ReactDOMClient = req("react-dom/client");
const { act } = React;

let plugin = null;
w.__ModuleLoader__ = { load(mod) { plugin = mod.factory((id) => req(id)); } };
req(path.join(ROOT, "lib", "client.js"));

// ---------------------------------------------------------------- fixtures
const TASKS = [
  {
    id: "t1", key: "NT-1", title: "Починить сборку", description: "## Детали\n- шаг 1\n- шаг 2",
    type: "bug", status: "todo", priority: "high", labels: ["ci", "срочно"], due: "2026-01-01",
    assignee: "Иван Петров", order: 1, created: "2026-12-01T10:00:00.000Z", updated: "2026-12-02T10:00:00.000Z",
    checklist: [{ id: "c1", text: "Разобрать лог", done: true }, { id: "c2", text: "Поправить тест", done: false }],
    parent: "", dependsOn: ["t2"], archived: false, archivedAt: "",
    history: [
      { id: "e1", at: "2026-12-01T10:00:00.000Z", kind: "created" },
      { id: "e2", at: "2026-12-01T11:00:00.000Z", kind: "updated", field: "status", label: "статус", from: "todo", to: "in_progress" },
      { id: "e3", at: "2026-12-01T12:00:00.000Z", kind: "comment", text: "Нашёл причину" },
      { id: "e4", at: "2026-12-01T13:00:00.000Z", kind: "updated", field: "checklist", label: "чек-лист", from: "0/2", to: "1/2" },
    ],
  },
  {
    id: "t2", key: "NT-2", title: "Добавить заметки", description: "", type: "story", status: "done", priority: "medium",
    labels: [], due: "", assignee: "", order: 1, created: "2026-12-02T10:00:00.000Z", updated: "2026-12-03T10:00:00.000Z", history: [],
    checklist: [], parent: "", dependsOn: [], archived: false, archivedAt: "",
  },
  {
    id: "t3", key: "NT-3", title: "Старая задача", description: "", type: "task", status: "done", priority: "low",
    labels: [], due: "", assignee: "", order: 2, created: "2026-11-01T10:00:00.000Z", updated: "2026-11-02T10:00:00.000Z", history: [],
    checklist: [], parent: "", dependsOn: [], archived: true, archivedAt: "2026-11-03T10:00:00.000Z",
  },
  {
    id: "t4", key: "NT-4", title: "Ждёт починки", description: "", type: "task", status: "in_progress", priority: "medium",
    labels: [], due: "", assignee: "Пётр", order: 1, created: "2026-12-05T10:00:00.000Z", updated: "2026-12-05T10:00:00.000Z", history: [],
    checklist: [], parent: "", dependsOn: ["t1"], archived: false, archivedAt: "",
  },
];

const NOTE_BODY = [
  "# Заголовок",
  "",
  "Обычный **жирный** и *курсив*, ~~зачёркнутый~~, `код` и [ссылка](https://example.com).",
  "",
  "## Список",
  "- пункт один",
  "- [x] готово",
  "- [ ] не готово",
  "",
  "> цитата",
  "",
  "```js",
  "const x = 1;",
  "```",
  "",
  "| A | B |",
  "| --- | --- |",
  "| 1 | 2 |",
  "",
  "---",
  "",
  "1. первый",
  "2. второй",
  "",
  "```mermaid",
  "graph TD",
  "  A --> B",
  "```",
  "",
  "```widget",
  "{",
  '  "type": "progress",',
  '  "title": "Переезд",',
  '  "items": [',
  '    { "text": "База", "done": true },',
  '    { "text": "Домены", "done": false }',
  "  ]",
  "}",
  "```",
].join("\n");

const WIDGET_EXAMPLE = {
  type: "progress",
  name: "Прогресс",
  hint: "Кольцо прогресса и чек-лист",
  snippet: '```widget\n{\n  "type": "progress",\n  "title": "Пример",\n  "items": []\n}\n```',
};

function makeWidgets() {
  return [
    {
      id: "n1", title: "Мой виджет", body: NOTE_BODY, tags: ["дом"], pinned: true, color: "amber",
      created: "2026-12-01T10:00:00.000Z", updated: "2026-12-03T10:00:00.000Z",
    },
  ];
}

// ---------------------------------------------------------------- mock backend
function splitList(value) {
  if (Array.isArray(value)) return value.slice();
  return String(value || "").split(",").map((s) => s.trim()).filter(Boolean);
}

function createBackend() {
  const state = {
    tasks: JSON.parse(JSON.stringify(TASKS)),
    widgets: JSON.parse(JSON.stringify(makeWidgets())),
    desktop: [],
    desktopHidden: false,
  };
  let taskSeq = 100;
  let widgetSeq = 100;
  let pinSeq = 1;
  const calls = [];
  const requests = [];

  const findTask = (id) => state.tasks.find((t) => t.id === id);
  const findWidget = (id) => state.widgets.find((n) => n.id === id);
  const json = (payload) => Promise.resolve({ json: () => Promise.resolve(payload) });
  const now = () => new Date().toISOString();

  function normalizeTaskPatch(task, patch) {
    if (patch.labels !== undefined) patch.labels = splitList(patch.labels);
    if (patch.checklist !== undefined) {
      patch.checklist = patch.checklist.map((item, i) => ({
        id: item.id || "c" + i,
        text: item.text,
        done: !!item.done,
      }));
    }
    Object.assign(task, patch);
    task.updated = now();
    return task;
  }

  function handleTasks(body) {
    const op = body.op;
    if (op === "create") {
      const input = body.input || {};
      taskSeq += 1;
      const task = {
        id: "t" + taskSeq, key: "NT-" + taskSeq,
        title: input.title, description: input.description || "",
        type: input.type || "task", status: input.status || "todo", priority: input.priority || "medium",
        labels: splitList(input.labels), due: input.due || "", assignee: input.assignee || "",
        checklist: (input.checklist || []).map((item, i) => ({ id: item.id || "c" + i, text: item.text, done: !!item.done })),
        parent: input.parent || "", dependsOn: (input.dependsOn || []).slice(),
        order: 1, created: now(), updated: now(), archived: false, archivedAt: "",
        history: [{ id: "e" + taskSeq, at: now(), kind: "created" }],
      };
      state.tasks.push(task);
      return { ok: true, task };
    }
    if (op === "update") {
      const task = findTask(body.id);
      if (!task) return { ok: false, error: "Задача не найдена" };
      normalizeTaskPatch(task, Object.assign({}, body.patch));
      if (body.patch && body.patch.archived !== undefined) {
        task.archived = !!body.patch.archived;
        task.archivedAt = task.archived ? now() : "";
      }
      return { ok: true, task };
    }
    if (op === "reorder") {
      const ids = body.ids || [];
      ids.forEach((id, index) => {
        const task = findTask(id);
        if (task) { task.status = body.status; task.order = index + 1; }
      });
      return { ok: true, tasks: ids.map(findTask).filter(Boolean) };
    }
    if (op === "duplicate") {
      const source = findTask(body.id);
      if (!source) return { ok: false, error: "Задача не найдена" };
      taskSeq += 1;
      const copy = JSON.parse(JSON.stringify(source));
      copy.id = "t" + taskSeq;
      copy.key = "NT-" + taskSeq;
      copy.title = source.title + " (копия)";
      copy.history = [];
      state.tasks.push(copy);
      return { ok: true, task: copy };
    }
    if (op === "delete") {
      const task = findTask(body.id);
      state.tasks = state.tasks.filter((t) => t.id !== body.id);
      return { ok: true, removed: task ? [task] : [] };
    }
    if (op === "bulk") {
      const ids = body.ids || [];
      if (body.delete) {
        const removed = state.tasks.filter((t) => ids.indexOf(t.id) >= 0);
        state.tasks = state.tasks.filter((t) => ids.indexOf(t.id) < 0);
        return { ok: true, removed };
      }
      // Like the old smoke mock: non-delete bulk ops are acknowledged without
      // mutating fixtures, so later steps keep the same board.
      return { ok: true, tasks: [] };
    }
    if (op === "comment") {
      const task = findTask(body.id);
      if (!task) return { ok: false, error: "Задача не найдена" };
      task.history = (task.history || []).concat([{ id: "e" + Math.random(), at: now(), kind: "comment", text: body.text }]);
      task.updated = now();
      return { ok: true, task };
    }
    return { ok: false, error: "Неизвестная операция " + op };
  }

  function handleWidgets(body) {
    const op = body.op;
    if (op === "create") {
      const input = body.input || {};
      widgetSeq += 1;
      const widget = {
        id: "n" + widgetSeq,
        title: input.title || "Новый виджет",
        body: input.body || "",
        tags: splitList(input.tags),
        pinned: !!input.pinned,
        color: input.color || "",
        created: now(),
        updated: now(),
      };
      state.widgets.push(widget);
      return { ok: true, widget };
    }
    if (op === "update") {
      const widget = findWidget(body.id);
      if (!widget) return { ok: false, error: "Виджет не найден" };
      const patch = Object.assign({}, body.patch);
      if (patch.tags !== undefined) patch.tags = splitList(patch.tags);
      Object.assign(widget, patch, { updated: now() });
      return { ok: true, widget };
    }
    if (op === "delete") {
      state.widgets = state.widgets.filter((n) => n.id !== body.id);
      return { ok: true };
    }
    return { ok: false, error: "Неизвестная операция " + op };
  }

  function desktopPayload(extra) {
    return Object.assign({
      ok: true,
      widgets: state.desktop,
      desktopHidden: state.desktopHidden,
      desktopError: "",
    }, extra || {});
  }

  function handleDesktop(body) {
    if (body.op === "add") {
      pinSeq += 1;
      const pin = {
        id: "d" + pinSeq, kind: body.kind, refId: body.refId,
        x: null, y: null, w: 340, h: 220, top: true, hidden: false,
      };
      state.desktop = state.desktop.filter((p) => !(p.kind === pin.kind && p.refId === pin.refId)).concat([pin]);
      return desktopPayload({ widget: pin });
    }
    if (body.op === "remove") {
      state.desktop = state.desktop.filter((p) => p.id !== body.id);
      return desktopPayload();
    }
    if (body.op === "visibility") {
      state.desktopHidden = !!body.hidden;
      return desktopPayload();
    }
    if (body.op === "update") {
      const pin = state.desktop.find((p) => p.id === body.id);
      if (pin) Object.assign(pin, body.patch || {});
      return desktopPayload();
    }
    return { ok: false, error: "Неизвестная операция " + body.op };
  }

  const mobileState = {
    enabled: false,
    port: 19390,
    token: "tok-abcdefghijklmnop",
  };
  function mobilePayload() {
    return {
      ok: true,
      enabled: mobileState.enabled,
      running: mobileState.enabled,
      port: mobileState.port,
      token: mobileState.token,
      urls: [{
        label: "Локальная сеть",
        ip: "192.168.0.7",
        url: "http://192.168.0.7:" + mobileState.port + "/m/" + mobileState.token,
      }],
      error: "",
    };
  }

  function fetchMock(url, opts) {
    const method = (opts && opts.method) || "GET";
    const headers = (opts && opts.headers) || {};
    const raw = opts && opts.body;
    const target = String(url);
    requests.push({ url: target, method, headers, body: raw });
    if (target === "/amadeus-notes/mobile") {
      if (method === "GET") return json(mobilePayload());
      const body = JSON.parse(raw || "{}");
      calls.push({ route: "mobile", op: body.op, body });
      if (body.op === "enable") {
        mobileState.enabled = true;
        if (body.port) mobileState.port = Number(body.port);
      }
      if (body.op === "disable") mobileState.enabled = false;
      if (body.op === "rotate") mobileState.token = "tok-rotated-000000000";
      if (body.op === "port") mobileState.port = Number(body.port);
      return json(mobilePayload());
    }
    if (target === "/amadeus-notes/media" && method === "POST") {
      const name = decodeURIComponent(headers["x-media-name"] || "file");
      return json({ ok: true, name, url: "local:" + name, size: 123 });
    }
    if (method === "POST" && target.indexOf("/amadeus-notes/media/") === 0) {
      const name = decodeURIComponent(target.slice("/amadeus-notes/media/".length));
      const body = JSON.parse(raw || "{}");
      calls.push({ route: "media", op: body.op, body, name });
      return json({
        ok: true,
        name,
        block: body.block,
        body: '```widget\n{\n  "type": "checklist",\n  "items": [\n    { "text": "Раз", "done": true }\n  ]\n}\n```\n',
      });
    }
    if (target === "/amadeus-notes/state") {
      return json({
        ok: true,
        tasks: state.tasks,
        widgets: state.widgets,
        desktop: state.desktop,
        desktopHidden: state.desktopHidden,
      });
    }
    if (target === "/amadeus-notes/widget-examples") {
      return json({ ok: true, examples: [WIDGET_EXAMPLE] });
    }
    if (target === "/amadeus-notes/tasks") {
      const body = JSON.parse(raw || "{}");
      calls.push({ route: "tasks", op: body.op, body });
      return json(handleTasks(body));
    }
    if (target === "/amadeus-notes/widgets") {
      const body = JSON.parse(raw || "{}");
      calls.push({ route: "widgets", op: body.op, body });
      return json(handleWidgets(body));
    }
    if (target === "/amadeus-notes/desktop") {
      const body = JSON.parse(raw || "{}");
      calls.push({ route: "desktop", op: body.op, body });
      return json(handleDesktop(body));
    }
    return json({ ok: true });
  }

  return { state, calls, requests, fetch: fetchMock };
}

// ---------------------------------------------------------------- DOM helpers
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const norm = (value) => String(value || "").replace(/\s+/g, " ").trim();
const text = () => w.document.body.textContent || "";
const bodyText = () => norm(text());
const qa = (selector, root = w.document) => Array.from(root.querySelectorAll(selector));
const q = (selector, root = w.document) => root.querySelector(selector);

async function flush(ms = 0) {
  await act(async () => { await sleep(ms); });
}

async function clickElement(el) {
  assert.ok(el, "expected a DOM element to click");
  await act(async () => {
    el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true, view: w, button: 0 }));
  });
}

async function clickButton(label, root = w.document) {
  const el = qa("button", root).find((b) => norm(b.textContent) === norm(label));
  assert.ok(el, "button not found: " + label);
  await clickElement(el);
  return el;
}

async function clickButtonLabel(ariaLabel, root = w.document) {
  const el = qa("button", root).find((b) => b.getAttribute("aria-label") === ariaLabel);
  assert.ok(el, "button with aria-label not found: " + ariaLabel);
  await clickElement(el);
  return el;
}

async function clickMenuItem(label) {
  const items = qa('[role="menuitem"]');
  const el = items.find((item) => norm(item.textContent) === norm(label))
    || items.find((item) => norm(item.textContent).indexOf(norm(label)) === 0);
  assert.ok(el, "menu item not found: " + label + " in " + items.map((i) => norm(i.textContent)).join(" | "));
  await clickElement(el);
  return el;
}

async function setFieldValue(el, value) {
  assert.ok(el, "expected an input to type into");
  const proto = el.tagName === "TEXTAREA" ? w.HTMLTextAreaElement.prototype : w.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
  await act(async () => {
    setter.call(el, value);
    el.dispatchEvent(new w.Event("input", { bubbles: true }));
  });
}

async function chooseOption(select, value) {
  assert.ok(select, "expected a select element");
  const setter = Object.getOwnPropertyDescriptor(w.HTMLSelectElement.prototype, "value").set;
  await act(async () => {
    setter.call(select, value);
    select.dispatchEvent(new w.Event("change", { bubbles: true }));
  });
}

async function pressEscape(el) {
  const target = el || w.document.activeElement || w.document.body;
  await act(async () => {
    target.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  });
}

// ---------------------------------------------------------------- harness
async function mountApp(tab) {
  w.document.body.innerHTML = "";
  w.localStorage.clear();
  if (tab) w.localStorage.setItem("amadeus-notes-tab", tab);

  const backend = createBackend();
  const widgetCalls = [];
  globalThis.fetch = w.fetch = backend.fetch;
  w.AmadeusWidgets = {
    update(host, source, opts) {
      if (host) host.__widgetSource = source;
      widgetCalls.push({ host, source, opts: opts || {} });
    },
    unmount() {},
    applyActionToBody: WidgetBox.applyActionToBody,
    parseSpec: WidgetBox.parseSpec,
    widgetSources: WidgetBox.widgetSources,
  };

  const registered = [];
  const ctx = {
    slots: {
      inject(name, fn) { fn(); },
      register(meta, component) {
        registered.push({ meta, component });
        return () => {};
      },
    },
  };
  plugin.apply(ctx);
  const main = registered.find((r) => r.meta.name === "main").component;
  const container = w.document.createElement("div");
  w.document.body.appendChild(container);
  const root = ReactDOMClient.createRoot(container);

  await act(async () => { root.render(React.createElement(main)); });
  await flush(30);

  return {
    backend,
    widgetCalls,
    registered,
    text: bodyText,
    async unmount() {
      await act(async () => { root.unmount(); });
      await flush(0);
    },
  };
}

// ---------------------------------------------------------------- tests
test("plugin registers the plugin page, sidebar icon and main panel", () => {
  const registered = [];
  const ctx = {
    slots: {
      inject(name, fn) { fn(); },
      register(meta, component) { registered.push({ meta, component }); return () => {}; },
    },
  };
  plugin.apply(ctx);

  assert.deepEqual(plugin.inject, ["slots"]);
  assert.equal(typeof plugin.apply, "function");

  const page = registered.find((r) => r.meta.name === "plugins.item");
  assert.ok(page, "plugins.item slot missing");
  assert.equal(page.meta.id, "amadeus-notes");
  assert.equal(typeof page.meta.label, "function");
  assert.match(String(page.meta.label()), /Задачи/);
  assert.match(page.component({ view: "summary" }), /Канбан/);

  const panel = registered.find((r) => r.meta.name === "sidebar.panellist");
  assert.ok(panel, "sidebar.panellist slot missing");
  assert.equal(panel.meta.id, "amadeus-notes");
  assert.equal(panel.meta.order, 5);
  assert.match(String(panel.meta.label()), /Задачи/);
  const icon = panel.component({ size: 16, active: false });
  assert.ok(icon && typeof icon === "object" && icon.$$typeof, "panel icon component must return a React element");

  const main = registered.find((r) => r.meta.name === "main");
  assert.ok(main, "main slot missing");
  assert.equal(main.meta.key, "amadeus-notes");
});

test("tasks tab: board, filters, menu, bulk actions, dialog, table and desktop drawer", async () => {
  const app = await mountApp("tasks");
  try {
    // board renders columns, cards, counters and relations
    assert.match(app.text(), /Задачи и виджеты/);
    assert.match(app.text(), /Починить сборку/);
    assert.match(app.text(), /К выполнению/);
    assert.match(app.text(), /В работе/);
    assert.match(app.text(), /На проверке/);
    assert.match(app.text(), /Готово/);
    assert.match(app.text(), /NT-1/);
    assert.match(app.text(), /1\/2/);
    assert.match(app.text(), /NT-2/);
    assert.match(app.text(), /Архив \(1\)/);
    assert.match(norm(q('[title="Активных задач"]').textContent), /3/);
    assert.match(norm(q('[title="В работе"]').textContent), /1/);
    assert.match(norm(q('[title="Просрочено"]').textContent), /1/);

    // quick filter "Без срока"
    await clickElement(qa('[class*="MuiChip-root"]').find((chip) => norm(chip.textContent) === "Без срока"));
    await flush(20);
    assert.doesNotMatch(app.text(), /Починить сборку/);
    assert.match(app.text(), /Ждёт починки/);
    await clickElement(qa('[class*="MuiChip-root"]').find((chip) => norm(chip.textContent) === "Все"));
    await flush(20);
    assert.match(app.text(), /Починить сборку/);

    // card menu: duplicate
    const menuButtons = () => qa('button[aria-label="Действия с задачей"]');
    await clickElement(menuButtons()[0]);
    await flush(20);
    assert.ok(qa('[role="menuitem"]').length >= 4, "task menu did not open");
    assert.match(bodyText(), /Дублировать/);
    await clickMenuItem("Дублировать");
    await flush(20);
    assert.ok(app.backend.calls.some((c) => c.route === "tasks" && c.op === "duplicate" && c.body.id === "t1"));
    assert.equal(qa('[role="menuitem"]').length, 0, "menu must close after action");

    // card menu: two-step delete (not confirmed)
    await clickElement(menuButtons()[0]);
    await flush(20);
    await clickMenuItem("Удалить");
    await flush(20);
    assert.match(bodyText(), /Точно удалить\?/);
    assert.ok(!app.backend.calls.some((c) => c.route === "tasks" && c.op === "delete"));
    await pressEscape(q('[role="menu"]'));
    await flush(20);
    assert.equal(qa('[role="menu"]').length, 0, "menu must close on Escape");

    // selection checkbox opens the bulk bar and archives selected
    const cardCheck = q('input[aria-label="Выбрать задачу"]');
    await clickElement(cardCheck);
    await flush(20);
    assert.match(app.text(), /Выбрано: 1/);
    await clickButton("В архив");
    await flush(30);
    assert.ok(app.backend.calls.some((c) => c.route === "tasks" && c.op === "bulk" && c.body.patch && c.body.patch.archived === true));
    await flush(20);
    assert.doesNotMatch(app.text(), /Выбрано: 1/, "bulk bar must close after archive");

    // archive view toggle
    await clickButton("Архив (1)");
    await flush(20);
    assert.match(app.text(), /Старая задача/);
    assert.doesNotMatch(app.text(), /Починить сборку/);
    await clickButton("Архив (1)");
    await flush(20);
    assert.match(app.text(), /Починить сборку/);

    // open a task card -> edit dialog with history, checklist, relations, desktop pin
    await clickElement(qa("p,span,h6,div").find((el) => el.children.length === 0 && norm(el.textContent) === "Починить сборку"));
    await flush(30);
    assert.match(app.text(), /NT-1 · Редактирование/);
    assert.match(app.text(), /Нашёл причину/);
    assert.match(app.text(), /статус: К выполнению → В работе/);
    assert.match(app.text(), /чек-лист: 0\/2 → 1\/2/);
    assert.match(app.text(), /Чек-лист · 1\/2/);
    assert.match(app.text(), /Родительская задача/);
    assert.match(app.text(), /Зависит от/);
    assert.match(app.text(), /Блокирует/);
    assert.match(app.text(), /NT-4/);

    const checkInputs = () => qa('input[aria-label="Пункт чек-листа"]');
    assert.equal(checkInputs().length, 2);
    assert.equal(checkInputs()[0].value, "Разобрать лог");
    await setFieldValue(checkInputs()[1], "Поправить тест 2");
    await flush(20);
    assert.equal(checkInputs()[1].value, "Поправить тест 2");

    await clickButton("На рабочий стол");
    await flush(30);
    assert.ok(app.backend.calls.some((c) => c.route === "desktop" && c.op === "add" && c.body.kind === "task" && c.body.refId === "t1"));
    await flush(20);
    assert.ok(qa("button").some((b) => norm(b.textContent) === "С рабочего стола"), "task dialog pin label must flip");

    await clickButtonLabel("Закрыть");
    await flush(30);
    assert.doesNotMatch(app.text(), /NT-1 · Редактирование/);

    // create dialog: validation error, then create
    await clickButton("Создать задачу");
    await flush(30);
    assert.match(app.text(), /Новая задача/);
    const dialog = q('[role="dialog"]');
    assert.ok(dialog, "create dialog missing");
    const createBtn = qa("button", dialog).find((b) => norm(b.textContent) === "Создать");
    await clickElement(createBtn);
    await flush(20);
    assert.match(norm(dialog.textContent), /Введите название задачи/);
    const titleInput = q("input", dialog);
    await setFieldValue(titleInput, "Новая срочная");
    await flush(10);
    await clickElement(qa("button", dialog).find((b) => norm(b.textContent) === "Создать"));
    await flush(40);
    assert.ok(app.backend.calls.some((c) => c.route === "tasks" && c.op === "create" && c.body.input.title === "Новая срочная"));
    assert.doesNotMatch(app.text(), /Новая задача/);
    assert.match(app.text(), /Новая срочная/);

    // list view: columns, sorting, inline status, select all
    await clickButtonLabel("Список");
    await flush(20);
    assert.match(app.text(), /Обновлено/);
    assert.match(app.text(), /Исполнитель/);
    assert.match(app.text(), /Связи/);
    assert.match(app.text(), /Иван Петров/);

    const sortHead = qa(".MuiTableSortLabel-root").find((el) => norm(el.textContent) === "Приоритет");
    assert.ok(sortHead, "sortable header missing");
    await clickElement(sortHead);
    await flush(20);
    assert.ok(q(".MuiTableSortLabel-iconDirectionDesc"), "priority column must sort descending first");

    const inlineStatus = q('select[aria-label="Статус задачи NT-1"]');
    assert.ok(inlineStatus, "inline status select missing");
    await chooseOption(inlineStatus, "review");
    await flush(30);
    assert.ok(app.backend.calls.some((c) => c.route === "tasks" && c.op === "update" && c.body.id === "t1" && c.body.patch.status === "review"));
    assert.equal(q('select[aria-label="Статус задачи NT-1"]').value, "review");

    const allCheck = q('input[aria-label="Выбрать все"]');
    assert.ok(allCheck, "select-all checkbox missing");
    await clickElement(allCheck);
    await flush(20);
    assert.match(app.text(), /Снять выделение/);
    await clickButton("Снять выделение");
    await flush(20);
    assert.doesNotMatch(app.text(), /Снять выделение/);

    // blocked task: closing it shows the dependency warning
    const t4row = qa("tr").find((row) => norm(row.textContent).includes("Ждёт починки"));
    assert.ok(t4row, "t4 row missing");
    await clickElement(t4row);
    await flush(30);
    assert.match(app.text(), /NT-4 · Редактирование/);
    const statusSelect = q('select[aria-label="Статус"]');
    assert.ok(statusSelect, "status select in dialog missing");
    await chooseOption(statusSelect, "done");
    await flush(20);
    assert.match(app.text(), /Задача закрывается, но зависимости ещё не готовы: NT-1/);
    await clickButtonLabel("Закрыть");
    await flush(30);

    // desktop drawer: pinned task, master switch, per-window visibility, remove
    await clickButtonLabel("Рабочий стол: виджеты и задачи");
    await flush(40);
    assert.match(app.text(), /Показывать на рабочем столе/);
    assert.match(app.text(), /Починить сборку/);
    assert.match(app.text(), /Задача · NT-1/);
    const master = q('input[aria-label="Показывать виджеты и задачи на рабочем столе"]')
      || q('.MuiDrawer-root input[type="checkbox"]');
    assert.ok(master, "master switch missing: " + qa(".MuiDrawer-root input").map((i) => i.outerHTML).join(" "));
    await clickElement(master);
    await flush(30);
    assert.ok(app.backend.calls.some((c) => c.route === "desktop" && c.op === "visibility" && c.body.hidden === true));
    assert.match(app.text(), /Скрыто — закреплённые окна не мешают/);
    await clickButtonLabel("Скрыть виджет");
    await flush(30);
    assert.ok(app.backend.calls.some((c) => c.route === "desktop" && c.op === "update" && c.body.patch && c.body.patch.hidden === true));
    assert.ok(q('button[aria-label="Показать виджет"]'), "pin visibility icon must flip");

    // window size controls: width / manual height steppers and «Авто» (height by content)
    const sizeRow = q('[data-pin-size]');
    assert.ok(sizeRow, "pin size row missing");
    assert.match(sizeRow.textContent, /340 × 220 · высота по содержимому/);
    await clickButtonLabel("Увеличить ширину окна");
    await flush(30);
    assert.ok(app.backend.calls.some((c) => c.route === "desktop" && c.op === "update" && c.body.patch && c.body.patch.w === 360));
    assert.match(q('[data-pin-size]').textContent, /360 × 220 · высота по содержимому/);
    await clickButtonLabel("Увеличить высоту окна");
    await flush(30);
    assert.ok(app.backend.calls.some((c) => c.route === "desktop" && c.op === "update" && c.body.patch && c.body.patch.h === 240 && c.body.patch.autoH === false));
    assert.match(q('[data-pin-size]').textContent, /360 × 240/);
    assert.doesNotMatch(q('[data-pin-size]').textContent, /высота по содержимому/);
    await clickButtonLabel("Высота по содержимому");
    await flush(30);
    assert.ok(app.backend.calls.some((c) => c.route === "desktop" && c.op === "update" && c.body.patch && c.body.patch.autoH === true));
    assert.match(q('[data-pin-size]').textContent, /высота по содержимому/);

    await clickButtonLabel("Убрать с рабочего стола");
    await flush(30);
    assert.ok(app.backend.calls.some((c) => c.route === "desktop" && c.op === "remove"));
    assert.match(app.text(), /Ничего не закреплено/);
    await clickButtonLabel("Закрыть шторку");
    await flush(40);
    assert.doesNotMatch(app.text(), /Показывать на рабочем столе/);
  } finally {
    await app.unmount();
  }
});

test("widgets tab: editor renders markdown, widget blocks, formatting and autosave", async () => {
  const app = await mountApp("widgets");
  try {
    assert.match(app.text(), /Мой виджет/);
    assert.match(app.text(), /Заголовок/);
    assert.match(app.text(), /жирный/);
    assert.match(app.text(), /готово/);
    assert.match(app.text(), /const x = 1;/);
    assert.match(app.text(), /цитата/);
    assert.match(app.text(), /первый/);
    assert.match(app.text(), /ссылка/);
    assert.match(app.text(), /graph TD/);
    assert.ok(q(".an-live-field"), "live markdown field missing");
    assert.equal(qa("textarea").length, 0, "textareas must appear only for the active block");
    assert.ok(qa('button[aria-label="Жирный"]').length === 1, "format button missing");
    assert.ok(q('button[aria-label="Диаграмма Mermaid"]'), "mermaid format button missing");
    assert.ok(q('button[aria-label="Виджет: вставить пример"]'), "widget format button missing");

    // widget block renders through widgetbox with media base and accent
    await flush(20);
    const widgetCard = q(".an-widget");
    assert.ok(widgetCard, "widget card not rendered in the live field");
    assert.doesNotMatch(app.text(), /"title": "Переезд"/);
    const widgetCall = app.widgetCalls.filter((c) => String(c.source).includes('"title": "Переезд"')).pop();
    assert.ok(widgetCall, "widget card did not mount into widgetbox");
    assert.match(String(widgetCall.source), /^```widget/);
    assert.equal(widgetCall.opts.interactive, true);
    assert.equal(typeof widgetCall.opts.onAction, "function");
    assert.equal(String(widgetCall.opts.accent).toLowerCase(), "#f59e0b");
    assert.deepEqual(widgetCall.opts.media, { base: "/amadeus-notes/media/", files: false });

    // a click inside the widget rewrites the JSON and autosaves
    await act(async () => { widgetCall.opts.onAction({ type: "toggle", index: 1 }); });
    await flush(40);
    await flush(750);
    const bodySaves = () => app.backend.calls
      .filter((c) => c.route === "widgets" && c.op === "update" && c.body.patch && String(c.body.patch.body || "").includes('"title": "Переезд"'));
    const widgetSave = bodySaves().pop();
    assert.ok(widgetSave, "widget click did not trigger a widget save");
    const savedSpec = WidgetBox.parseSpec(WidgetBox.widgetSources(widgetSave.body.patch.body)[0]).spec;
    assert.ok(savedSpec, "saved body has no widget block");
    assert.equal(savedSpec.items[0].done, true);
    assert.equal(savedSpec.items[1].done, true);
    assert.match(app.text(), /Сохранено/);

    // widget examples menu inserts a ready block
    await clickButtonLabel("Виджет: вставить пример");
    await flush(60);
    assert.match(bodyText(), /Прогресс/);
    await clickMenuItem("Прогресс");
    await flush(40);
    let textarea = q("textarea");
    assert.ok(textarea, "active block textarea missing after inserting a widget");
    assert.match(textarea.value, /"title": "Пример"/);
    await pressEscape(textarea);
    await flush(40);
    await flush(750);
    assert.equal(qa("textarea").length, 0, "escape must close the block editor");
    assert.ok(app.widgetCalls.some((c) => String(c.source).includes('"title": "Пример"')), "inserted widget example is not rendered");

    // checkbox click in the rendered field toggles [ ] -> [x] and autosaves
    const blockWithTask = qa(".an-live-block").find((block) => norm(block.textContent).includes("не готово"));
    assert.ok(blockWithTask, "task block not rendered");
    const pendingTask = qa("li[data-task]", blockWithTask).find((li) => norm(li.textContent).includes("не готово"));
    assert.ok(pendingTask, "unchecked task line not rendered");
    await clickElement(q(".an-check", pendingTask));
    await flush(40);
    await flush(750);
    assert.ok(
      app.backend.calls.some((c) => c.route === "widgets" && c.op === "update" && String(c.body.patch.body || "").includes("- [x] не готово")),
      "checkbox toggle was not saved",
    );

    // click a block -> it becomes the only editable raw block
    const headingBlock = qa(".an-live-block").find((block) => norm(block.textContent).includes("Заголовок"));
    assert.ok(headingBlock, "heading block missing");
    await clickElement(q("h1", headingBlock) || headingBlock);
    await flush(30);
    textarea = q("textarea");
    assert.ok(textarea, "active block textarea missing");
    assert.equal(textarea.value, "# Заголовок");
    await setFieldValue(textarea, "# Новый текст");
    await flush(40);
    await flush(750);
    assert.ok(app.backend.calls.some((c) => c.route === "widgets" && c.op === "update" && String(c.body.patch.body || "").includes("Новый текст")), "autosave did not send the edited block");

    // bold formatting is applied to the active block
    await clickButtonLabel("Жирный");
    await flush(40);
    textarea = q("textarea");
    assert.ok(textarea && String(textarea.value).includes("жирный текст"), "bold formatting not applied to the active block");
    await pressEscape(textarea);
    await flush(40);
    await flush(750);

    // desktop pin from the widget editor
    await clickButton("На рабочий стол");
    await flush(40);
    assert.ok(app.backend.calls.some((c) => c.route === "desktop" && c.op === "add" && c.body.kind === "widget" && c.body.refId === "n1"));
    await flush(20);
    assert.ok(qa("button").some((b) => norm(b.textContent) === "С рабочего стола"), "editor pin label must flip");

    // create a widget
    await clickButtonLabel("Новый виджет");
    await flush(40);
    assert.ok(app.backend.calls.some((c) => c.route === "widgets" && c.op === "create"));
    await flush(30);
    assert.match(app.text(), /Новый виджет/);

    // delete it (two-step)
    await clickButton("Удалить");
    await flush(20);
    assert.ok(qa("button").some((b) => norm(b.textContent) === "Точно удалить?"), "two-step delete missing");
    await clickButton("Точно удалить?");
    await flush(40);
    assert.ok(app.backend.calls.some((c) => c.route === "widgets" && c.op === "delete"));
    await flush(40);

    // search filters the sidebar
    const search = q('input[aria-label="Поиск виджетов…"]');
    assert.ok(search, "widget search field missing");
    await setFieldValue(search, "нет такого");
    await flush(20);
    assert.match(app.text(), /Виджетов пока нет\./);
    await setFieldValue(search, "");
    await flush(20);
    assert.match(app.text(), /Мой виджет/);
  } finally {
    await app.unmount();
  }
});

test("widgets tab: theme, font and text scale restyle the widget and autosave", async () => {
  const app = await mountApp("widgets");
  try {
    assert.ok(q('[role="group"][aria-label="Тема виджета"]'), "theme chips missing");
    assert.ok(q('[role="group"][aria-label="Шрифт виджета"]'), "font chips missing");
    assert.ok(q('[role="group"][aria-label="Размер текста виджета"]'), "text scale group missing");
    assert.ok(q('button[aria-label="Размер текста 100%"]'), "scale readout missing");
    assert.equal(q(".an-live-surface").getAttribute("data-theme"), null, "a plain widget must not carry a theme");

    // theme preset: applied to the surface, autosaved and handed to widgetbox for the cards
    await clickButtonLabel("Тема: Неон");
    await flush(40);
    assert.equal(q(".an-live-surface").getAttribute("data-theme"), "neon");
    await flush(750);
    assert.ok(
      app.backend.calls.some((c) => c.route === "widgets" && c.op === "update" && c.body.patch && c.body.patch.theme === "neon"),
      "theme change was not saved",
    );
    assert.ok(app.widgetCalls.some((c) => c.opts && c.opts.theme === "neon"), "widgetbox did not receive the theme");

    // explicit font wins over the theme default (terminal -> mono) and styles the field text
    await clickButtonLabel("Шрифт: Моно");
    await flush(40);
    assert.match(String(q(".an-live-surface").style.fontFamily), /monospace/i);
    await flush(750);
    assert.ok(app.backend.calls.some((c) => c.route === "widgets" && c.op === "update" && c.body.patch && c.body.patch.font === "mono"));
    assert.ok(app.widgetCalls.some((c) => c.opts && c.opts.font === "mono"));

    // text scale: 100% -> 110% in 5% steps, the whole widget zooms
    await clickButtonLabel("Увеличить размер текста");
    await clickButtonLabel("Увеличить размер текста");
    await flush(40);
    assert.ok(q('button[aria-label="Размер текста 110%"]'), "scale readout did not follow");
    assert.equal(q(".an-live-surface").style.zoom, "1.1");
    await flush(750);
    assert.ok(app.backend.calls.some((c) => c.route === "widgets" && c.op === "update" && c.body.patch && c.body.patch.scale === 1.1));

    // reset everything back to the default look
    await clickButtonLabel("Размер текста 110%");
    await clickButtonLabel("Тема: Обычный");
    await clickButtonLabel("Шрифт: По умолчанию");
    await flush(40);
    assert.equal(q(".an-live-surface").getAttribute("data-theme"), null);
    assert.equal(q(".an-live-surface").style.zoom, "");
    assert.equal(q(".an-live-surface").style.fontFamily, "");
    await flush(750);
    const reset = app.backend.calls.filter((c) => c.route === "widgets" && c.op === "update").pop();
    assert.equal(reset.body.patch.theme, "");
    assert.equal(reset.body.patch.font, "");
    assert.equal(reset.body.patch.scale, 1);
  } finally {
    await app.unmount();
  }
});

test("widgets tab: media library upload via attach button and drag-and-drop", async () => {
  const app = await mountApp("widgets");
  try {
    assert.ok(
      app.widgetCalls.some((c) => c.opts && c.opts.media && c.opts.media.base === "/amadeus-notes/media/" && c.opts.media.files === false),
      "widget cards must pass media {base:'/amadeus-notes/media/', files:false}",
    );

    // attach button + hidden file input
    const attachButton = q('button[aria-label^="Прикрепить файл"]');
    assert.ok(attachButton, "attach button missing in the format bar");
    const fileInput = q('input[type="file"]');
    assert.ok(fileInput, "hidden file input missing");
    assert.equal(fileInput.getAttribute("accept"), null, "file input must not restrict file types");

    const clip = new w.File(["binary"], "clip 1.mp4", { type: "video/mp4" });
    Object.defineProperty(fileInput, "files", { value: [clip], configurable: true });
    await act(async () => { fileInput.dispatchEvent(new w.Event("change", { bubbles: true })); });
    await flush(80);
    const mediaPosts = app.backend.requests.filter((r) => r.url === "/amadeus-notes/media" && r.method === "POST");
    assert.equal(mediaPosts.length, 1, "media upload POST not sent");
    assert.equal(mediaPosts[0].headers["x-media-name"], encodeURIComponent("clip 1.mp4"));
    assert.equal(mediaPosts[0].headers["content-type"], "video/mp4");
    assert.equal(mediaPosts[0].body, clip);

    const textarea = q("textarea");
    assert.ok(textarea, "media upload must activate the inserted block");
    assert.match(textarea.value, /"url": "local:clip 1\.mp4"/);
    assert.match(textarea.value, /"type": "video"/);
    await pressEscape(textarea);
    await flush(40);
    await flush(100);
    assert.ok(app.widgetCalls.some((c) => String(c.source).includes('"url": "local:clip 1.mp4"')), "uploaded media widget is not rendered");

    // drag-and-drop of an audio file onto the live field
    const dropField = q(".an-live-field");
    assert.ok(dropField, "live field missing");
    const audio = new w.File(["binary"], "song.mp3", { type: "audio/mpeg" });
    const dropEvent = new w.Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(dropEvent, "dataTransfer", { value: { files: [audio], types: ["Files"] } });
    await act(async () => { dropField.dispatchEvent(dropEvent); });
    await flush(80);
    assert.equal(dropEvent.defaultPrevented, true, "drop must call preventDefault");
    const allPosts = app.backend.requests.filter((r) => r.url === "/amadeus-notes/media" && r.method === "POST");
    assert.equal(allPosts.length, 2, "dropped file was not uploaded");
    assert.equal(allPosts[1].headers["x-media-name"], "song.mp3");
    const dropTextarea = q("textarea");
    assert.ok(dropTextarea, "dropped media must activate the inserted block");
    assert.match(dropTextarea.value, /"type": "audio"/);
    assert.match(dropTextarea.value, /"url": "local:song\.mp3"/);
    await pressEscape(dropTextarea);
    await flush(40);
    await flush(100);
    assert.ok(app.widgetCalls.some((c) => String(c.source).includes('"url": "local:song.mp3"')), "dropped media widget is not rendered");
  } finally {
    await app.unmount();
  }
});

test("widgets tab: attaching a document file inserts a document widget and posts document actions", async () => {
  const app = await mountApp("widgets");
  try {
    const fileInput = q('input[type="file"]');
    assert.ok(fileInput, "hidden file input missing");
    assert.equal(fileInput.getAttribute("accept"), null, "file input must not restrict file types");

    const doc = new w.File(["# Заметки\n\n- [ ] Раз"], "notes.md", { type: "text/markdown" });
    Object.defineProperty(fileInput, "files", { value: [doc], configurable: true });
    await act(async () => { fileInput.dispatchEvent(new w.Event("change", { bubbles: true })); });
    await flush(80);
    const textarea = q("textarea");
    assert.ok(textarea, "document upload must activate the inserted block");
    assert.match(textarea.value, /"type": "document"/);
    assert.match(textarea.value, /"url": "local:notes\.md"/);
    await pressEscape(textarea);
    await flush(40);
    await flush(100);

    const call = app.widgetCalls.filter((c) => String(c.source).includes('"type": "document"')).pop();
    assert.ok(call, "document widget is not rendered");
    assert.equal(typeof call.opts.onDocumentAction, "function");
    assert.match(String(call.opts.mermaidSrc || ""), /mermaid\.min\.js$/);

    // a click inside a widget nested in the .md file rewrites that file through the media route
    const res = await call.opts.onDocumentAction("local:notes.md", 0, { type: "toggle", index: 0 });
    assert.equal(res.ok, true);
    assert.match(res.body, /"done": true/);
    const post = app.backend.requests.filter((r) => r.url === "/amadeus-notes/media/notes.md" && r.method === "POST").pop();
    assert.ok(post, "document action POST missing");
    assert.equal(post.headers["content-type"], "application/json");
    assert.deepEqual(JSON.parse(post.body), { op: "widget-action", block: 0, action: { type: "toggle", index: 0 } });
    assert.ok(app.backend.calls.some((c) => c.route === "media" && c.op === "widget-action"));

    // remote documents are read-only
    const readOnly = await call.opts.onDocumentAction("https://example.com/notes.md", 0, { type: "toggle", index: 0 });
    assert.equal(readOnly.ok, false);
    assert.match(readOnly.error, /только для чтения/);
  } finally {
    await app.unmount();
  }
});

test("mobile access: header button opens the phone dialog, enables the bridge, rotates the token", async () => {
  const app = await mountApp("tasks");
  try {
    await clickButtonLabel("Доступ с телефона");
    await flush(40);
    let dialog = q('[role="dialog"]');
    assert.ok(dialog, "mobile dialog missing");
    assert.match(norm(dialog.textContent), /С телефоном/);
    assert.match(norm(dialog.textContent), /Порт по умолчанию 19390/);
    const toggle = q('input[aria-label="Доступ с телефона"]');
    assert.ok(toggle, "mobile switch missing");
    assert.equal(toggle.checked, false);

    // enabling starts the bridge and reveals the QR code with the LAN link
    await clickElement(toggle);
    await flush(40);
    assert.ok(app.backend.calls.some((c) => c.route === "mobile" && c.op === "enable"));
    const qr = q('svg[aria-label="QR-код для подключения телефона"]');
    assert.ok(qr, "QR code missing");
    assert.ok(qa("rect", qr).length > 100, "QR code must contain the module rects");
    dialog = q('[role="dialog"]');
    assert.match(norm(dialog.textContent), /http:\/\/192\.168\.0\.7:19390\/m\/tok-abcdefghijklmnop/);
    assert.match(norm(dialog.textContent), /Локальная сеть/);
    assert.match(norm(dialog.textContent), /Tailscale/);
    assert.ok(q('input[aria-label="Порт мобильного доступа"]'), "port input missing");

    // changing the port applies it and the links follow
    await setFieldValue(q('input[aria-label="Порт мобильного доступа"]'), "19391");
    await flush(10);
    await clickButton("Применить", dialog);
    await flush(40);
    assert.ok(app.backend.calls.some((c) => c.route === "mobile" && c.op === "port" && c.body.port === 19391));
    assert.match(norm(q('[role="dialog"]').textContent), /http:\/\/192\.168\.0\.7:19391\/m\//);

    // rotating invalidates the old link shown in the dialog
    await clickButton("Пересоздать токен", q('[role="dialog"]'));
    await flush(40);
    assert.ok(app.backend.calls.some((c) => c.route === "mobile" && c.op === "rotate"));
    assert.match(norm(q('[role="dialog"]').textContent), /tok-rotated-000000000/);
    assert.doesNotMatch(norm(q('[role="dialog"]').textContent), /tok-abcdefghijklmnop/);

    // disabling hides the QR code and closes cleanly
    await clickElement(q('input[aria-label="Доступ с телефона"]'));
    await flush(40);
    assert.ok(app.backend.calls.some((c) => c.route === "mobile" && c.op === "disable"));
    assert.equal(q('svg[aria-label="QR-код для подключения телефона"]'), null, "QR must hide when disabled");
    await clickButton("Готово", q('[role="dialog"]'));
    await flush(400);
    assert.equal(q('[role="dialog"]'), null, "mobile dialog must close");
  } finally {
    await app.unmount();
  }
});
