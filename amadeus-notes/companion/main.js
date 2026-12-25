// amadeus-notes desktop companion — one small frameless window per pinned widget or task.
// The DSH plugin spawns this app and shares state through the plugin's JSON files:
//   <AMADEUS_NOTES_DIR>/desktop.json  pinned windows (id, kind: widget|task, refId, x, y, w, h, top)
//   <AMADEUS_NOTES_DIR>/widgets.json  widgets (Markdown cards with ```widget blocks)
//   <AMADEUS_NOTES_DIR>/tasks.json    tasks
// Older builds kept widgets in notes.json with kind 'note'; both are still readable.
// The companion polls those files (no IPC port needed), drags/saves positions itself and
// quits when no widgets are left or the DSH process that started it is gone.
'use strict';

const { app, BrowserWindow, ipcMain, screen } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const DIR = process.env.AMADEUS_NOTES_DIR || '';
const DESKTOP_FILE = DIR ? path.join(DIR, 'desktop.json') : '';
const WIDGETS_FILE = DIR ? path.join(DIR, 'widgets.json') : '';
const LEGACY_NOTES_FILE = DIR ? path.join(DIR, 'notes.json') : '';
const TASKS_FILE = DIR ? path.join(DIR, 'tasks.json') : '';
// "local:<name>" in a widget points at <DIR>/media/<name>; the window is a file:// page,
// so it can play those files (and raw local paths) directly without the DSH server.
const MEDIA_DIR = DIR ? path.join(DIR, 'media') : '';
const MEDIA_BASE = MEDIA_DIR ? pathToFileURL(MEDIA_DIR + path.sep).href : '';
const RENDERER_DIR = path.join(__dirname, 'renderer');
const WIDGET_HTML = path.join(RENDERER_DIR, 'widget.html');
// Pure helpers from the shared widget renderer (parsing, applying a click to the JSON).
const WidgetBox = require(path.join(RENDERER_DIR, 'widgetbox.js'));
// Window size limits (same range the page clamps to in lib/store.js): width and the
// height the user drags to; an auto-height window can shrink to MIN_H to fit its content.
const MIN_W = 240;
const MAX_W = 900;
const MIN_H = 72;
const MANUAL_MIN_H = 120;
const MAX_H = 900;
const POLL_MS = 600;
// Text documents (Markdown notes, Mermaid, logs…) a "document" widget shows / edits.
const DOC_TEXT_MAX = 2 * 1024 * 1024;
const DOC_TEXT_EXT = /\.(md|markdown|mmd|mermaid|txt|text|log|json|jsonc|csv|tsv|ya?ml|xml|html?|ini|cfg|conf|toml|env|css|scss|less|js|mjs|cjs|jsx|tsx?|py|rb|go|rs|java|kt|c|h|cc|cpp|hpp|cs|php|sh|bash|zsh|ps1|bat|cmd|sql|graphql|gql|vue|svelte)$/i;
const DEBUG = !!process.env.AMADEUS_NOTES_DEBUG;
const dbg = (msg) => { if (DEBUG) process.stderr.write('[notes-desktop] ' + msg + '\n'); };

// Own profile dir so two sidecars (live3D + notes) never fight over the Chromium profile lock.
app.setPath('userData', path.join(os.tmpdir(), 'amadeus-notes-desktop'));

const windows = new Map();        // widget id -> BrowserWindow
const sent = new Map();           // widget id -> last JSON sent to the renderer
const ready = new Set();          // widget ids whose renderer fired ready-to-show
const resizingAt = new Map();     // widget id -> last drag-resize timestamp (sync must not fight it)
let widgets = [];                 // local view of desktop.json
let desktopHidden = false;        // master switch: hide every widget without unpinning
let lastDesktopRaw = '';
let wroteAt = 0;
let quitting = false;
let readySent = false;

// ---------------------------------------------------------------- files
function readJson(file, fallback) {
  try { const parsed = JSON.parse(fs.readFileSync(file, 'utf8')); return parsed && typeof parsed === 'object' ? parsed : fallback; } catch { return fallback; }
}

