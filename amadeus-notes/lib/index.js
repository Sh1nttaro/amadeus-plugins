// amadeus-notes, node half: the same-origin routes the Plugins page talks to
// and the agent tools that work with the same tasks and widgets.
import { defineTool } from '@deepseek-ai/dsh-tools';
import { spawn } from 'node:child_process';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createStore,
  STATUSES,
  TYPES,
  PRIORITIES,
  WIDGET_COLORS,
  cleanMediaName,
  dependencyWarning,
  isTextMedia,
  listMedia,
  mediaMime,
  normalizeLabels,
  uniqueMediaName,
} from './store.js';
import { WIDGET_TYPES, widgetExamplesPayload, widgetGuide } from './widget-examples.js';
import { applyWidgetAction, buildWidgetAction } from './widget-action.js';
import { applyChecklistAction, buildChecklistAction } from './task-action.js';
import { createMobileBridge, createMobileControlRoute } from './mobile.js';

const name = 'amadeus-notes';
const inject = ['tools'];

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const COMPANION_DIR = path.join(__dirname, '..', 'companion');
const MERMAID_FILE = path.join(COMPANION_DIR, 'vendor', 'mermaid.min.js');
const WIDGETBOX_FILE = path.join(COMPANION_DIR, 'renderer', 'widgetbox.js');
// Same block parser/re-writer the page and the desktop windows use, so an agent
// "click" (widgets_action) produces exactly the text a mouse click would.
const WidgetBox = createRequire(import.meta.url)(WIDGETBOX_FILE);

const store = createStore();

// ------------------------------------------------------------------ desktop windows
// Each pinned widget/task is a small frameless Electron window drawn by companion/.
// The sidecar is optional: without the shared runtime the pin is still stored,
// and the page reports that desktop windows are unavailable.
let desktopProcess = null;
let desktopStarting = null;
let desktopFailedAt = 0;

process.once('exit', () => { try { desktopProcess?.kill(); } catch {} });

function electronBinary() {
  // Same standalone Electron as live2D/live3D (setup/install-runtime.ps1 puts it in the runtime folder).
  const runtime = process.env.AMADEUS_RUNTIME || 'W:\\amadeus-runtime';
  const cand = process.env.AMADEUS_COMPANION_ELECTRON || path.join(runtime, 'electron', 'electron.exe');
  if (!existsSync(cand)) throw new Error('Не найден Electron (' + cand + '). Установите runtime: amadeus-live3d\\setup\\install-runtime.ps1');
  return cand;
}

function ensureDesktop() {
  if (desktopProcess && desktopProcess.exitCode === null) return Promise.resolve();
  if (desktopStarting) return desktopStarting;
  desktopStarting = new Promise((resolve, reject) => {
    let child;
    try {
      const env = { ...process.env, AMADEUS_PARENT_PID: String(process.pid), AMADEUS_NOTES_DIR: store.dir };
      delete env.ELECTRON_RUN_AS_NODE;
      child = spawn(electronBinary(), [COMPANION_DIR], { stdio: ['ignore', 'pipe', 'pipe'], env, windowsHide: true });
    } catch (e) { desktopFailedAt = Date.now(); reject(e); return; }
    desktopProcess = child;
    child.stderr.on('data', (chunk) => process.stderr.write('[notes-desktop] ' + chunk));
    const fail = (e) => { clearTimeout(timer); desktopFailedAt = Date.now(); try { child.kill(); } catch {} reject(e); };
    const timer = setTimeout(() => fail(new Error('Окна рабочего стола не запустились (таймаут).')), 30000);
    let buf = '';
    const onData = (chunk) => {
      buf = (buf + chunk.toString()).slice(-2048);
      if (/"type"\s*:\s*"ready"/.test(buf)) {
        clearTimeout(timer);
        child.stdout.off('data', onData);
        child.stdout.resume();
        resolve();
      }
    };
    child.stdout.on('data', onData);
    child.on('error', fail);
    child.on('exit', () => { if (desktopProcess === child) desktopProcess = null; });
  }).catch((e) => { desktopFailedAt = Date.now(); throw e; }).finally(() => { desktopStarting = null; });
  return desktopStarting;
}

const looseOutput = {
  schema: { type: 'object', additionalProperties: true },
  render: (_args, value) => [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }],
};

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve) => {
    let buf = '';
    req.setEncoding('utf8');
    req.on('data', (c) => { buf += c; if (buf.length > 4 * 1024 * 1024) req.destroy(); });
    req.on('end', () => { try { const v = buf ? JSON.parse(buf) : {}; resolve(v && typeof v === 'object' ? v : {}); } catch { resolve({}); } });
    req.on('close', () => resolve({}));
  });
}

/** Picks the fields the caller is allowed to write; everything else is ignored. */
function pick(source, fields) {
  const out = {};
  if (!source || typeof source !== 'object') return out;
  for (const field of fields) if (field in source) out[field] = source[field];
  return out;
}

const TASK_INPUT_FIELDS = ['title', 'description', 'type', 'status', 'priority', 'labels', 'due', 'assignee', 'order', 'checklist', 'parent', 'dependsOn'];
const TASK_PATCH_FIELDS = [...TASK_INPUT_FIELDS, 'comment', 'archived'];
const WIDGET_INPUT_FIELDS = ['title', 'body', 'tags', 'pinned', 'color', 'theme', 'font', 'scale'];

