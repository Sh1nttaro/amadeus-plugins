// Storage for the amadeus-notes plugin: Jira-like tasks and widgets (Markdown cards
// that display things — progress, charts, clocks, tables…). Everything here is plain
// Node + JSON files under ~/.dsh/storages/amadeus-notes, so both the host routes and
// the agent tools share one source of truth.
//
// Files:
//   tasks.json    tasks
//   widgets.json  widgets (a widget is a Markdown body with ```widget JSON blocks)
//   desktop.json  pinned desktop windows (kind: 'widget' | 'task', refId, x, y, w, h, top)
//   media/        local media library: files a widget references as "local:<name>"
//
// Older builds called widgets «notes» and kept them in notes.json with kind 'note' in
// desktop.json; those files are migrated on first read (see migrateLegacy).
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';

export const STATUSES = ['todo', 'in_progress', 'review', 'done'];
export const TYPES = ['task', 'story', 'bug'];
export const PRIORITIES = ['lowest', 'low', 'medium', 'high', 'highest'];
export const WIDGET_COLORS = ['violet', 'blue', 'cyan', 'green', 'amber', 'rose'];
/** Widget styling: theme preset, font family and text scale (theme/font/scale on the widget record). */
export const WIDGET_THEMES = ['minimal', 'glass', 'terminal', 'neon'];
export const WIDGET_FONTS = ['sans', 'mono', 'serif'];
export const WIDGET_SCALE_MIN = 0.85;
export const WIDGET_SCALE_MAX = 1.5;
export const TASK_KEY_PREFIX = 'NT';
/** Desktop windows: one small always-on-top window per pinned widget or task. */
export const WIDGET_KINDS = ['widget', 'task'];
export const WIDGET_SIZE = { widget: { w: 340, h: 220 }, task: { w: 320, h: 180 } };
/** Desktop window size limits (px) — the companion clamps drag-resize to the same range. */
export const WIDGET_SIZE_MIN = { w: 240, h: 120 };
export const WIDGET_SIZE_MAX = { w: 900, h: 900 };
/** Legacy files from the «notes» era (migrated automatically). */
const LEGACY_WIDGETS_FILE = 'notes.json';
const LEGACY_WIDGETS_BACKUP = 'notes.json.migrated';

const TITLE_MAX = 240;
const TEXT_MAX = 200000;
const LABEL_MAX = 40;
const LABELS_MAX = 20;
const TAGS_MAX = 20;
const CHECKLIST_MAX = 100;
const CHECKLIST_TEXT_MAX = 500;
const RELATIONS_MAX = 50;

// ------------------------------------------------------------------ media library
// Widget JSON never contains filesystem paths: it says "local:<name>" and the file
// sits inside <store>/media. cleanMediaName() is the only gate for both uploads and
// downloads, so "..", slashes and drive letters can never point outside that folder.
const MEDIA_NAME_MAX = 120;
const MEDIA_MIME = {
  '.mp4': 'video/mp4', '.m4v': 'video/x-m4v', '.webm': 'video/webm', '.ogv': 'video/ogg', '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.oga': 'audio/ogg',
  '.opus': 'audio/ogg', '.wav': 'audio/wav', '.flac': 'audio/flac', '.weba': 'audio/webm',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
  '.avif': 'image/avif', '.bmp': 'image/bmp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  // Documents, text and code shown by the "document" widget type. HTML is served as
  // plain text on purpose: an uploaded page must never run scripts on the plugin origin.
  '.md': 'text/markdown', '.markdown': 'text/markdown',
  '.mmd': 'text/plain', '.mermaid': 'text/plain',
  '.txt': 'text/plain', '.text': 'text/plain', '.log': 'text/plain',
  '.json': 'application/json', '.jsonc': 'application/json',
  '.csv': 'text/csv', '.tsv': 'text/tab-separated-values',
  '.yml': 'text/yaml', '.yaml': 'text/yaml', '.xml': 'text/xml',
  '.html': 'text/plain', '.htm': 'text/plain',
  '.ini': 'text/plain', '.cfg': 'text/plain', '.conf': 'text/plain', '.toml': 'text/plain', '.env': 'text/plain',
  '.css': 'text/plain', '.scss': 'text/plain', '.less': 'text/plain',
  '.js': 'text/plain', '.mjs': 'text/plain', '.cjs': 'text/plain', '.jsx': 'text/plain',
  '.ts': 'text/plain', '.tsx': 'text/plain', '.py': 'text/plain', '.rb': 'text/plain',
  '.go': 'text/plain', '.rs': 'text/plain', '.java': 'text/plain', '.kt': 'text/plain',
  '.c': 'text/plain', '.h': 'text/plain', '.cc': 'text/plain', '.cpp': 'text/plain', '.hpp': 'text/plain',
  '.cs': 'text/plain', '.php': 'text/plain', '.sh': 'text/plain', '.bash': 'text/plain', '.zsh': 'text/plain',
  '.ps1': 'text/plain', '.bat': 'text/plain', '.cmd': 'text/plain', '.sql': 'text/plain',
  '.graphql': 'text/plain', '.gql': 'text/plain', '.vue': 'text/plain', '.svelte': 'text/plain',
  '.pdf': 'application/pdf',
};
const TEXT_MEDIA_MIME = /^(text\/|application\/(json|xml|yaml|x-yaml|toml))/i;
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