function readDesktop() {
  if (!DESKTOP_FILE) return { hidden: false, widgets: [] };
  const data = readJson(DESKTOP_FILE, null);
  const list = Array.isArray(data && data.widgets) ? data.widgets : [];
  return {
    hidden: !!(data && data.hidden === true),
    widgets: list
      .filter((w) => w && typeof w.id === 'string' && (w.kind === 'widget' || w.kind === 'note' || w.kind === 'task') && typeof w.refId === 'string' && w.refId)
      .map((w) => (w.kind === 'note' ? Object.assign({}, w, { kind: 'widget' }) : w)),
  };
}

/** Widgets file ({ widgets: [...] }); falls back to the legacy notes.json ({ notes: [...] }). */
function readWidgetsData() {
  const data = readJson(WIDGETS_FILE, null);
  if (data && Array.isArray(data.widgets)) return { version: Number(data.version) || 1, widgets: data.widgets };
  const legacy = readJson(LEGACY_NOTES_FILE, null);
  if (legacy && Array.isArray(legacy.notes)) return { version: Number(legacy.version) || 1, widgets: legacy.notes };
  return { version: 1, widgets: [] };
}

function readWidgets() {
  return readDesktop().widgets;
}

function writeDesktop(desktop) {
  if (!DESKTOP_FILE) return;
  try {
    fs.mkdirSync(DIR, { recursive: true });
    const tmp = DESKTOP_FILE + '.' + process.pid + '.' + Date.now() + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ version: 1, hidden: !!desktop.hidden, widgets: desktop.widgets }, null, 2), 'utf8');
    fs.renameSync(tmp, DESKTOP_FILE);
    wroteAt = Date.now();
    lastDesktopRaw = JSON.stringify(desktop.widgets);
  } catch (e) { process.stderr.write('[notes-desktop] write failed: ' + e.message + '\n'); }
}

function writeWidgets(list) {
  writeDesktop({ hidden: desktopHidden, widgets: list });
}

/** Atomic write of a freshly read widgets.json (only the touched widget is changed in place). */
function writeWidgetsData(data) {
  if (!WIDGETS_FILE) return false;
  try {
    fs.mkdirSync(DIR, { recursive: true });
    const tmp = WIDGETS_FILE + '.' + process.pid + '.' + Date.now() + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, WIDGETS_FILE);
    return true;
  } catch (e) {
    process.stderr.write('[notes-desktop] widgets write failed: ' + e.message + '\n');
    return false;
  }
}

/**
 * A click inside a widget card (checkbox, − / +, star): re-reads widgets.json, applies
 * the action to the N-th ```widget block of the widget body and writes the file back,
 * so the JSON text in the body always stays the single source of truth.
 */
function applyWidgetAction(pin, payload) {
  if (!pin || pin.kind !== 'widget' || !payload || typeof payload !== 'object') return false;
  const data = readWidgetsData();
  const widgets = data.widgets;
  const index = widgets.findIndex((w) => w && w.id === pin.refId);
  if (index < 0) return false;
  const widget = widgets[index];
  const result = WidgetBox.applyActionToBody(widget.body || '', payload.blockIndex, payload.action);
  if (!result.changed) return false;
  widgets[index] = Object.assign({}, widget, { body: result.body, updated: new Date().toISOString() });
  return writeWidgetsData(data);
}

// ---------------------------------------------------------------- documents
// A "document" widget reads a media file: the window is file:// with a CSP that
// blocks fetch(), so the text is read over IPC by main. Only "local:<name>" text
// files inside <DIR>/media are readable/writable — never arbitrary paths.
function documentFile(url) {
  if (!MEDIA_DIR) return '';
  const m = /^local:(.+)$/i.exec(String(url || '').trim());
  const name = m ? m[1].trim() : '';
  if (!name || name.length > 160) return '';
  if (/[\\/\x00-\x1f]/.test(name)) return '';
  if (name.charAt(0) === '.' || name.indexOf('..') >= 0) return '';
  if (!DOC_TEXT_EXT.test(name)) return '';
  return path.join(MEDIA_DIR, name);
}

function readDocumentText(url) {
  const file = documentFile(url);
  if (!file) return { ok: false, error: 'Документ только для чтения' };
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile()) return { ok: false, error: 'Файл не найден' };
    if (stat.size > DOC_TEXT_MAX) return { ok: false, error: 'Файл больше 2 МБ' };
    return { ok: true, text: fs.readFileSync(file, 'utf8') };
  } catch (e) {
    return { ok: false, error: 'Файл не найден: ' + path.basename(file) };
  }
}

