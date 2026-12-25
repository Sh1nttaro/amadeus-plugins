// Storage for the amadeus-notes plugin: Jira-like tasks and Markdown notes.
// Everything here is plain Node + JSON files under ~/.dsh/storages/amadeus-notes,
// so both the host routes and the agent tools share one source of truth.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';

export const STATUSES = ['todo', 'in_progress', 'review', 'done'];
export const TYPES = ['task', 'story', 'bug'];
export const PRIORITIES = ['lowest', 'low', 'medium', 'high', 'highest'];
export const NOTE_COLORS = ['violet', 'blue', 'cyan', 'green', 'amber', 'rose'];
export const TASK_KEY_PREFIX = 'NT';
/** Desktop widgets: one small always-on-top window per pinned note or task. */
export const WIDGET_KINDS = ['note', 'task'];
export const WIDGET_SIZE = { note: { w: 340, h: 220 }, task: { w: 320, h: 180 } };

const TITLE_MAX = 240;
const TEXT_MAX = 200000;
const LABEL_MAX = 40;
const LABELS_MAX = 20;
const TAGS_MAX = 20;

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
  return NOTE_COLORS.includes(value) ? value : '';
}

function asOrder(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

/** A fresh task built from user input; throws when there is nothing to name it with. */
export function normalizeTask(input = {}, { id = randomUUID(), key, at = nowIso() } = {}) {
  const title = asText(input.title, TITLE_MAX).replace(/\s+/g, ' ').trim();
  if (!title) throw new Error('У задачи должно быть название.');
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
  ['order', 'порядок'],
];

const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** An updated copy of a task plus the history entries the change produced. */
export function applyTaskPatch(task, patch = {}, at = nowIso()) {
  const next = { ...task };
  const events = [];
  const comment = asText(patch.comment, TEXT_MAX).trim();
  if (comment) {
    next.history = [...(task.history || []), { id: randomUUID(), at, kind: 'comment', field: '', text: comment }];
  }
  for (const [field, label] of TASK_EVENT_FIELDS) {
    if (!(field in patch)) continue;
    let value = patch[field];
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
    else if (field === 'order') value = asOrder(value, task.order);
    if (sameValue(task[field], value)) continue;
    next[field] = value;
    if (field !== 'order') {
      events.push({ id: randomUUID(), at, kind: 'updated', field, label, from: task[field], to: value });
    }
  }
  if (events.length || comment) {
    next.history = [...(next.history || []), ...events];
    next.updated = at;
  }
  return { task: next, changed: events.length > 0 || Boolean(comment) };
}

/** A fresh note; an empty title falls back to a placeholder. */
export function normalizeNote(input = {}, { id = randomUUID(), at = nowIso() } = {}) {
  const title = asText(input.title, TITLE_MAX).replace(/\s+/g, ' ').trim() || 'Без названия';
  return {
    id,
    title,
    body: asText(input.body, TEXT_MAX),
    tags: normalizeTags(input.tags),
    pinned: input.pinned === true,
    color: asColor(input.color),
    created: at,
    updated: at,
  };
}

const NOTE_FIELDS = ['title', 'body', 'tags', 'pinned', 'color'];

/** An updated copy of a note. */
export function applyNotePatch(note, patch = {}, at = nowIso()) {
  const next = { ...note };
  let changed = false;
  for (const field of NOTE_FIELDS) {
    if (!(field in patch)) continue;
    let value = patch[field];
    if (field === 'title') value = asText(value, TITLE_MAX).replace(/\s+/g, ' ').trim() || 'Без названия';
    else if (field === 'body') value = asText(value, TEXT_MAX);
    else if (field === 'tags') value = normalizeTags(value);
    else if (field === 'pinned') value = patch.pinned === true;
    else if (field === 'color') value = asColor(value);
    if (sameValue(note[field], value)) continue;
    next[field] = value;
    changed = true;
  }
  if (changed) next.updated = at;
  return { note: next, changed };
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

/** Where the plugin keeps its two JSON files by default. */
export function defaultStoreDir(home = homedir()) {
  return join(home, '.dsh', 'storages', 'amadeus-notes');
}

/**
 * The store over two JSON files. Every call re-reads the file, so the agent
 * tools and the browser page always see each other's writes.
 */
export function createStore(dir = defaultStoreDir()) {
  const tasksFile = join(dir, 'tasks.json');
  const notesFile = join(dir, 'notes.json');
  const widgetsFile = join(dir, 'desktop.json');
  const emptyTasks = () => ({ version: 1, nextNumber: 1, tasks: [] });
  const emptyNotes = () => ({ version: 1, notes: [] });
  const emptyWidgets = () => ({ version: 1, widgets: [] });

  const loadTasks = () => {
    const data = readJson(tasksFile, null);
    return {
      version: Number(data?.version) || 1,
      nextNumber: Number(data?.nextNumber) > 0 ? Number(data.nextNumber) : 1,
      tasks: Array.isArray(data?.tasks) ? data.tasks : [],
    };
  };
  const loadNotes = () => {
    const data = readJson(notesFile, null);
    return { version: Number(data?.version) || 1, notes: Array.isArray(data?.notes) ? data.notes : [] };
  };
  const loadWidgets = () => {
    const data = readJson(widgetsFile, null);
    const widgets = (Array.isArray(data?.widgets) ? data.widgets : []).filter(
      (w) => w && typeof w.id === 'string' && WIDGET_KINDS.includes(w.kind) && typeof w.refId === 'string' && w.refId,
    );
    // `hidden` is the master switch of the desktop drawer: when true the sidecar
    // keeps its windows but takes them off screen without dropping the pins.
    return { version: Number(data?.version) || 1, hidden: data?.hidden === true, widgets };
  };
  const saveTasks = (data) => writeJsonAtomic(tasksFile, data);
  const saveNotes = (data) => writeJsonAtomic(notesFile, data);
  const saveWidgets = (data) => writeJsonAtomic(widgetsFile, data);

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
    const task = normalizeTask(
      { ...input, order: input.order ?? maxOrder + 1 },
      { key: `${TASK_KEY_PREFIX}-${number}` },
    );
    data.tasks.push(task);
    data.nextNumber = number + 1;
    saveTasks(data);
    return task;
  }

  function updateTask(idOrKey, patch = {}) {
    const data = loadTasks();
    const index = findTaskIndex(data.tasks, idOrKey);
    if (index < 0) throw new Error(`Задача не найдена: ${idOrKey}`);
    const { task, changed } = applyTaskPatch(data.tasks[index], patch);
    if (!changed) return task;
    data.tasks[index] = task;
    saveTasks(data);
    return task;
  }

  function deleteTask(idOrKey) {
    const data = loadTasks();
    const index = findTaskIndex(data.tasks, idOrKey);
    if (index < 0) throw new Error(`Задача не найдена: ${idOrKey}`);
    const [removed] = data.tasks.splice(index, 1);
    saveTasks(data);
    removeWidgetsByRef('task', removed.id);
    return removed;
  }

  function listNotes() {
    return loadNotes().notes;
  }

  function getNote(id) {
    return listNotes().find((n) => n.id === id) || null;
  }

  function createNote(input = {}) {
    const data = loadNotes();
    const note = normalizeNote(input);
    data.notes.push(note);
    saveNotes(data);
    return note;
  }

  function updateNote(id, patch = {}) {
    const data = loadNotes();
    const index = data.notes.findIndex((n) => n.id === id);
    if (index < 0) throw new Error(`Заметка не найдена: ${id}`);
    const { note, changed } = applyNotePatch(data.notes[index], patch);
    if (!changed) return note;
    data.notes[index] = note;
    saveNotes(data);
    return note;
  }

  function deleteNote(id) {
    const data = loadNotes();
    const index = data.notes.findIndex((n) => n.id === id);
    if (index < 0) throw new Error(`Заметка не найдена: ${id}`);
    const [removed] = data.notes.splice(index, 1);
    saveNotes(data);
    removeWidgetsByRef('note', removed.id);
    return removed;
  }

  // -------------------------------------------------------------- desktop widgets
  function listWidgets() {
    return loadWidgets().widgets;
  }

  function getDesktopHidden() {
    return loadWidgets().hidden;
  }

  /** Master switch: hide/show every desktop widget without removing the pins. */
  function setDesktopHidden(hidden) {
    const data = loadWidgets();
    data.hidden = hidden === true;
    saveWidgets(data);
    return data.hidden;
  }

  /** Pins a note or a task to the desktop; pinning the same item twice returns the existing widget. */
  function addWidget(input = {}) {
    const kind = WIDGET_KINDS.includes(input.kind) ? input.kind : null;
    if (!kind) throw new Error('Виджет: kind должен быть note или task.');
    const refId = String(input.refId ?? '').trim();
    if (kind === 'note' && !getNote(refId)) throw new Error(`Заметка не найдена: ${refId}`);
    if (kind === 'task' && !getTask(refId)) throw new Error(`Задача не найдена: ${refId}`);
    const data = loadWidgets();
    const existing = data.widgets.find((w) => w.kind === kind && w.refId === refId);
    if (existing) return existing;
    const size = WIDGET_SIZE[kind];
    const widget = {
      id: `w-${randomUUID().slice(0, 8)}`,
      kind,
      refId,
      x: Number.isFinite(input.x) ? Math.round(input.x) : null,
      y: Number.isFinite(input.y) ? Math.round(input.y) : null,
      w: Number.isFinite(input.w) ? Math.round(input.w) : size.w,
      h: Number.isFinite(input.h) ? Math.round(input.h) : size.h,
      top: input.top !== false,
      created: nowIso(),
    };
    data.widgets.push(widget);
    saveWidgets(data);
    return widget;
  }

  function updateWidget(id, patch = {}) {
    const data = loadWidgets();
    const widget = data.widgets.find((w) => w.id === String(id));
    if (!widget) throw new Error(`Виджет не найден: ${id}`);
    for (const field of ['x', 'y', 'w', 'h']) {
      if (Number.isFinite(patch[field])) widget[field] = Math.round(patch[field]);
    }
    if (typeof patch.top === 'boolean') widget.top = patch.top;
    if (typeof patch.hidden === 'boolean') widget.hidden = patch.hidden;
    saveWidgets(data);
    return widget;
  }

  function removeWidget(id) {
    const data = loadWidgets();
    const index = data.widgets.findIndex((w) => w.id === String(id));
    if (index < 0) return null;
    const [removed] = data.widgets.splice(index, 1);
    saveWidgets(data);
    return removed;
  }

  /** Drops every widget that showed the given note or task (called when the item is deleted). */
  function removeWidgetsByRef(kind, refId) {
    const data = loadWidgets();
    const kept = data.widgets.filter((w) => !(w.kind === kind && w.refId === refId));
    if (kept.length === data.widgets.length) return 0;
    saveWidgets({ ...data, widgets: kept });
    return data.widgets.length - kept.length;
  }

  return {
    dir,
    tasksFile,
    notesFile,
    widgetsFile,
    listTasks,
    getTask,
    createTask,
    updateTask,
    deleteTask,
    listNotes,
    getNote,
    createNote,
    updateNote,
    deleteNote,
    listWidgets,
    getDesktopHidden,
    setDesktopHidden,
    addWidget,
    updateWidget,
    removeWidget,
    removeWidgetsByRef,
    snapshot: () => {
      const desktop = loadWidgets();
      return { tasks: listTasks(), notes: listNotes(), widgets: desktop.widgets, desktopHidden: desktop.hidden };
    },
  };
}