// ------------------------------------------------------------------ local media library
// Widgets say "local:<name>" and the file lives in <store>/media. This route lists,
// accepts (raw upload with x-media-name) and serves it with Range support for
// <video>/<audio>. The name is always cleaned by cleanMediaName(), so nothing outside
// the media folder can ever be addressed.
const MEDIA_ROUTE = '/amadeus-notes/media';
const MEDIA_MAX_BYTES = 2 * 1024 * 1024 * 1024;
// Text documents (Markdown notes, Mermaid, logs…) a "document" widget shows and edits.
const TEXT_MEDIA_MAX_BYTES = 2 * 1024 * 1024;

function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header || '').trim());
  if (!m || (m[1] === '' && m[2] === '')) return null;
  let start;
  let end;
  if (m[1] === '') {
    start = Math.max(0, size - Number(m[2]));
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === '' ? size - 1 : Number(m[2]);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= size) return null;
  return { start, end: Math.min(end, size - 1) };
}

function serveMediaFile(req, res, name) {
  if (!name || cleanMediaName(name) !== name) { sendJson(res, 400, { ok: false, error: 'Недопустимое имя файла' }); return; }
  const file = path.join(store.mediaDir, name);
  let stat;
  try { stat = statSync(file); } catch { stat = null; }
  if (!stat || !stat.isFile()) { sendJson(res, 404, { ok: false, error: 'Файл не найден: ' + name }); return; }
  const size = stat.size;
  const mime = mediaMime(name);
  const headers = {
    'content-type': mime,
    'accept-ranges': 'bytes',
    'cache-control': 'private, max-age=3600',
    'last-modified': stat.mtime.toUTCString(),
    'x-content-type-options': 'nosniff',
  };
  // An uploaded SVG must not run scripts when opened directly in a tab.
  if (mime === 'image/svg+xml') headers['content-security-policy'] = "default-src 'none'; style-src 'unsafe-inline'";
  const range = req.headers.range ? parseRange(req.headers.range, size) : null;
  if (req.headers.range && !range) {
    res.writeHead(416, { 'content-range': 'bytes */' + size, 'accept-ranges': 'bytes' });
    res.end();
    return;
  }
  if (range) {
    res.writeHead(206, { ...headers, 'content-range': `bytes ${range.start}-${range.end}/${size}`, 'content-length': String(range.end - range.start + 1) });
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(file, range).on('error', () => res.destroy()).pipe(res);
    return;
  }
  res.writeHead(200, { ...headers, 'content-length': String(size) });
  if (req.method === 'HEAD') { res.end(); return; }
  createReadStream(file).on('error', () => res.destroy()).pipe(res);
}

function receiveMediaUpload(req, res) {
  let rawName = '';
  try { rawName = decodeURIComponent(String(req.headers['x-media-name'] || '')); } catch { rawName = ''; }
  const wanted = cleanMediaName(rawName);
  if (!wanted) {
    req.resume();
    sendJson(res, 400, { ok: false, error: 'Нужно имя файла в заголовке x-media-name' });
    return;
  }
  const dir = store.mediaDir;
  try { mkdirSync(dir, { recursive: true }); } catch (e) {
    req.resume();
    sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
    return;
  }
  const name = uniqueMediaName(dir, wanted);
  const tmp = path.join(dir, `.upload-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.tmp`);
  const out = createWriteStream(tmp);
  let size = 0;
  let settled = false;
  const cleanup = () => { try { unlinkSync(tmp); } catch { /* ignore */ } };
  const fail = (status, message) => {
    if (settled) return;
    settled = true;
    cleanup();
    if (!res.headersSent) sendJson(res, status, { ok: false, error: message });
  };
  req.on('data', (chunk) => {
    if (settled) return;
    size += chunk.length;
    if (size > MEDIA_MAX_BYTES) {
      out.destroy();
      fail(413, 'Файл больше 2 ГБ');
      req.resume();
      return;
    }
    if (!out.write(chunk)) { req.pause(); out.once('drain', () => { if (!settled) req.resume(); }); }
  });
  req.on('end', () => { if (!settled) out.end(); });
  req.on('error', () => fail(400, 'Загрузка прервана'));
  req.on('aborted', () => fail(400, 'Загрузка прервана'));
  out.on('error', () => fail(500, 'Не удалось сохранить файл'));
  out.on('finish', () => {
    if (settled) { cleanup(); return; }
    settled = true;
    try {
      let finalName = name;
      if (existsSync(path.join(dir, finalName))) finalName = uniqueMediaName(dir, wanted);
      renameSync(tmp, path.join(dir, finalName));
      sendJson(res, 200, { ok: true, name: finalName, url: 'local:' + finalName, size });
    } catch (e) {
      cleanup();
      sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
    }
  });
}

/**
 * POST /amadeus-notes/media/<name> with JSON { op: "widget-action", block, action }:
 * clicks a ```widget block inside a text document (Markdown note) and writes the
 * rewritten file back atomically. The prefix route is raw (uploads are binary), so
 * the JSON content-type check is repeated here.
 */