/** Clicks a ```widget block inside a Markdown document and writes the file back atomically. */
function applyDocumentAction(payload) {
  const p = payload && typeof payload === 'object' ? payload : {};
  const file = documentFile(p.url);
  if (!file) return { ok: false, error: 'Документ только для чтения' };
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile()) return { ok: false, error: 'Файл не найден' };
    if (stat.size > DOC_TEXT_MAX) return { ok: false, error: 'Файл больше 2 МБ' };
    const text = fs.readFileSync(file, 'utf8');
    const blockIndex = p.blockIndex != null ? p.blockIndex : p.block;
    const result = WidgetBox.applyActionToBody(text, blockIndex, p.action);
    if (!result.changed) return { ok: false, error: 'Блок не изменился' };
    if (Buffer.byteLength(result.body, 'utf8') > DOC_TEXT_MAX) return { ok: false, error: 'Файл больше 2 МБ' };
    const tmp = file + '.' + process.pid + '.' + Date.now() + '.tmp';
    fs.writeFileSync(tmp, result.body, 'utf8');
    fs.renameSync(tmp, file);
    return { ok: true, body: result.body };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

/** Changes a single widget on disk without clobbering concurrent edits from the plugin. */
function patchOnDisk(id, patch, remove) {
  const desktop = readDesktop();
  const list = desktop.widgets;
  const index = list.findIndex((w) => w.id === id);
  if (index < 0) return;
  if (remove) list.splice(index, 1);
  else list[index] = Object.assign({}, list[index], patch);
  desktopHidden = desktop.hidden;
  writeDesktop({ hidden: desktop.hidden, widgets: list });
  widgets = list;
}

/** A widget is on screen unless the master switch or its own flag hides it. */
function shouldShow(widget) {
  return !desktopHidden && !!widget && widget.hidden !== true;
}

/** autoH (default): the window height follows its content; false = the saved `h` is a manual size. */
function pinAutoH(pin) {
  return !pin || pin.autoH !== false;
}

function clampNumber(value, min, max) {
  return Math.min(max, Math.max(min, Math.round(Number(value))));
}

/** Size limits inside the work area of the display the window sits on (keeps resize on screen). */
function pinLimits(bounds) {
  const area = bounds ? screen.getDisplayMatching(bounds).workArea : screen.getPrimaryDisplay().workArea;
  return {
    area,
    maxW: Math.min(MAX_W, Math.max(MIN_W, area.width)),
    maxH: Math.min(MAX_H, Math.max(MIN_H, area.height)),
  };
}

/** Width/height of a pin, clamped to the allowed range and to the work area. */
function pinSize(pin, bounds) {
  const limits = pinLimits(bounds);
  return {
    w: clampNumber(Number(pin && pin.w) || 340, MIN_W, limits.maxW),
    h: pinAutoH(pin)
      ? clampNumber(Number(pin && pin.h) || 200, MIN_H, limits.maxH)
      : clampNumber(Number(pin && pin.h) || 220, MANUAL_MIN_H, limits.maxH),
  };
}

// ---------------------------------------------------------------- items
function readItems() {
  const widgets = readWidgetsData().widgets;
  const tasks = Array.isArray(readJson(TASKS_FILE, {}).tasks) ? readJson(TASKS_FILE, {}).tasks : [];
  const byId = new Map();
  for (const widget of widgets) byId.set('widget:' + widget.id, widget);
  for (const task of tasks) byId.set('task:' + task.id, task);
  return byId;
}

// ---------------------------------------------------------------- windows
function defaultPosition(w) {
  const area = screen.getPrimaryDisplay().workArea;
  const positioned = widgets.filter((x) => Number.isFinite(x.x) && Number.isFinite(x.y) && x.id !== w.id).length;
  const step = positioned % 6;
  const row = Math.floor(positioned / 6) % 6;
  const width = Number(w.w) || 340;
  const x = Math.max(area.x + 8, area.x + area.width - width - 16 - step * 28);
  const y = Math.max(area.y + 8, area.y + 18 + row * 34 + step * 26);
  return { x: Math.round(x), y: Math.round(y) };
}

function applyTop(win, top) {
  if (!win || win.isDestroyed()) return;
  try {
    win.setAlwaysOnTop(top !== false, 'floating');
    if (top !== false && typeof win.setVisibleOnAllWorkspaces === 'function') win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  } catch {}
}