export const mediaDirOf = (dir) => join(dir, 'media');

/** Safe file name for the media library: no folders, no control chars, keeps the extension. */
export function cleanMediaName(raw) {
  let name = String(raw ?? '').replace(/^.*[\\/]/, '').trim();
  name = name.replace(/[\x00-\x1f<>:"|?*]/g, '').replace(/[^\p{L}\p{N}._\- ]+/gu, '-').replace(/\s+/g, ' ').trim();
  // No leading dots and no ".." anywhere: the widget renderer rejects those in local:<name>.
  name = name.replace(/\.{2,}/g, '.').replace(/^\.+/, '').replace(/[. ]+$/, '');
  if (!name) return '';
  if (WINDOWS_RESERVED.test(name)) name = '_' + name;
  if (name.length > MEDIA_NAME_MAX) {
    const dot = name.lastIndexOf('.');
    const ext = dot > 0 && name.length - dot <= 10 ? name.slice(dot) : '';
    name = name.slice(0, MEDIA_NAME_MAX - ext.length).replace(/[. ]+$/, '') + ext;
  }
  return name;
}

export function mediaMime(name) {
  const lower = String(name || '').toLowerCase();
  const dot = lower.lastIndexOf('.');
  return (dot > 0 && MEDIA_MIME[lower.slice(dot)]) || 'application/octet-stream';
}

/** True for files a document widget reads as text (Markdown, Mermaid, logs, code, …). */
export function isTextMedia(name) {
  return TEXT_MEDIA_MIME.test(mediaMime(name));
}

/** name, name-2, name-3… so an upload never overwrites another file. */
export function uniqueMediaName(dir, rawName) {
  const clean = cleanMediaName(rawName);
  if (!clean) return '';
  const dot = clean.lastIndexOf('.');
  const ext = dot > 0 ? clean.slice(dot) : '';
  const base = ext ? clean.slice(0, dot) : clean;
  let candidate = clean;
  let n = 2;
  while (existsSync(join(dir, candidate))) {
    if (n > 999) { candidate = `${base}-${randomUUID().slice(0, 8)}${ext}`; break; }
    candidate = `${base}-${n}${ext}`;
    n += 1;
  }
  return candidate;
}

/** Files of the media library (newest first); hidden/temp/uploads-in-progress are skipped. */
export function listMedia(dir) {
  let names;
  try { names = readdirSync(dir); } catch { return []; }
  const out = [];
  for (const name of names) {
    if (cleanMediaName(name) !== name) continue;
    try {
      const stat = statSync(join(dir, name));
      if (!stat.isFile()) continue;
      out.push({ name, size: stat.size, mtime: stat.mtime.toISOString(), mime: mediaMime(name), url: `local:${name}` });
    } catch { /* skip files that vanished */ }
  }
  return out.sort((a, b) => (a.mtime < b.mtime ? 1 : -1));
}

const nowIso = () => new Date().toISOString();
const asText = (value, max) => String(value ?? '').replace(/\r\n/g, '\n').slice(0, max);
const asLabel = (value) => asText(value, LABEL_MAX).replace(/[\n,]/g, ' ').trim();

function asList(value, limit) {
  const raw = Array.isArray(value) ? value : String(value ?? '').split(',');
  const seen = new Set();
  const list = [];
  for (const item of raw) {
    const text = asLabel(item);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(text);
    if (list.length >= limit) break;
  }
  return list;
}

/** Labels/tags out of an array or a comma-separated string. */
export const normalizeLabels = (value) => asList(value, LABELS_MAX);
export const normalizeTags = (value) => asList(value, TAGS_MAX);

function asEnum(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

function asDue(value) {
  const text = asText(value, 10).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
}

function asColor(value) {
  return WIDGET_COLORS.includes(value) ? value : '';
}

function asWidgetTheme(value) {
  return WIDGET_THEMES.includes(value) ? value : '';
}

function asWidgetFont(value) {
  return WIDGET_FONTS.includes(value) ? value : '';
}

function asWidgetScale(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 1;
  return Math.round(Math.min(WIDGET_SCALE_MAX, Math.max(WIDGET_SCALE_MIN, num)) * 100) / 100;
}

function asOrder(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

// ------------------------------------------------------------------ checklist
/** Sub-tasks of a task: [{ id, text, done }]. Accepts objects or lines like "- [x] item". */
export function normalizeChecklist(value) {
  let raw = value;
  if (typeof raw === 'string') raw = raw.split(/\r?\n/);
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    let text = '';
    let done = false;
    let id = '';
    if (item && typeof item === 'object') {
      text = asText(item.text, CHECKLIST_TEXT_MAX).replace(/\s+/g, ' ').trim();
      done = item.done === true || item.done === 'true' || item.done === 1;
      id = typeof item.id === 'string' ? item.id.trim() : '';
    } else {
      const line = asText(item, CHECKLIST_TEXT_MAX).replace(/\s+/g, ' ').trim();
      const mark = line.match(/^[-*+]?\s*\[([ xX])\]\s*(.*)$/);
      if (mark) { done = mark[1].toLowerCase() === 'x'; text = mark[2].trim(); }
      else text = line.replace(/^[-*+]\s+/, '').trim();
    }
    if (!text) continue;
    out.push({ id: id || randomUUID(), text, done });
    if (out.length >= CHECKLIST_MAX) break;
  }
  return out;
}

/** "2/5"-style summary used in history and on cards. */
export function checklistSummary(value) {
  const list = Array.isArray(value) ? value : [];
  let done = 0;
  for (const item of list) if (item && item.done === true) done += 1;
  return `${done}/${list.length}`;
}

// ------------------------------------------------------------------ relations
function splitTaskRefs(value) {
  if (Array.isArray(value)) return value.map((v) => String(v ?? '').trim()).filter(Boolean);
  return String(value ?? '').split(/[\s,;]+/).map((v) => v.trim()).filter(Boolean);
}

function normalizeDependsOn(value) {
  const seen = new Set();
  const out = [];
  for (const ref of splitTaskRefs(value)) {
    const key = ref.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(ref);
    if (out.length >= RELATIONS_MAX) break;
  }
  return out;
}

function resolveTaskId(tasks, ref) {
  const needle = String(ref ?? '').trim();
  if (!needle) return '';
  if (tasks.some((t) => t.id === needle)) return needle;
  const upper = needle.toUpperCase();
  const byKey = tasks.find((t) => String(t.key || '').toUpperCase() === upper);
  return byKey ? byKey.id : '';
}

/** True when making selfId depend on depId would close a loop. */
function isDependencyCycle(tasks, selfId, depId) {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const stack = [depId];
  const seen = new Set();
  while (stack.length) {
    const cur = stack.pop();
    if (cur === selfId) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    const task = byId.get(cur);
    for (const next of (task && task.dependsOn) || []) stack.push(next);
  }
  return false;
}

/** Turns parent / dependsOn keys or ids in a patch into real task ids. */
function resolveRelations(patch, tasks, selfId) {
  const out = { ...patch };
  if ('parent' in out) {
    const id = resolveTaskId(tasks, out.parent);
    out.parent = id && id !== selfId ? id : '';
  }
  if ('dependsOn' in out) {
    const seen = new Set();
    const deps = [];
    for (const ref of splitTaskRefs(out.dependsOn)) {
      const id = resolveTaskId(tasks, ref);
      if (!id || id === selfId || seen.has(id)) continue;
      if (selfId && isDependencyCycle(tasks, selfId, id)) continue;
      seen.add(id);
      deps.push(id);
      if (deps.length >= RELATIONS_MAX) break;
    }
    out.dependsOn = deps;
  }
  return out;
}

/** A warning for a closed task that still has unfinished dependencies ('' when fine). */
export function dependencyWarning(task, tasks = []) {
  if (!task || task.status !== 'done') return '';
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const waiting = (task.dependsOn || [])
    .map((id) => byId.get(id))
    .filter((t) => t && t.status !== 'done')
    .map((t) => t.key || t.id);
  if (!waiting.length) return '';
  return `Задача закрыта, но зависимости ещё не готовы: ${waiting.join(', ')}.`;
}

/** A fresh task built from user input; throws when there is nothing to name it with. */
export function normalizeTask(input = {}, { id = randomUUID(), key, at = nowIso() } = {}) {
  const title = asText(input.title, TITLE_MAX).replace(/\s+/g, ' ').trim();
  if (!title) throw new Error('У задачи должно быть название.');
  const archived = input.archived === true;
  return {
    id,
    key: key || '',
    title,
    description: asText(input.description, TEXT_MAX),
    type: asEnum(input.type, TYPES, 'task'),
    status: asEnum(input.status, STATUSES, 'todo'),
    priority: asEnum(input.priority, PRIORITIES, 'medium'),
    labels: normalizeLabels(input.labels),
    due: asDue(input.due),
    assignee: asText(input.assignee, 80).replace(/\s+/g, ' ').trim(),
    checklist: normalizeChecklist(input.checklist),
    parent: typeof input.parent === 'string' ? input.parent.trim() : '',
    dependsOn: normalizeDependsOn(input.dependsOn),
    archived,
    archivedAt: archived && typeof input.archivedAt === 'string' ? input.archivedAt : '',
    order: asOrder(input.order, 0),
    created: at,
    updated: at,
    history: [{ id: randomUUID(), at, kind: 'created', field: '', text: '' }],
  };
}

const TASK_EVENT_FIELDS = [
  ['title', 'название'],
  ['description', 'описание'],
  ['type', 'тип'],
  ['status', 'статус'],
  ['priority', 'приоритет'],
  ['labels', 'метки'],
  ['due', 'срок'],
  ['assignee', 'исполнитель'],
  ['checklist', 'чек-лист'],
  ['parent', 'родительская задача'],
  ['dependsOn', 'зависит от'],
  ['archived', 'архив'],
  ['order', 'порядок'],
];

const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** An updated copy of a task plus the history entries the change produced. */
export function applyTaskPatch(task, patch = {}, at = nowIso()) {
  const next = { ...task };
  const events = [];
  let orderChanged = false;
  const comment = asText(patch.comment, TEXT_MAX).trim();
  if (comment) {
    next.history = [...(task.history || []), { id: randomUUID(), at, kind: 'comment', field: '', text: comment }];
  }
  for (const [field, label] of TASK_EVENT_FIELDS) {
    if (!(field in patch)) continue;
    let value = patch[field];
    let current = task[field];
    if (field === 'title') {
      value = asText(value, TITLE_MAX).replace(/\s+/g, ' ').trim();
      if (!value) continue;
    } else if (field === 'description') value = asText(value, TEXT_MAX);
    else if (field === 'type') value = asEnum(value, TYPES, task.type);
    else if (field === 'status') value = asEnum(value, STATUSES, task.status);
    else if (field === 'priority') value = asEnum(value, PRIORITIES, task.priority);
    else if (field === 'labels') value = normalizeLabels(value);
    else if (field === 'due') value = asDue(value);
    else if (field === 'assignee') value = asText(value, 80).replace(/\s+/g, ' ').trim();
    else if (field === 'checklist') {
      current = Array.isArray(task.checklist) ? task.checklist : [];
      value = normalizeChecklist(value);
    } else if (field === 'parent') value = typeof value === 'string' ? value.trim() : '';
    else if (field === 'dependsOn') {
      current = Array.isArray(task.dependsOn) ? task.dependsOn : [];
      value = normalizeDependsOn(value);
    } else if (field === 'archived') {
      current = task.archived === true;
      value = value === true;
    } else if (field === 'order') value = asOrder(value, task.order);
    if (sameValue(current, value)) continue;
    next[field] = value;
    if (field === 'archived') next.archivedAt = value ? (task.archivedAt || at) : '';
    if (field === 'order') {
      orderChanged = true;
    } else if (field === 'checklist') {
      events.push({ id: randomUUID(), at, kind: 'updated', field, label, from: checklistSummary(current), to: checklistSummary(value) });
    } else {
      events.push({ id: randomUUID(), at, kind: 'updated', field, label, from: current, to: value });
    }
  }
  const changed = events.length > 0 || Boolean(comment) || orderChanged;
  if (changed) {
    if (events.length || comment) next.history = [...(next.history || []), ...events];
    next.updated = at;
  }
  return { task: next, changed };
}

/** A fresh widget (Markdown card); an empty title falls back to a placeholder. */
export function normalizeWidget(input = {}, { id = randomUUID(), at = nowIso() } = {}) {
  const title = asText(input.title, TITLE_MAX).replace(/\s+/g, ' ').trim() || 'Без названия';
  return {
    id,
    title,
    body: asText(input.body, TEXT_MAX),
    tags: normalizeTags(input.tags),
    pinned: input.pinned === true,
    color: asColor(input.color),
    theme: asWidgetTheme(input.theme),
    font: asWidgetFont(input.font),
    scale: asWidgetScale(input.scale),
    created: at,
    updated: at,
  };
}

const WIDGET_FIELDS = ['title', 'body', 'tags', 'pinned', 'color', 'theme', 'font', 'scale'];

/** An updated copy of a widget. */
export function applyWidgetPatch(widget, patch = {}, at = nowIso()) {
  const next = { ...widget };
  let changed = false;
  for (const field of WIDGET_FIELDS) {
    if (!(field in patch)) continue;
    let value = patch[field];
    if (field === 'title') value = asText(value, TITLE_MAX).replace(/\s+/g, ' ').trim() || 'Без названия';
    else if (field === 'body') value = asText(value, TEXT_MAX);
    else if (field === 'tags') value = normalizeTags(value);
    else if (field === 'pinned') value = patch.pinned === true;
    else if (field === 'color') value = asColor(value);
    else if (field === 'theme') value = asWidgetTheme(value);
    else if (field === 'font') value = asWidgetFont(value);
    else if (field === 'scale') value = asWidgetScale(value);
    if (sameValue(widget[field], value)) continue;
    next[field] = value;
    changed = true;
  }
  if (changed) next.updated = at;
  return { widget: next, changed };
}

function readJson(file, fallback) {
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
  renameSync(tmp, file);
}

/** Where the plugin keeps its JSON files by default. */
export function defaultStoreDir(home = homedir()) {
  return join(home, '.dsh', 'storages', 'amadeus-notes');
}

/**
 * Brings files written by the «notes» era up to date:
 *   notes.json  ({ notes: [...] })   -> widgets.json ({ widgets: [...] })
 *   desktop.json (kind: 'note')      -> kind: 'widget'
 * Runs at most once per file; the old notes.json is kept as notes.json.migrated.
 */
export function migrateLegacy(dir) {
  const widgetsFile = join(dir, 'widgets.json');
  const legacyFile = join(dir, LEGACY_WIDGETS_FILE);
  if (!existsSync(widgetsFile) && existsSync(legacyFile)) {
    const data = readJson(legacyFile, null);
    if (data && Array.isArray(data.notes)) {
      writeJsonAtomic(widgetsFile, { version: Number(data.version) || 1, widgets: data.notes });
      try { renameSync(legacyFile, join(dir, LEGACY_WIDGETS_BACKUP)); } catch {}
    }
  }
  const desktopFile = join(dir, 'desktop.json');
  const desktop = readJson(desktopFile, null);
  if (desktop && Array.isArray(desktop.widgets) && desktop.widgets.some((w) => w && w.kind === 'note')) {
    writeJsonAtomic(desktopFile, {
      ...desktop,
      widgets: desktop.widgets.map((w) => (w && w.kind === 'note' ? { ...w, kind: 'widget' } : w)),
    });
  }
}

/** The store over three JSON files: tasks, widgets and desktop pins. */
export function createStore(dir = defaultStoreDir()) {
  const tasksFile = join(dir, 'tasks.json');
  const widgetsFile = join(dir, 'widgets.json');
  const desktopFile = join(dir, 'desktop.json');
  const mediaDir = mediaDirOf(dir);

  let migrated = false;
  const ensureMigrated = () => {
    if (migrated) return;
    migrated = true;
    try { migrateLegacy(dir); } catch {}
  };

  const loadTasks = () => {
    const data = readJson(tasksFile, null);
    return {
      version: Number(data?.version) || 1,
      nextNumber: Number(data?.nextNumber) > 0 ? Number(data.nextNumber) : 1,
      tasks: Array.isArray(data?.tasks) ? data.tasks : [],
    };
  };
  const loadCards = () => {
    ensureMigrated();
    const data = readJson(widgetsFile, null);
    return { version: Number(data?.version) || 1, widgets: Array.isArray(data?.widgets) ? data.widgets : [] };
  };
  const loadDesktop = () => {
    ensureMigrated();
    const data = readJson(desktopFile, null);
    const pins = (Array.isArray(data?.widgets) ? data.widgets : []).filter(
      (w) => w && typeof w.id === 'string' && WIDGET_KINDS.includes(w.kind) && typeof w.refId === 'string' && w.refId,
    );
    // `hidden` is the master switch of the desktop drawer: when true the sidecar
    // keeps its windows but takes them off screen without dropping the pins.
    return { version: Number(data?.version) || 1, hidden: data?.hidden === true, widgets: pins };
  };
  const saveTasks = (data) => writeJsonAtomic(tasksFile, data);
  const saveCards = (data) => writeJsonAtomic(widgetsFile, data);
  const saveDesktop = (data) => writeJsonAtomic(desktopFile, data);

  function findTaskIndex(tasks, idOrKey) {
    const needle = String(idOrKey ?? '').trim();
    if (!needle) return -1;
    const byId = tasks.findIndex((t) => t.id === needle);
    if (byId >= 0) return byId;
    const upper = needle.toUpperCase();
    return tasks.findIndex((t) => String(t.key || '').toUpperCase() === upper);
  }

  function listTasks() {
    return loadTasks().tasks;
  }

  function getTask(idOrKey) {
    const tasks = listTasks();
    const index = findTaskIndex(tasks, idOrKey);
    return index >= 0 ? tasks[index] : null;
  }

  function createTask(input = {}) {
    const data = loadTasks();
    const number = data.nextNumber;
    const maxOrder = data.tasks.reduce((max, t) => Math.max(max, asOrder(t.order, 0)), 0);
    const resolved = resolveRelations({ ...input, order: input.order ?? maxOrder + 1 }, data.tasks, '');
    const task = normalizeTask(resolved, { key: `${TASK_KEY_PREFIX}-${number}` });
    data.tasks.push(task);
    data.nextNumber = number + 1;
    saveTasks(data);
    return task;
  }

  function updateTask(idOrKey, patch = {}) {
    const data = loadTasks();
    const index = findTaskIndex(data.tasks, idOrKey);
    if (index < 0) throw new Error(`Задача не найдена: ${idOrKey}`);
    const existing = data.tasks[index];
    const resolved = resolveRelations(patch, data.tasks, existing.id);
    const { task, changed } = applyTaskPatch(existing, resolved);
    if (!changed) return existing;
    data.tasks[index] = task;
    saveTasks(data);
    return task;
  }

  /** Clears parent / dependency references left behind by deleted tasks. */
  function detachRemovedTask(data, removedId) {
    let touched = false;
    for (const t of data.tasks) {
      if (t.parent === removedId) { t.parent = ''; touched = true; }
      if (Array.isArray(t.dependsOn) && t.dependsOn.includes(removedId)) {
        t.dependsOn = t.dependsOn.filter((id) => id !== removedId);
        touched = true;
      }
    }
    return touched;
  }

  function deleteTask(idOrKey) {
    const data = loadTasks();
    const index = findTaskIndex(data.tasks, idOrKey);
    if (index < 0) throw new Error(`Задача не найдена: ${idOrKey}`);
    const [removed] = data.tasks.splice(index, 1);
    detachRemovedTask(data, removed.id);
    saveTasks(data);
    removePinsByRef('task', removed.id);
    return removed;
  }

  /** Copy of a task: fresh key, no comments/relations/archive, checklist unchecked. */
  function duplicateTask(idOrKey) {
    const data = loadTasks();
    const index = findTaskIndex(data.tasks, idOrKey);
    if (index < 0) throw new Error(`Задача не найдена: ${idOrKey}`);
    const src = data.tasks[index];
    const number = data.nextNumber;
    const maxOrder = data.tasks.reduce((max, t) => Math.max(max, asOrder(t.order, 0)), 0);
    const copy = normalizeTask({
      title: (src.title + ' (копия)').slice(0, TITLE_MAX),
      description: src.description,
      type: src.type,
      status: 'todo',
      priority: src.priority,
      labels: src.labels,
      due: src.due,
      assignee: src.assignee,
      checklist: (src.checklist || []).map((item) => ({ text: item.text, done: false })),
      order: maxOrder + 1,
    }, { key: `${TASK_KEY_PREFIX}-${number}` });
    data.tasks.push(copy);
    data.nextNumber = number + 1;
    saveTasks(data);
    return copy;
  }

  /** Applies one patch to many tasks with a single save; returns every matched task. */
  function bulkUpdateTasks(ids, patch = {}) {
    const list = Array.isArray(ids) ? ids : [ids];
    const data = loadTasks();
    const targetIds = new Set();
    for (const ref of list) {
      const index = findTaskIndex(data.tasks, ref);
      if (index >= 0) targetIds.add(data.tasks[index].id);
    }
    if (!targetIds.size) return [];
    const at = nowIso();
    const matched = [];
    let changedAny = false;
    for (let i = 0; i < data.tasks.length; i += 1) {
      const task = data.tasks[i];
      if (!targetIds.has(task.id)) continue;
      const resolved = resolveRelations(patch, data.tasks, task.id);
      const { task: next, changed } = applyTaskPatch(task, resolved, at);
      if (changed) { data.tasks[i] = next; changedAny = true; matched.push(next); }
      else matched.push(task);
    }
    if (changedAny) saveTasks(data);
    return matched;
  }

  /** Deletes many tasks, unpinning their desktop windows and clearing references. */
  function bulkDeleteTasks(ids) {
    const list = Array.isArray(ids) ? ids : [ids];
    const data = loadTasks();
    const targetIds = new Set();
    for (const ref of list) {
      const index = findTaskIndex(data.tasks, ref);
      if (index >= 0) targetIds.add(data.tasks[index].id);
    }
    if (!targetIds.size) return [];
    const removed = [];
    const kept = [];
    for (const task of data.tasks) {
      if (targetIds.has(task.id)) removed.push(task);
      else kept.push(task);
    }
    data.tasks = kept;
    for (const task of removed) detachRemovedTask(data, task.id);
    saveTasks(data);
    for (const task of removed) removePinsByRef('task', task.id);
    return removed;
  }

  /**
   * Gives listed tasks orders 1..N (their new column order). When status is valid,
   * tasks move to that column too, which records a history event for them.
   */
  function reorderTasks(ids, status) {
    const list = Array.isArray(ids) ? ids : [];
    const data = loadTasks();
    const at = nowIso();
    const targetStatus = STATUSES.includes(status) ? status : '';
    const seen = new Set();
    const result = [];
    let changedAny = false;
    let position = 0;
    for (const ref of list) {
      const index = findTaskIndex(data.tasks, ref);
      if (index < 0) continue;
      const task = data.tasks[index];
      if (seen.has(task.id)) continue;
      seen.add(task.id);
      position += 1;
      let next = task;
      let changed = false;
      if (targetStatus && task.status !== targetStatus) {
        next = applyTaskPatch(task, { status: targetStatus }, at).task;
        changed = true;
      }
      if (asOrder(next.order, 0) !== position) {
        next = { ...next, order: position };
        changed = true;
      }
      if (changed) { data.tasks[index] = next; changedAny = true; }
      result.push(next);
    }
    if (changedAny) saveTasks(data);
    return result;
  }

  // ------------------------------------------------------------------ widgets
  function listWidgets() {
    return loadCards().widgets;
  }

  function getWidget(id) {
    return listWidgets().find((w) => w.id === id) || null;
  }

  function createWidget(input = {}) {
    const data = loadCards();
    const widget = normalizeWidget(input);
    data.widgets.push(widget);
    saveCards(data);
    return widget;
  }

  function updateWidget(id, patch = {}) {
    const data = loadCards();
    const index = data.widgets.findIndex((w) => w.id === id);
    if (index < 0) throw new Error(`Виджет не найден: ${id}`);
    const { widget, changed } = applyWidgetPatch(data.widgets[index], patch);
    if (!changed) return widget;
    data.widgets[index] = widget;
    saveCards(data);
    return widget;
  }

  function deleteWidget(id) {
    const data = loadCards();
    const index = data.widgets.findIndex((w) => w.id === id);
    if (index < 0) throw new Error(`Виджет не найден: ${id}`);
    const [removed] = data.widgets.splice(index, 1);
    saveCards(data);
    removePinsByRef('widget', removed.id);
    return removed;
  }

  // -------------------------------------------------------------- desktop pins
  function listPins() {
    return loadDesktop().widgets;
  }

  function getDesktopHidden() {
    return loadDesktop().hidden;
  }

  /** Master switch: hide/show every desktop window without removing the pins. */
  function setDesktopHidden(hidden) {
    const data = loadDesktop();
    data.hidden = hidden === true;
    saveDesktop(data);
    return data.hidden;
  }

  function clampPinDimension(field, value) {
    const n = Math.round(Number(value));
    return Math.min(WIDGET_SIZE_MAX[field], Math.max(WIDGET_SIZE_MIN[field], n));
  }

  /** Pins a widget or a task to the desktop; pinning the same item twice returns the existing pin. */
  function addPin(input = {}) {
    const kind = WIDGET_KINDS.includes(input.kind) ? input.kind : null;
    if (!kind) throw new Error('Окно рабочего стола: kind должен быть widget или task.');
    const refId = String(input.refId ?? '').trim();
    if (kind === 'widget' && !getWidget(refId)) throw new Error(`Виджет не найден: ${refId}`);
    if (kind === 'task' && !getTask(refId)) throw new Error(`Задача не найдена: ${refId}`);
    const data = loadDesktop();
    const existing = data.widgets.find((w) => w.kind === kind && w.refId === refId);
    if (existing) return existing;
    const size = WIDGET_SIZE[kind];
    const pin = {
      id: `w-${randomUUID().slice(0, 8)}`,
      kind,
      refId,
      x: Number.isFinite(input.x) ? Math.round(input.x) : null,
      y: Number.isFinite(input.y) ? Math.round(input.y) : null,
      w: Number.isFinite(input.w) ? clampPinDimension('w', input.w) : size.w,
      h: Number.isFinite(input.h) ? clampPinDimension('h', input.h) : size.h,
      // autoH: the companion fits the window height to its content; false = the user's height wins.
      autoH: input.autoH !== false,
      top: input.top !== false,
      created: nowIso(),
    };
    data.widgets.push(pin);
    saveDesktop(data);
    return pin;
  }

  function updatePin(id, patch = {}) {
    const data = loadDesktop();
    const pin = data.widgets.find((w) => w.id === String(id));
    if (!pin) throw new Error(`Окно не найдено: ${id}`);
    for (const field of ['x', 'y']) {
      if (Number.isFinite(patch[field])) pin[field] = Math.round(patch[field]);
    }
    for (const field of ['w', 'h']) {
      if (Number.isFinite(patch[field])) pin[field] = clampPinDimension(field, patch[field]);
    }
    if (typeof patch.autoH === 'boolean') pin.autoH = patch.autoH;
    if (typeof patch.top === 'boolean') pin.top = patch.top;
    if (typeof patch.hidden === 'boolean') pin.hidden = patch.hidden;
    saveDesktop(data);
    return pin;
  }

  function removePin(id) {
    const data = loadDesktop();
    const index = data.widgets.findIndex((w) => w.id === String(id));
    if (index < 0) return null;
    const [removed] = data.widgets.splice(index, 1);
    saveDesktop(data);
    return removed;
  }

  /** Drops every desktop window that showed the given widget or task (called when the item is deleted). */
  function removePinsByRef(kind, refId) {
    const data = loadDesktop();
    const kept = data.widgets.filter((w) => !(w.kind === kind && w.refId === refId));
    if (kept.length === data.widgets.length) return 0;
    saveDesktop({ ...data, widgets: kept });
    return data.widgets.length - kept.length;
  }

  return {
    dir,
    tasksFile,
    widgetsFile,
    desktopFile,
    mediaDir,
    listMedia: () => listMedia(mediaDir),
    listTasks,
    getTask,
    createTask,
    updateTask,
    deleteTask,
    duplicateTask,
    bulkUpdateTasks,
    bulkDeleteTasks,
    reorderTasks,
    listWidgets,
    getWidget,
    createWidget,
    updateWidget,
    deleteWidget,
    listPins,
    getDesktopHidden,
    setDesktopHidden,
    addPin,
    updatePin,
    removePin,
    removePinsByRef,
    snapshot: () => {
      const desktop = loadDesktop();
      return { tasks: listTasks(), widgets: loadCards().widgets, desktop: desktop.widgets, desktopHidden: desktop.hidden };
    },
  };
}
