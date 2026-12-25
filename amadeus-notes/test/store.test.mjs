// node --test amadeus-notes/test/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  createStore,
  normalizeTask,
  applyTaskPatch,
  normalizeNote,
  applyNotePatch,
  normalizeLabels,
  normalizeTags,
  defaultStoreDir,
} from '../lib/store.js';

function tempStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'amadeus-notes-'));
  return { dir, store: createStore(dir) };
}

test('a task needs a title and gets sane defaults', () => {
  assert.throws(() => normalizeTask({ title: '   ' }), /название/);
  const task = normalizeTask({ title: '  Починить  сборку ', labels: 'UI, ui,  back-end ' });
  assert.equal(task.title, 'Починить сборку');
  assert.equal(task.type, 'task');
  assert.equal(task.status, 'todo');
  assert.equal(task.priority, 'medium');
  assert.deepEqual(task.labels, ['UI', 'back-end']);
  assert.equal(task.history.length, 1);
  assert.equal(task.history[0].kind, 'created');
});

test('labels and tags are trimmed, deduplicated and accept strings', () => {
  assert.deepEqual(normalizeLabels('a, b ,, A'), ['a', 'b']);
  assert.deepEqual(normalizeTags(['one', 'Two', 'one']), ['one', 'Two']);
  assert.deepEqual(normalizeTags(null), []);
});

test('creating tasks numbers their keys in order and persists them', () => {
  const { dir, store } = tempStore();
  const first = store.createTask({ title: 'Первая' });
  const second = store.createTask({ title: 'Вторая', status: 'in_progress', priority: 'high' });
  assert.equal(first.key, 'NT-1');
  assert.equal(second.key, 'NT-2');
  assert.equal(first.order, 1);
  assert.equal(second.order, 2);
  assert.equal(store.listTasks().length, 2);

  const reopened = createStore(dir);
  assert.deepEqual(reopened.listTasks().map((t) => t.key), ['NT-1', 'NT-2']);
  assert.equal(reopened.getTask('nt-2').title, 'Вторая');
  assert.equal(reopened.getTask(second.id).id, second.id);
});

test('updating a task records history and accepts only real changes', () => {
  const { store } = tempStore();
  const task = store.createTask({ title: 'Задача', description: 'старое' });
  const moved = store.updateTask('NT-1', { status: 'done', priority: 'highest', comment: 'Готово!' });
  assert.equal(moved.status, 'done');
  assert.equal(moved.priority, 'highest');
  const kinds = moved.history.map((e) => e.kind);
  assert.deepEqual(kinds, ['created', 'comment', 'updated', 'updated']);
  const comment = moved.history.find((e) => e.kind === 'comment');
  assert.equal(comment.text, 'Готово!');
  const status = moved.history.find((e) => e.field === 'status');
  assert.equal(status.from, 'todo');
  assert.equal(status.to, 'done');

  const unchanged = store.updateTask(task.id, { title: 'Задача', status: 'done' });
  assert.equal(unchanged.history.length, moved.history.length);
  assert.throws(() => store.updateTask('NT-99', { title: 'нет' }), /не найдена/);
});

test('invalid enum values fall back instead of corrupting a task', () => {
  const { task: patched, changed } = applyTaskPatch({ ...normalizeTask({ title: 'x' }), status: 'todo' }, { status: 'nonsense' });
  assert.equal(patched.status, 'todo');
  assert.equal(changed, false);
  const note = applyNotePatch(normalizeNote({ title: 'n' }), { color: 'rainbow', pinned: 'yes' });
  assert.equal(note.note.color, '');
  assert.equal(note.note.pinned, false);
});

test('deleting a task removes it and keeps the key counter', () => {
  const { store } = tempStore();
  store.createTask({ title: 'Одна' });
  store.createTask({ title: 'Две' });
  store.deleteTask('NT-1');
  assert.deepEqual(store.listTasks().map((t) => t.key), ['NT-2']);
  const third = store.createTask({ title: 'Три' });
  assert.equal(third.key, 'NT-3');
  assert.throws(() => store.deleteTask('NT-1'), /не найдена/);
});

test('notes: create, update, persist and delete', () => {
  const { dir, store } = tempStore();
  const note = store.createNote({ title: '', body: '# Привет', tags: 'дом, дела', pinned: true, color: 'amber' });
  assert.equal(note.title, 'Без названия');
  assert.deepEqual(note.tags, ['дом', 'дела']);
  assert.equal(note.pinned, true);
  assert.equal(note.color, 'amber');

  const updated = store.updateNote(note.id, { title: 'Список покупок', body: '- хлеб\n- молоко', pinned: false });
  assert.equal(updated.title, 'Список покупок');
  assert.equal(updated.pinned, false);
  assert.ok(updated.updated >= note.updated);

  const reopened = createStore(dir);
  assert.equal(reopened.getNote(note.id).body, '- хлеб\n- молоко');

  reopened.deleteNote(note.id);
  assert.equal(reopened.listNotes().length, 0);
  assert.throws(() => reopened.updateNote(note.id, { title: 'x' }), /не найдена/);
});