function receiveMediaAction(req, res, name) {
  if (!name || cleanMediaName(name) !== name) {
    req.resume();
    sendJson(res, 400, { ok: false, error: 'Недопустимое имя файла' });
    return;
  }
  if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) {
    req.resume();
    sendJson(res, 403, { ok: false, error: 'forbidden' });
    return;
  }
  const file = path.join(store.mediaDir, name);
  readJson(req).then((body) => {
    try {
      if (body.op !== 'widget-action') {
        sendJson(res, 200, { ok: false, error: 'Неизвестная операция: ' + String(body.op) });
        return;
      }
      if (!isTextMedia(name)) {
        sendJson(res, 200, { ok: false, error: 'Этот файл нельзя менять как документ: ' + name });
        return;
      }
      let stat;
      try { stat = statSync(file); } catch { stat = null; }
      if (!stat || !stat.isFile()) { sendJson(res, 404, { ok: false, error: 'Файл не найден: ' + name }); return; }
      if (stat.size > TEXT_MEDIA_MAX_BYTES) { sendJson(res, 200, { ok: false, error: 'Файл больше 2 МБ' }); return; }
      const text = readFileSync(file, 'utf8');
      const result = applyWidgetAction(WidgetBox, text, body.block, body.action);
      if (!result.ok) {
        sendJson(res, 200, { ok: false, error: result.error, blocks: result.blocks || [] });
        return;
      }
      if (Buffer.byteLength(result.body, 'utf8') > TEXT_MEDIA_MAX_BYTES) {
        sendJson(res, 200, { ok: false, error: 'Файл больше 2 МБ' });
        return;
      }
      const tmp = path.join(store.mediaDir, `.action-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.tmp`);
      try {
        writeFileSync(tmp, result.body, 'utf8');
        renameSync(tmp, file);
      } catch (e) {
        try { unlinkSync(tmp); } catch { /* ignore */ }
        sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
        return;
      }
      sendJson(res, 200, { ok: true, name, body: result.body, block: result.block });
    } catch (e) {
      sendJson(res, 200, { ok: false, error: String((e && e.message) || e) });
    }
  });
}

function handleMediaRequest(req, res) {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url || '/', 'http://localhost').pathname); }
  catch { sendJson(res, 400, { ok: false, error: 'Некорректный путь' }); return; }
  if (pathname === MEDIA_ROUTE) {
    if (req.method === 'GET') { sendJson(res, 200, { ok: true, files: listMedia(store.mediaDir) }); return; }
    if (req.method === 'POST') { receiveMediaUpload(req, res); return; }
    res.writeHead(405, { allow: 'GET, POST' });
    res.end();
    return;
  }
  if (!pathname.startsWith(MEDIA_ROUTE + '/')) { sendJson(res, 404, { ok: false, error: 'Не найдено' }); return; }
  const name = pathname.slice(MEDIA_ROUTE.length + 1);
  if (req.method === 'POST') { receiveMediaAction(req, res, name); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { allow: 'GET, POST' }); res.end(); return; }
  serveMediaFile(req, res, name);
}