function createWindow(widget) {
  const area = screen.getPrimaryDisplay().workArea;
  const pos = Number.isFinite(widget.x) && Number.isFinite(widget.y)
    ? { x: Math.round(widget.x), y: Math.round(widget.y) }
    : defaultPosition(widget);
  const size = pinSize(widget, { x: pos.x, y: pos.y, width: 1, height: 1 });
  const width = size.w;
  const height = size.h;
  if (!Number.isFinite(widget.x) || !Number.isFinite(widget.y)) {
    patchOnDisk(widget.id, pos);
    widget = Object.assign({}, widget, pos);
  }

  const win = new BrowserWindow({
    x: pos.x,
    y: pos.y,
    width,
    height,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: widget.top !== false,
    show: false,
    title: 'Amadeus Widgets',
    webPreferences: {
      preload: path.join(__dirname, 'preload', 'index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });
  windows.set(widget.id, win);
  applyTop(win, widget.top);

  win.once('ready-to-show', () => {
    if (win.isDestroyed()) return;
    ready.add(widget.id);
    const cur = widgets.find((x) => x.id === widget.id) || widget;
    if (shouldShow(cur)) {
      win.showInactive();
      dbg('shown ' + widget.kind + ' ' + widget.id + ' bounds=' + JSON.stringify(win.getBounds()));
    } else {
      dbg('hidden ' + widget.kind + ' ' + widget.id + ' (desktop switch is off)');
    }
  });
  win.webContents.on('did-finish-load', () => dbg('loaded ' + widget.kind + ' ' + widget.id));
  win.on('closed', () => { windows.delete(widget.id); sent.delete(widget.id); ready.delete(widget.id); });

  let moveTimer = null;
  win.on('moved', () => {
    if (moveTimer) clearTimeout(moveTimer);
    moveTimer = setTimeout(() => {
      moveTimer = null;
      if (win.isDestroyed()) return;
      const b = win.getBounds();
      const cur = widgets.find((x) => x.id === widget.id);
      if (cur && cur.x === b.x && cur.y === b.y) return;
      dbg('moved ' + widget.id + ' ' + b.x + ',' + b.y);
      patchOnDisk(widget.id, { x: b.x, y: b.y });
    }, 200);
  });

  // Electron >= 33 passes a details object; older versions pass positional arguments.
  win.webContents.on('console-message', function () {
    var args = Array.prototype.slice.call(arguments);
    var d = args.length >= 2 && args[1] && typeof args[1] === 'object' ? args[1] : { level: args[1], message: args[2], lineNumber: args[3], sourceId: args[4] };
    var isError = d.level === 'error' || d.level === 'warning' || d.level >= 2;
    if (isError) process.stderr.write('[widget:' + widget.kind + '] ' + String(d.message) + ' (' + String(d.sourceId || '') + ':' + String(d.lineNumber || '') + ')\n');
  });
  win.webContents.on('did-fail-load', (_e, code, desc) => process.stderr.write('[widget:' + widget.kind + '] load failed: ' + code + ' ' + desc + '\n'));
  win.webContents.on('render-process-gone', (_e, details) => process.stderr.write('[widget:' + widget.kind + '] renderer gone: ' + JSON.stringify(details) + '\n'));
  win.webContents.on('unresponsive', () => process.stderr.write('[widget:' + widget.kind + '] unresponsive\n'));
  win.loadFile(WIDGET_HTML, { query: { kind: widget.kind } });
  return win;
}

// ---------------------------------------------------------------- ipc
function windowOf(sender) {
  for (const [id, win] of windows) if (!win.isDestroyed() && win.webContents === sender) return { id, win };
  return null;
}

function registerIpc() {
  ipcMain.on('desktop:height', (e, h) => {
    const found = windowOf(e.sender);
    if (!found) return;
    const win = found.win;
    if (win.isDestroyed()) return;
    const cur = widgets.find((x) => x.id === found.id);
    // The user picked a height (drag or the desktop drawer): content must not resize it.
    if (cur && !pinAutoH(cur)) return;
    const next = Math.max(MIN_H, Math.min(MAX_H, Math.ceil(Number(h) || 0)));
    const b = win.getBounds();
    dbg('height ' + found.id + ' ' + Math.ceil(Number(h) || 0) + ' -> ' + next + ' bounds=' + JSON.stringify(b));
    if (!next || Math.abs(b.height - next) < 1) return;
    const area = screen.getPrimaryDisplay().workArea;
    // Keep the bottom edge inside the work area when the content grows.
    const y = Math.min(b.y, Math.max(area.y, area.y + area.height - next));
    win.setBounds({ x: b.x, y, width: b.width, height: next });
    if (cur && cur.h !== next) patchOnDisk(found.id, { h: next });
  });

  // Drag-resize from the window's own grips: width only, or width+height (manual height).
  // `{ autoH: true }` (double-click on the corner / the drawer's «Авто») hands the height back to the content.
  ipcMain.on('desktop:resize', (e, size) => {
    const found = windowOf(e.sender);
    if (!found) return;
    const win = found.win;
    if (win.isDestroyed()) return;
    const p = size && typeof size === 'object' ? size : {};
    const b = win.getBounds();
    const limits = pinLimits(b);
    const cur = widgets.find((x) => x.id === found.id);
    const next = { w: b.width, h: b.height, autoH: pinAutoH(cur) };
    if (typeof p.w === 'number' && Number.isFinite(p.w)) next.w = clampNumber(p.w, MIN_W, limits.maxW);
    if (typeof p.h === 'number' && Number.isFinite(p.h)) {
      next.h = clampNumber(p.h, MANUAL_MIN_H, limits.maxH);
      next.autoH = false;
    }
    if (typeof p.autoH === 'boolean') next.autoH = p.autoH;
    if (next.w !== b.width || next.h !== b.height) {
      const x = Math.max(limits.area.x, Math.min(b.x, limits.area.x + limits.area.width - next.w));
      const y = Math.max(limits.area.y, Math.min(b.y, limits.area.y + limits.area.height - next.h));
      win.setBounds({ x, y, width: next.w, height: next.h });
    }
    resizingAt.set(found.id, Date.now());
    if (cur && (cur.w !== next.w || cur.h !== next.h || pinAutoH(cur) !== next.autoH)) {
      dbg('resize ' + found.id + ' ' + next.w + 'x' + next.h + ' autoH=' + next.autoH);
      patchOnDisk(found.id, { w: next.w, h: next.h, autoH: next.autoH });
    }
  });

  ipcMain.on('desktop:remove', (e) => {
    const found = windowOf(e.sender);
    if (!found) return;
    patchOnDisk(found.id, null, true);
    if (!found.win.isDestroyed()) found.win.destroy();
  });

  ipcMain.on('desktop:top', (e, value) => {
    const found = windowOf(e.sender);
    if (!found) return;
    const top = value !== false;
    applyTop(found.win, top);
    patchOnDisk(found.id, { top });
    const widget = widgets.find((x) => x.id === found.id);
    if (widget) sendState(found.id, widget, readItems(), true);
  });

  ipcMain.on('desktop:refresh', (e) => {
    const found = windowOf(e.sender);
    if (!found) return;
    const widget = widgets.find((x) => x.id === found.id);
    if (widget) sendState(found.id, widget, readItems(), true);
  });

  ipcMain.on('desktop:action', (e, payload) => {
    const found = windowOf(e.sender);
    if (!found) return;
    const widget = widgets.find((x) => x.id === found.id);
    if (!widget) return;
    if (!applyWidgetAction(widget, payload)) { dbg('action ignored ' + found.id); return; }
    dbg('action ' + found.id + ' ' + JSON.stringify(payload.action));
    sendState(found.id, widget, readItems(), true);
  });

  // "document" widget: read a text media file, and rewrite a ```widget block in it.
  ipcMain.handle('media:read', (_e, url) => readDocumentText(url));
  ipcMain.handle('media:action', (_e, payload) => applyDocumentAction(payload));
}

function sendState(id, widget, items, force) {
  const win = windows.get(id);
  if (!win || win.isDestroyed()) return;
  const item = items.get(widget.kind + ':' + widget.refId) || null;
  const payload = {
    widget: { id: widget.id, kind: widget.kind, refId: widget.refId, top: widget.top !== false, autoH: pinAutoH(widget) },
    item,
    kind: widget.kind,
    // Where this window resolves "local:<name>" and that local paths are allowed here.
    media: { base: MEDIA_BASE, files: true },
  };
  const key = JSON.stringify(payload);
  if (!force && sent.get(id) === key) return;
  sent.set(id, key);
  win.webContents.send('desktop:state', payload);
}

// ---------------------------------------------------------------- reconcile
/** Applies a size set elsewhere (the desktop drawer in DSH or on the phone) to a live window. */
function applySizeFromPin(win, widget) {
  if (!win || win.isDestroyed()) return;
  if (Date.now() - (resizingAt.get(widget.id) || 0) < 400) return; // the user is dragging the grip right now
  const b = win.getBounds();
  const want = pinSize(widget, b);
  // With autoH the height belongs to the content; only the width can come from the pin.
  const wantH = pinAutoH(widget) ? b.height : want.h;
  // 1px slack: Windows rounds window bounds to physical pixels on scaled displays.
  if (Math.abs(b.width - want.w) <= 1 && Math.abs(b.height - wantH) <= 1) return;
  const area = pinLimits(b).area;
  const x = Math.max(area.x, Math.min(b.x, area.x + area.width - want.w));
  const y = Math.max(area.y, Math.min(b.y, area.y + area.height - wantH));
  win.setBounds({ x, y, width: want.w, height: wantH });
  dbg('size from disk ' + widget.id + ' ' + want.w + 'x' + wantH);
}

function sync() {
  const desktop = readDesktop();
  desktopHidden = desktop.hidden;
  const fresh = desktop.widgets;
  const items = readItems();

  // Widgets removed from desktop.json (unpinned in DSH or the item was deleted).
  for (const [id, win] of [...windows]) {
    if (!fresh.some((w) => w.id === id)) {
      windows.delete(id);
      sent.delete(id);
      ready.delete(id);
      if (!win.isDestroyed()) win.destroy();
    }
  }

  // Pins whose widget/task no longer exists are dropped from the file too.
  const alive = fresh.filter((w) => items.has(w.kind + ':' + w.refId));
  if (alive.length !== fresh.length) writeDesktop({ hidden: desktop.hidden, widgets: alive });

  widgets = alive;

  for (const widget of widgets) {
    let win = windows.get(widget.id);
    if (!win || win.isDestroyed()) win = createWindow(widget);
    const current = windows.get(widget.id);
    if (current && !current.isDestroyed()) {
      const isTop = widget.top !== false;
      if (current.isAlwaysOnTop() !== isTop) applyTop(current, isTop);
      // The drawer's switches hide/show existing windows instead of recreating them.
      if (ready.has(widget.id)) {
        const show = shouldShow(widget);
        if (show && !current.isVisible()) {
          current.showInactive();
          dbg('shown ' + widget.kind + ' ' + widget.id + ' (switch on)');
        } else if (!show && current.isVisible()) {
          current.hide();
          dbg('hidden ' + widget.kind + ' ' + widget.id + ' (switch off)');
        }
      }
      applySizeFromPin(current, widget);
      sendState(widget.id, widget, items, false);
    }
  }
}

function poll() {
  if (quitting) return;
  try {
    const before = JSON.stringify(readWidgets());
    if (before !== lastDesktopRaw) lastDesktopRaw = before;
    sync();
    if (!widgets.length && windows.size === 0) {
      // Nothing pinned: the sidecar is not needed until the next pin.
      app.quit();
      return;
    }
    if (!readySent) {
      readySent = true;
      process.stdout.write(JSON.stringify({ type: 'ready' }) + '\n');
    }
  } catch (e) {
    process.stderr.write('[notes-desktop] sync failed: ' + e.message + '\n');
  }
  setTimeout(poll, POLL_MS);
}

function watchParent() {
  const parent = Number(process.env.AMADEUS_PARENT_PID);
  if (!Number.isInteger(parent) || parent <= 0) return;
  setInterval(() => { try { process.kill(parent, 0); } catch { app.quit(); } }, 5000).unref();
}

app.on('window-all-closed', () => { if (windows.size === 0) app.quit(); });
app.on('before-quit', () => { quitting = true; });

app.whenReady().then(() => {
  if (!DIR || !DESKTOP_FILE) {
    process.stderr.write('[notes-desktop] AMADEUS_NOTES_DIR is not set\n');
    app.quit();
    return;
  }
  registerIpc();
  watchParent();
  poll();
});