test('the default folder sits under ~/.dsh/storages/amadeus-notes', () => {
  assert.equal(defaultStoreDir('C:/home/u'), path.join('C:/home/u', '.dsh', 'storages', 'amadeus-notes'));
});

test('the snapshot reads both files and creates them lazily', () => {
  const { dir, store } = tempStore();
  assert.deepEqual(store.snapshot(), { tasks: [], notes: [], widgets: [], desktopHidden: false });
  assert.equal(fs.existsSync(path.join(dir, 'tasks.json')), false);
  store.createTask({ title: 'x' });
  store.createNote({ title: 'y' });
  assert.equal(fs.existsSync(path.join(dir, 'tasks.json')), true);
  assert.equal(fs.existsSync(path.join(dir, 'notes.json')), true);
  const snap = store.snapshot();
  assert.equal(snap.tasks.length, 1);
  assert.equal(snap.notes.length, 1);
  assert.equal(fs.existsSync(path.join(dir, 'desktop.json')), false);
});

test('desktop widgets pin a note or a task once and keep their options', () => {
  const { dir, store } = tempStore();
  const note = store.createNote({ title: 'Стикер', body: '# hi' });
  const task = store.createTask({ title: 'Задача' });

  const w = store.addWidget({ kind: 'note', refId: note.id });
  assert.match(w.id, /^w-/);
  assert.equal(w.kind, 'note');
  assert.equal(w.refId, note.id);
  assert.equal(w.top, true);
  assert.equal(w.w, 340);
  assert.equal(w.h, 220);
  assert.equal(w.x, null);

  // pinning the same item again returns the same widget instead of a duplicate
  const again = store.addWidget({ kind: 'note', refId: note.id });
  assert.equal(again.id, w.id);
  assert.equal(store.listWidgets().length, 1);

  const tw = store.addWidget({ kind: 'task', refId: task.id, x: 100.4, y: 50.6, top: false });
  assert.equal(tw.x, 100);
  assert.equal(tw.y, 51);
  assert.equal(tw.top, false);
  assert.equal(tw.w, 320);

  assert.throws(() => store.addWidget({ kind: 'note', refId: 'nope' }), /не найдена/);
  assert.throws(() => store.addWidget({ kind: 'task', refId: 'NT-99' }), /не найдена/);
  assert.throws(() => store.addWidget({ kind: 'window', refId: note.id }), /kind/);

  const moved = store.updateWidget(w.id, { x: 10, y: 20, w: 400, h: 300, top: false, id: 'hack' });
  assert.equal(moved.id, w.id);
  assert.equal(moved.x, 10);
  assert.equal(moved.y, 20);
  assert.equal(moved.w, 400);
  assert.equal(moved.h, 300);
  assert.equal(moved.top, false);
  assert.throws(() => store.updateWidget('w-missing', { x: 1 }), /не найден/);

  const reopened = createStore(dir);
  assert.deepEqual(reopened.listWidgets().map((x) => x.id), [w.id, tw.id]);
  assert.equal(fs.existsSync(path.join(dir, 'desktop.json')), true);

  assert.equal(store.removeWidget(w.id).id, w.id);
  assert.equal(store.removeWidget(w.id), null);
  assert.deepEqual(store.listWidgets().map((x) => x.id), [tw.id]);
});

test('the desktop drawer switch hides widgets without unpinning them', () => {
  const { dir, store } = tempStore();
  const note = store.createNote({ title: 'Стикер' });
  const w = store.addWidget({ kind: 'note', refId: note.id });
  assert.equal(store.getDesktopHidden(), false);

  // master switch off: widgets stay in desktop.json, snapshot flags the hidden state
  assert.equal(store.setDesktopHidden(true), true);
  assert.equal(store.getDesktopHidden(), true);
  assert.equal(store.snapshot().desktopHidden, true);
  assert.equal(store.listWidgets().length, 1);

  // per-widget flag does not touch the master switch
  assert.equal(store.updateWidget(w.id, { hidden: true }).hidden, true);
  assert.equal(store.updateWidget(w.id, { hidden: false }).hidden, false);

  // pins and edits made while hidden keep the master switch as it was
  const task = store.createTask({ title: 'Задача' });
  store.addWidget({ kind: 'task', refId: task.id });
  store.updateWidget(w.id, { x: 5 });
  const reopened = createStore(dir);
  assert.equal(reopened.getDesktopHidden(), true);
  assert.equal(reopened.listWidgets().length, 2);

  assert.equal(store.setDesktopHidden(false), false);
  assert.equal(createStore(dir).getDesktopHidden(), false);
});

test('deleting a note or a task also unpins its desktop widget', () => {
  const { store } = tempStore();
  const note = store.createNote({ title: 'Стикер' });
  const task = store.createTask({ title: 'Задача' });
  const other = store.createTask({ title: 'Остаётся' });
  const noteW = store.addWidget({ kind: 'note', refId: note.id });
  store.addWidget({ kind: 'task', refId: task.id });
  const kept = store.addWidget({ kind: 'task', refId: other.id });

  store.deleteTask(task.id);
  assert.deepEqual(store.listWidgets().map((x) => x.id).sort(), [noteW.id, kept.id].sort());

  store.deleteNote(note.id);
  assert.deepEqual(store.listWidgets().map((x) => x.id), [kept.id]);
});