function todayIso() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function filterTasks(tasks, { status, type, priority, label, query, assignee, overdue, archived } = {}) {
  const needle = String(query || '').trim().toLowerCase();
  const tag = String(label || '').trim().toLowerCase();
  const who = String(assignee || '').trim().toLowerCase();
  const wantArchived = archived === true || archived === 'true';
  const onlyOverdue = overdue === true || overdue === 'true';
  const today = todayIso();
  return tasks.filter((task) => {
    if ((task.archived === true) !== wantArchived) return false;
    if (status && task.status !== status) return false;
    if (type && task.type !== type) return false;
    if (priority && task.priority !== priority) return false;
    if (tag && !(task.labels || []).some((l) => l.toLowerCase() === tag)) return false;
    if (who && String(task.assignee || '').toLowerCase().indexOf(who) < 0) return false;
    if (onlyOverdue && !(task.due && task.status !== 'done' && task.due < today)) return false;
    if (needle) {
      const checklist = (task.checklist || []).map((i) => i.text || '').join(' ');
      const haystack = `${task.key} ${task.title} ${task.description} ${(task.labels || []).join(' ')} ${task.assignee} ${checklist}`.toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    return true;
  });
}

function filterWidgets(widgets, { query, tag } = {}) {
  const needle = String(query || '').trim().toLowerCase();
  const wanted = String(tag || '').trim().toLowerCase();
  return widgets.filter((widget) => {
    if (wanted && !(widget.tags || []).some((t) => t.toLowerCase() === wanted)) return false;
    if (!needle) return true;
    return `${widget.title} ${widget.body} ${(widget.tags || []).join(' ')}`.toLowerCase().includes(needle);
  });
}

function widgetSummary(widget) {
  const { body, ...rest } = widget;
  const text = String(body || '').replace(/[#>*`_~\-|]/g, ' ').replace(/\s+/g, ' ').trim();
  return { ...rest, preview: text.slice(0, 160), length: String(body || '').length };
}

function toolError(error) {
  return { ok: false, error: String((error && error.message) || error) };
}

const TOOL_ALIASES = {
  widgets_list_tasks: ['notes_list_tasks'],
  widgets_get_task: ['notes_get_task'],
  widgets_create_task: ['notes_create_task'],
  widgets_update_task: ['notes_update_task'],
  widgets_delete_task: ['notes_delete_task'],
  widgets_list: ['notes_list_notes'],
  widgets_read: ['notes_read_note'],
  widgets_guide: ['notes_widget_guide'],
  widgets_create: ['notes_create_note'],
  widgets_update: ['notes_update_note'],
  widgets_delete: ['notes_delete_note'],
};

function registerTool(ctx, spec) {
  ctx.tools.register(defineTool(spec));
  // Old `notes_*` names still work so existing prompts keep working.
  for (const alias of TOOL_ALIASES[spec.name] || []) {
    ctx.tools.register(defineTool({
      ...spec,
      name: alias,
      description: 'Устаревшее имя инструмента «' + spec.name + '». ' + spec.description,
    }));
  }
}

function registerTools(ctx) {
  registerTool(ctx, {
    name: 'widgets_list_tasks',
    description: 'Список задач (как в Jira) из плагина amadeus-notes. Фильтры необязательны: status (todo, in_progress, review, done), type (task, story, bug), priority (lowest, low, medium, high, highest), label, assignee, overdue, archived, query. По умолчанию архивные задачи не показываются (archived: true — только архив).',
    parameters: {
      status: { type: 'string', description: 'Статус: todo, in_progress, review, done.' },
      type: { type: 'string', description: 'Тип: task, story, bug.' },
      priority: { type: 'string', description: 'Приоритет: lowest, low, medium, high, highest.' },
      label: { type: 'string', description: 'Метка (точное совпадение).' },
      assignee: { type: 'string', description: 'Исполнитель (поиск по имени).' },
      overdue: { type: 'boolean', description: 'true — только просроченные задачи.' },
      archived: { type: 'boolean', description: 'true — показать архив вместо активных задач.' },
      query: { type: 'string', description: 'Поиск по ключу, названию, описанию, меткам, чек-листу.' },
    },
    output: looseOutput,
    async execute(args) {
      return { ok: true, tasks: filterTasks(store.listTasks(), args || {}) };
    },
  });

  registerTool(ctx, {
    name: 'widgets_get_task',
    description: 'Одна задача по ключу (например NT-3) или id, целиком — с описанием, комментариями и историей.',
    parameters: { id: { type: 'string', required: true, description: 'Ключ (NT-3) или id задачи.' } },
    output: looseOutput,
    async execute(args) {
      const task = store.getTask(args.id);
      return task ? { ok: true, task } : { ok: false, error: `Задача не найдена: ${args.id}` };
    },
  });

  registerTool(ctx, {
    name: 'widgets_create_task',
    description: 'Создать задачу. Обязательно title; остальное (description в Markdown, type, status, priority, labels, due YYYY-MM-DD, assignee, checklist, parent, dependsOn) — по желанию. checklist — пункты через перенос строки, отмеченные начинай с "[x] ". parent и dependsOn — ключи (NT-2) или id существующих задач.',
    parameters: {
      title: { type: 'string', required: true, description: 'Название задачи.' },
      description: { type: 'string', description: 'Описание в Markdown.' },
      type: { type: 'string', description: 'task, story или bug.' },
      status: { type: 'string', description: 'todo, in_progress, review или done.' },
      priority: { type: 'string', description: 'lowest, low, medium, high, highest.' },
      labels: { type: 'string', description: 'Метки через запятую.' },
      due: { type: 'string', description: 'Срок, YYYY-MM-DD.' },
      assignee: { type: 'string', description: 'Исполнитель.' },
      checklist: { type: 'string', description: 'Чек-лист подзадач: по пункту на строку, готовые — с "[x] " в начале.' },
      parent: { type: 'string', description: 'Родительская задача: ключ или id.' },
      dependsOn: { type: 'string', description: 'От каких задач зависит: ключи через запятую.' },
    },
    output: looseOutput,
    async execute(args) {
      try {
        const task = store.createTask(pick(args, TASK_INPUT_FIELDS));
        const warning = dependencyWarning(task, store.listTasks());
        return warning ? { ok: true, task, warning } : { ok: true, task };
      } catch (error) { return toolError(error); }
    },
  });

  registerTool(ctx, {
    name: 'widgets_update_task',
    description: 'Изменить задачу по ключу или id. Передавай только меняющиеся поля; comment добавит комментарий в ленту. checklist заменяет чек-лист целиком (для одного пункта используй widgets_checklist_action). parent/dependsOn чистятся пустой строкой. archived: true — в архив, false — вернуть.',
    parameters: {
      id: { type: 'string', required: true, description: 'Ключ (NT-3) или id задачи.' },
      title: { type: 'string', description: 'Новое название.' },
      description: { type: 'string', description: 'Новое описание в Markdown.' },
      type: { type: 'string', description: 'task, story или bug.' },
      status: { type: 'string', description: 'todo, in_progress, review или done.' },
      priority: { type: 'string', description: 'lowest, low, medium, high, highest.' },
      labels: { type: 'string', description: 'Метки через запятую (заменяют старые).' },
      due: { type: 'string', description: 'Срок, YYYY-MM-DD; пустая строка убирает срок.' },
      assignee: { type: 'string', description: 'Исполнитель.' },
      checklist: { type: 'string', description: 'Новый чек-лист целиком: по пункту на строку, готовые с "[x] "; пустая строка очищает.' },
      parent: { type: 'string', description: 'Родительская задача: ключ или id; пустая строка убирает.' },
      dependsOn: { type: 'string', description: 'Зависит от задач: ключи через запятую (заменяет список); пустая строка очищает.' },
      archived: { type: 'boolean', description: 'true — отправить в архив, false — вернуть из архива.' },
      comment: { type: 'string', description: 'Добавить комментарий.' },
    },
    output: looseOutput,
    async execute(args) {
      try {
        const task = store.updateTask(args.id, pick(args, TASK_PATCH_FIELDS));
        const warning = dependencyWarning(task, store.listTasks());
        return warning ? { ok: true, task, warning } : { ok: true, task };
      } catch (error) { return toolError(error); }
    },
  });

  registerTool(ctx, {
    name: 'widgets_checklist_action',
    description: 'Отметить или изменить пункт чек-листа задачи, не переписывая весь чек-лист: action "toggle" — переключить пункт index, "set" — поставить done (true/false), "add" — добавить пункт text (можно done: true), "remove" — удалить пункт index, "clear" — очистить чек-лист. Нумерация index — с 0.',
    parameters: {
      id: { type: 'string', required: true, description: 'Ключ (NT-3) или id задачи.' },
      action: { type: 'string', required: true, description: 'toggle, set, add, remove или clear.' },
      index: { type: 'integer', description: 'Номер пункта чек-листа, с 0.' },
      text: { type: 'string', description: 'Для add: текст нового пункта.' },
      done: { type: 'boolean', description: 'Для set/add: готов ли пункт.' },
    },
    output: looseOutput,
    async execute(args) {
      try {
        const id = String((args && args.id) || '');
        const task = store.getTask(id);
        if (!task) return { ok: false, error: `Задача не найдена: ${id}` };
        const built = buildChecklistAction(args || {});
        if (built.error) return { ok: false, error: built.error };
        const result = applyChecklistAction(task, built.action);
        if (!result.ok) return result;
        const updated = store.updateTask(task.id, { checklist: result.checklist });
        const warning = dependencyWarning(updated, store.listTasks());
        return warning ? { ok: true, task: updated, warning } : { ok: true, task: updated };
      } catch (error) { return toolError(error); }
    },
  });

  registerTool(ctx, {
    name: 'widgets_duplicate_task',
    description: 'Создать копию задачи: новый ключ, статус «К выполнению», без комментариев, связей и архива; чек-лист копируется неотмеченным.',
    parameters: { id: { type: 'string', required: true, description: 'Ключ (NT-3) или id задачи.' } },
    output: looseOutput,
    async execute(args) {
      try { return { ok: true, task: store.duplicateTask(args.id) }; }
      catch (error) { return toolError(error); }
    },
  });

  registerTool(ctx, {
    name: 'widgets_delete_task',
    description: 'Удалить задачу по ключу или id. Ссылки на неё в других задачах (родитель, зависимости) очищаются.',
    parameters: { id: { type: 'string', required: true, description: 'Ключ (NT-3) или id задачи.' } },
    output: looseOutput,
    async execute(args) {
      try { return { ok: true, task: store.deleteTask(args.id) }; }
      catch (error) { return toolError(error); }
    },
  });

  registerTool(ctx, {
    name: 'widgets_list',
    description: 'Список виджетов amadeus-notes (виджет — карточка, которая что-то отображает: прогресс, графики, часы, таблицы, текст). Без полного текста, с коротким превью. Фильтры: query, tag.',
    parameters: {
      query: { type: 'string', description: 'Поиск по заголовку, тексту и тегам.' },
      tag: { type: 'string', description: 'Тег (точное совпадение).' },
    },
    output: looseOutput,
    async execute(args) {
      return { ok: true, widgets: filterWidgets(store.listWidgets(), args || {}).map(widgetSummary) };
    },
  });

  registerTool(ctx, {
    name: 'widgets_read',
    description: 'Прочитать виджет целиком (Markdown + блоки ```widget) по его id из widgets_list.',
    parameters: { id: { type: 'string', required: true, description: 'id виджета.' } },
    output: looseOutput,
    async execute(args) {
      const widget = store.getWidget(args.id);
      return widget ? { ok: true, widget } : { ok: false, error: `Виджет не найден: ${args.id}` };
    },
  });

  registerTool(ctx, {
    name: 'widgets_guide',
    description: 'Справка по виджетам amadeus-notes: как устроен блок ```widget с JSON, все типы (' + WIDGET_TYPES.join(', ') + '), их поля и готовые примеры для вставки в body виджета. Вызывай перед тем, как добавить или изменить блок-виджет.',
    parameters: {
      type: { type: 'string', description: 'Показать только один тип: ' + WIDGET_TYPES.join(', ') + '.' },
    },
    output: looseOutput,
    async execute(args) {
      const type = String((args && args.type) || '').trim().toLowerCase();
      return {
        ok: true,
        types: type && WIDGET_TYPES.includes(type) ? [type] : WIDGET_TYPES,
        guide: widgetGuide(type),
        examples: widgetExamplesPayload().filter((example) => !type || example.type === type),
      };
    },
  });

  registerTool(ctx, {
    name: 'widgets_create',
    description: 'Создать виджет (карточку). body — Markdown (заголовки, списки, цитаты, код, таблицы, **жирный**, Mermaid) и блоки ```widget { json } ```, которые рисуются как интерактивные визуализации (см. widgets_guide). tags через запятую; pinned — закрепить.',
    parameters: {
      title: { type: 'string', description: 'Заголовок виджета.' },
      body: { type: 'string', description: 'Содержимое в Markdown; блоки ```widget с JSON рисуются как виджеты.' },
      tags: { type: 'string', description: 'Теги через запятую.' },
      pinned: { type: 'boolean', description: 'Закрепить виджет.' },
      color: { type: 'string', description: 'Цвет: violet, blue, cyan, green, amber, rose.' },
      theme: { type: 'string', description: 'Тема оформления карточек: minimal, glass, terminal, neon, или пусто.' },
      font: { type: 'string', description: 'Шрифт виджета: sans, mono, serif, или пусто (по теме).' },
      scale: { type: 'number', description: 'Размер текста виджета: 0.85…1.5 (1 — обычный).' },
    },
    output: looseOutput,
    async execute(args) {
      try {
        return { ok: true, widget: store.createWidget(pick(args, WIDGET_INPUT_FIELDS)) };
      } catch (error) { return toolError(error); }
    },
  });

  registerTool(ctx, {
    name: 'widgets_update',
    description: 'Изменить виджет по id: передавай только меняющиеся поля (title, body, tags, pinned, color, theme, font, scale). В body можно вставлять и править блоки ```widget { json } ``` — формат, `style` и примеры см. в widgets_guide. Чтобы нажать пункт, изменить счётчик или поставить оценку, не переписывая весь body, используй widgets_action.',
    parameters: {
      id: { type: 'string', required: true, description: 'id виджета.' },
      title: { type: 'string', description: 'Новый заголовок.' },
      body: { type: 'string', description: 'Новое содержимое в Markdown (с блоками ```widget, если нужны визуализации).' },
      tags: { type: 'string', description: 'Теги через запятую (заменяют старые).' },
      pinned: { type: 'boolean', description: 'Закрепить (true) или открепить (false).' },
      color: { type: 'string', description: 'Цвет: violet, blue, cyan, green, amber, rose, или пусто.' },
      theme: { type: 'string', description: 'Тема оформления карточек: minimal, glass, terminal, neon, или пусто.' },
      font: { type: 'string', description: 'Шрифт виджета: sans, mono, serif, или пусто (по теме).' },
      scale: { type: 'number', description: 'Размер текста виджета: 0.85…1.5 (1 — обычный).' },
    },
    output: looseOutput,
    async execute(args) {
      try {
        return { ok: true, widget: store.updateWidget(args.id, pick(args, WIDGET_INPUT_FIELDS)) };
      } catch (error) { return toolError(error); }
    },
  });

  registerTool(ctx, {
    name: 'widgets_action',
    description: 'Нажать элемент интерактивного блока ```widget (как клик мышью) и сохранить результат: action "toggle" — переключить пункт с номером index (progress, checklist), "inc" — прибавить delta (counter), "set" — поставить value (rating). Переписывает только этот блок, остальной текст виджета не трогает. Нумерация block и index — с 0.',
    parameters: {
      id: { type: 'string', required: true, description: 'id виджета.' },
      action: { type: 'string', required: true, description: 'toggle (пункт), inc (счётчик) или set (значение/оценка).' },
      block: { type: 'integer', description: 'Номер блока ```widget сверху вниз, с 0 (по умолчанию 0).' },
      index: { type: 'integer', description: 'Для toggle: номер пункта, с 0.' },
      delta: { type: 'number', description: 'Для inc: прибавка (можно отрицательную).' },
      value: { type: 'number', description: 'Для set: новое значение (для rating — оценка).' },
    },
    output: looseOutput,
    async execute(args) {
      try {
        const id = String((args && args.id) || '');
        const widget = store.getWidget(id);
        if (!widget) return { ok: false, error: `Виджет не найден: ${id}` };
        const built = buildWidgetAction(args || {});
        if (built.error) return { ok: false, error: built.error };
        const result = applyWidgetAction(WidgetBox, widget.body || '', args.block, built.action);
        if (!result.ok) return result;
        return { ok: true, block: result.block, widget: store.updateWidget(widget.id, { body: result.body }) };
      } catch (error) { return toolError(error); }
    },
  });

  registerTool(ctx, {
    name: 'widgets_delete',
    description: 'Удалить виджет по id.',
    parameters: { id: { type: 'string', required: true, description: 'id виджета.' } },
    output: looseOutput,
    async execute(args) {
      try { return { ok: true, widget: store.deleteWidget(args.id) }; }
      catch (error) { return toolError(error); }
    },
  });
}

// The route table is shared: the DSH webServer serves it to the page, and the
// mobile bridge (lib/mobile.js) serves the same handlers to a phone on the LAN.
function buildRoutes() {
  const routes = [];
  const webServer = { register: (route) => { routes.push(route); } };

    webServer.register({
      kind: 'exact',
      path: '/amadeus-notes/state',
      handler: async (req, res) => {
        if (req.method !== 'GET') { res.writeHead(405, { allow: 'GET' }); res.end(); return; }
        const snapshot = store.snapshot();
        sendJson(res, 200, {
          ok: true,
          tasks: snapshot.tasks,
          widgets: snapshot.widgets,
          desktop: snapshot.desktop,
          desktopHidden: snapshot.desktopHidden,
          meta: { statuses: STATUSES, types: TYPES, priorities: PRIORITIES, colors: WIDGET_COLORS },
        });
      },
    });

    // Desktop windows: add/remove a widget or task window, update window options,
    // and the drawer's master switch (visibility: hidden true/false).
    webServer.register({
      kind: 'exact',
      path: '/amadeus-notes/desktop',
      handler: async (req, res) => {
        if (req.method === 'GET') {
          sendJson(res, 200, { ok: true, widgets: store.listPins(), desktopHidden: store.getDesktopHidden() });
          return;
        }
        if (req.method !== 'POST') { res.writeHead(405, { allow: 'GET, POST' }); res.end(); return; }
        const body = await readJson(req);
        const reply = (payload) => sendJson(res, 200, {
          ok: true,
          ...payload,
          widgets: store.listPins(),
          desktopHidden: store.getDesktopHidden(),
        });
        try {
          if (body.op === 'add') {
            const widget = store.addPin(pick(body, ['kind', 'refId', 'x', 'y', 'w', 'h', 'autoH', 'top']));
            let desktopError = '';
            if (!store.getDesktopHidden()) {
              try { await ensureDesktop(); }
              catch (e) { desktopError = String((e && e.message) || e); }
            }
            reply({ widget, desktopError });
          } else if (body.op === 'remove') {
            store.removePin(body.id);
            reply({});
          } else if (body.op === 'update') {
            const widget = store.updatePin(body.id, pick(body.patch, ['x', 'y', 'w', 'h', 'autoH', 'top', 'hidden']));
            let desktopError = '';
            const wantsVisible = widget.hidden !== true && !store.getDesktopHidden();
            if (wantsVisible) {
              try { await ensureDesktop(); }
              catch (e) { desktopError = String((e && e.message) || e); }
            }
            reply({ widget, desktopError });
          } else if (body.op === 'visibility') {
            const hidden = store.setDesktopHidden(body.hidden === true);
            let desktopError = '';
            if (!hidden && store.listPins().length) {
              try { await ensureDesktop(); }
              catch (e) { desktopError = String((e && e.message) || e); }
            }
            reply({ hidden, desktopError });
          } else {
            sendJson(res, 200, { ok: false, error: 'Неизвестная операция: ' + String(body.op) });
          }
        } catch (e) { sendJson(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      },
    });

    // Mermaid (MIT, vendored in companion/vendor) for the live Markdown field in the page.
    webServer.register({
      kind: 'exact',
      path: '/amadeus-notes/assets/mermaid.min.js',
      handler: async (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { allow: 'GET, HEAD' }); res.end(); return; }
        let body;
        try { body = readFileSync(MERMAID_FILE); }
        catch { sendJson(res, 404, { ok: false, error: 'mermaid.min.js не найден' }); return; }
        res.writeHead(200, {
          'content-type': 'application/javascript; charset=utf-8',
          'content-length': String(body.length),
          'cache-control': 'public, max-age=86400',
        });
        res.end(req.method === 'HEAD' ? undefined : body);
      },
    });

    // Widget renderer (shared with companion/renderer/widgetbox.js) for the live
    // field; served same-origin like mermaid.
    webServer.register({
      kind: 'exact',
      path: '/amadeus-notes/assets/widgetbox.js',
      handler: async (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { allow: 'GET, HEAD' }); res.end(); return; }
        let body;
        try { body = readFileSync(WIDGETBOX_FILE); }
        catch { sendJson(res, 404, { ok: false, error: 'widgetbox.js не найден' }); return; }
        res.writeHead(200, {
          'content-type': 'application/javascript; charset=utf-8',
          'content-length': String(body.length),
          'cache-control': 'no-cache',
        });
        res.end(req.method === 'HEAD' ? undefined : body);
      },
    });

    // Local media library (prefix route: list, upload, serve with Range).
    webServer.register({ kind: 'prefix', path: MEDIA_ROUTE, raw: true, handler: handleMediaRequest });

    // Ready-made widget examples for the "Виджет" menu in the editor.
    webServer.register({
      kind: 'exact',
      path: '/amadeus-notes/widget-examples',
      handler: async (req, res) => {
        if (req.method !== 'GET') { res.writeHead(405, { allow: 'GET' }); res.end(); return; }
        sendJson(res, 200, { ok: true, examples: widgetExamplesPayload() });
      },
    });

    webServer.register({
      kind: 'exact',
      path: '/amadeus-notes/tasks',
      handler: async (req, res) => {
        if (req.method === 'GET') { sendJson(res, 200, { ok: true, tasks: store.listTasks() }); return; }
        if (req.method !== 'POST') { res.writeHead(405, { allow: 'GET, POST' }); res.end(); return; }
        const body = await readJson(req);
        const warningFor = (task) => {
          const warning = dependencyWarning(task, store.listTasks());
          return warning ? { warning } : {};
        };
        const warningsFor = (tasks) => {
          const all = store.listTasks();
          const warnings = [];
          for (const task of tasks || []) {
            const warning = dependencyWarning(task, all);
            if (warning) warnings.push(`${task.key || task.id}: ${warning}`);
          }
          return warnings.length ? { warnings } : {};
        };
        try {
          if (body.op === 'create') {
            const task = store.createTask(pick(body.input, TASK_INPUT_FIELDS));
            sendJson(res, 200, { ok: true, task, ...warningFor(task) });
          } else if (body.op === 'update') {
            const task = store.updateTask(body.id, pick(body.patch, TASK_PATCH_FIELDS));
            sendJson(res, 200, { ok: true, task, ...warningFor(task) });
          } else if (body.op === 'comment') {
            const task = store.updateTask(body.id, { comment: String(body.text || '') });
            sendJson(res, 200, { ok: true, task, ...warningFor(task) });
          } else if (body.op === 'delete') {
            sendJson(res, 200, { ok: true, task: store.deleteTask(body.id) });
          } else if (body.op === 'duplicate') {
            sendJson(res, 200, { ok: true, task: store.duplicateTask(body.id) });
          } else if (body.op === 'bulk') {
            const ids = Array.isArray(body.ids) ? body.ids : [];
            if (body.delete === true) {
              sendJson(res, 200, { ok: true, tasks: [], removed: store.bulkDeleteTasks(ids) });
            } else if (Array.isArray(body.addLabels) && body.addLabels.length) {
              const add = normalizeLabels(body.addLabels);
              const tasks = [];
              for (const ref of ids) {
                const current = store.getTask(ref);
                if (!current) continue;
                const labels = normalizeLabels([...(current.labels || []), ...add]);
                tasks.push(store.updateTask(current.id, { labels }));
              }
              sendJson(res, 200, { ok: true, tasks, ...warningsFor(tasks) });
            } else {
              const tasks = store.bulkUpdateTasks(ids, pick(body.patch, TASK_PATCH_FIELDS));
              sendJson(res, 200, { ok: true, tasks, ...warningsFor(tasks) });
            }
          } else if (body.op === 'reorder') {
            const tasks = store.reorderTasks(body.ids, body.status);
            const moved = body.moveId ? tasks.find((t) => t.id === body.moveId || t.key === body.moveId) : null;
            sendJson(res, 200, { ok: true, tasks, ...(moved ? warningFor(moved) : {}) });
          } else {
            sendJson(res, 200, { ok: false, error: 'Неизвестная операция: ' + String(body.op) });
          }
        } catch (e) { sendJson(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      },
    });

    const widgetsHandler = async (req, res) => {
      if (req.method === 'GET') { sendJson(res, 200, { ok: true, widgets: store.listWidgets() }); return; }
      if (req.method !== 'POST') { res.writeHead(405, { allow: 'GET, POST' }); res.end(); return; }
      const body = await readJson(req);
      try {
        if (body.op === 'create') {
          sendJson(res, 200, { ok: true, widget: store.createWidget(pick(body.input, WIDGET_INPUT_FIELDS)) });
        } else if (body.op === 'update') {
          sendJson(res, 200, { ok: true, widget: store.updateWidget(body.id, pick(body.patch, WIDGET_INPUT_FIELDS)) });
        } else if (body.op === 'delete') {
          sendJson(res, 200, { ok: true, widget: store.deleteWidget(body.id) });
        } else {
          sendJson(res, 200, { ok: false, error: 'Неизвестная операция: ' + String(body.op) });
        }
      } catch (e) { sendJson(res, 200, { ok: false, error: String((e && e.message) || e) }); }
    };
    // /widgets is the route; /notes is the old name kept as an alias for old pages.
    for (const route of ['/amadeus-notes/widgets', '/amadeus-notes/notes']) {
      webServer.register({ kind: 'exact', path: route, handler: widgetsHandler });
    }
  return routes;
}

function registerRoutes(ctx, routes) {
  ctx.inject(['webServer'], (hostCtx) => {
    const host = hostCtx.webServer;
    if (!host || typeof host.register !== 'function') return;

    // Another site open in the browser must not reach these routes: cross-site
    // requests are refused, and so is a POST that is not JSON.
    for (const route of routes) {
      const { handler, raw = false, ...rest } = route;
      host.register({
        ...rest,
        handler: async (req, res) => {
          const foreign = String(req.headers['sec-fetch-site'] || '') === 'cross-site';
          const plain = req.method === 'POST' && !raw && !/^application\/json\b/i.test(String(req.headers['content-type'] || ''));
          if (foreign || plain) { req.resume(); sendJson(res, 403, { ok: false, error: 'forbidden' }); return; }
          try { await handler(req, res); }
          catch (e) { if (!res.headersSent) sendJson(res, 200, { ok: false, error: String((e && e.message) || e) }); else res.destroy(); }
        },
      });
    }
  });
}

function apply(ctx) {
  registerTools(ctx);
  const routes = buildRoutes();
  const mobile = createMobileBridge({ store, routes });
  registerRoutes(ctx, routes.concat([createMobileControlRoute(mobile)]));
  mobile.restore();
  process.once('exit', () => { mobile.stop(); });
  // Bring back the pinned windows after a DSH restart.
  if (store.listPins().length) ensureDesktop().catch(() => {});
}

export { apply, inject, name };
