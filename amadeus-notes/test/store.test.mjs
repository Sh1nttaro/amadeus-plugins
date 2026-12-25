// node --test amadeus-notes/test/store.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  createStore,
  normalizeTask,
  applyTaskPatch,
  normalizeWidget,
  applyWidgetPatch,
  normalizeLabels,
  normalizeTags,
  defaultStoreDir,
  WIDGET_KINDS,
  cleanMediaName,
  uniqueMediaName,
  mediaMime,
} from '../lib/store.js';

function tempStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'amadeus-notes-'));
  return { dir, store: createStore(dir) };
}

test('media library: safe names, unique uploads, mime types and listing', () => {
  const { dir, store } = tempStore();
  assert.equal(store.mediaDir, path.join(dir, 'media'));
  // A path can never survive cleanMediaName: only the base name stays.
  assert.equal(cleanMediaName('..\\..\\secret.mp4'), 'secret.mp4');
  assert.equal(cleanMediaName('C:\\Users\\me\\clip.MP4'), 'clip.MP4');
  assert.equal(cleanMediaName('.hidden'), 'hidden');
  assert.equal(cleanMediaName('a:b*c?.png'), 'abc.png');
  assert.equal(cleanMediaName('con.mp4'), '_con.mp4');
  assert.equal(cleanMediaName('мой клип.mp4'), 'мой клип.mp4');
  assert.equal(cleanMediaName('a..b.mp4'), 'a.b.mp4');
  assert.equal(cleanMediaName('   '), '');
  assert.equal(cleanMediaName('..'), '');

  assert.equal(mediaMime('clip.MP4'), 'video/mp4');
  assert.equal(mediaMime('song.mp3'), 'audio/mpeg');
  assert.equal(mediaMime('pic.png'), 'image/png');
  assert.equal(mediaMime('notes.txt'), 'application/octet-stream');

  fs.mkdirSync(store.mediaDir, { recursive: true });
  fs.writeFileSync(path.join(store.mediaDir, 'clip.mp4'), 'x');
  assert.equal(uniqueMediaName(store.mediaDir, 'clip.mp4'), 'clip-2.mp4');
  fs.writeFileSync(path.join(store.mediaDir, 'clip-2.mp4'), 'x');
  assert.equal(uniqueMediaName(store.mediaDir, 'clip.mp4'), 'clip-3.mp4');
  assert.equal(uniqueMediaName(store.mediaDir, 'song.mp3'), 'song.mp3');
  assert.equal(uniqueMediaName(store.mediaDir, '../x.mp3'), 'x.mp3');

  fs.writeFileSync(path.join(store.mediaDir, 'pic.png'), '12345');
  fs.writeFileSync(path.join(store.mediaDir, '.upload-1.tmp'), 'partial');
  const files = store.listMedia();
  assert.deepEqual(files.map((f) => f.name).sort(), ['clip-2.mp4', 'clip.mp4', 'pic.png']);
  const pic = files.find((f) => f.name === 'pic.png');
  assert.equal(pic.size, 5);
  assert.equal(pic.mime, 'image/png');
  assert.equal(pic.url, 'local:pic.png');
});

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
  const widget = applyWidgetPatch(normalizeWidget({ title: 'w' }), { color: 'rainbow', pinned: 'yes' });
  assert.equal(widget.widget.color, '');
  assert.equal(widget.widget.pinned, false);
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

test('widgets: create, update, persist and delete', () => {
  const { dir, store } = tempStore();
  const widget = store.createWidget({ title: '', body: '# Привет', tags: 'дом, дела', pinned: true, color: 'amber' });
  assert.equal(widget.title, 'Без названия');
  assert.deepEqual(widget.tags, ['дом', 'дела']);
  assert.equal(widget.pinned, true);
  assert.equal(widget.color, 'amber');

  const updated = store.updateWidget(widget.id, { title: 'Список покупок', body: '- хлеб\n- молоко', pinned: false });
  assert.equal(updated.title, 'Список покупок');
  assert.equal(updated.pinned, false);
  assert.ok(updated.updated >= widget.updated);

  const reopened = createStore(dir);
  assert.equal(reopened.getWidget(widget.id).body, '- хлеб\n- молоко');

  reopened.deleteWidget(widget.id);
  assert.equal(reopened.listWidgets().length, 0);
  assert.throws(() => reopened.updateWidget(widget.id, { title: 'x' }), /не найден/);
});

test('the default folder sits under ~/.dsh/storages/amadeus-notes', () => {
  assert.equal(defaultStoreDir('C:/home/u'), path.join('C:/home/u', '.dsh', 'storages', 'amadeus-notes'));
});

test('the snapshot reads the files and creates them lazily', () => {
  const { dir, store } = tempStore();
  assert.deepEqual(store.snapshot(), { tasks: [], widgets: [], desktop: [], desktopHidden: false });
  assert.equal(fs.existsSync(path.join(dir, 'tasks.json')), false);
  store.createTask({ title: 'x' });
  store.createWidget({ title: 'y' });
  assert.equal(fs.existsSync(path.join(dir, 'tasks.json')), true);
  assert.equal(fs.existsSync(path.join(dir, 'widgets.json')), true);
  assert.equal(fs.existsSync(path.join(dir, 'notes.json')), false);
  const snap = store.snapshot();
  assert.equal(snap.tasks.length, 1);
  assert.equal(snap.widgets.length, 1);
  assert.equal(fs.existsSync(path.join(dir, 'desktop.json')), false);
});

test('desktop pins: a widget or a task once, with their options', () => {
  const { dir, store } = tempStore();
  const widget = store.createWidget({ title: 'Стикер', body: '# hi' });
  const task = store.createTask({ title: 'Задача' });

  const w = store.addPin({ kind: 'widget', refId: widget.id });
  assert.match(w.id, /^w-/);
  assert.equal(w.kind, 'widget');
  assert.equal(w.refId, widget.id);
  assert.equal(w.top, true);
  assert.equal(w.w, 340);
  assert.equal(w.h, 220);
  assert.equal(w.x, null);

  // pinning the same item again returns the same pin instead of a duplicate
  const again = store.addPin({ kind: 'widget', refId: widget.id });
  assert.equal(again.id, w.id);
  assert.equal(store.listPins().length, 1);

  const tw = store.addPin({ kind: 'task', refId: task.id, x: 100.4, y: 50.6, top: false });
  assert.equal(tw.x, 100);
  assert.equal(tw.y, 51);
  assert.equal(tw.top, false);
  assert.equal(tw.w, 320);

  assert.throws(() => store.addPin({ kind: 'widget', refId: 'nope' }), /не найден/);
  assert.throws(() => store.addPin({ kind: 'task', refId: 'NT-99' }), /не найдена/);
  assert.throws(() => store.addPin({ kind: 'window', refId: widget.id }), /kind/);
  // the old kind name is no longer accepted
  assert.throws(() => store.addPin({ kind: 'note', refId: widget.id }), /kind/);

  const moved = store.updatePin(w.id, { x: 10, y: 20, w: 400, h: 300, top: false, id: 'hack' });
  assert.equal(moved.id, w.id);
  assert.equal(moved.x, 10);
  assert.equal(moved.y, 20);
  assert.equal(moved.w, 400);
  assert.equal(moved.h, 300);
  assert.equal(moved.top, false);
  assert.throws(() => store.updatePin('w-missing', { x: 1 }), /не найден/);

  const reopened = createStore(dir);
  assert.deepEqual(reopened.listPins().map((x) => x.id), [w.id, tw.id]);
  assert.equal(fs.existsSync(path.join(dir, 'desktop.json')), true);

  assert.equal(store.removePin(w.id).id, w.id);
  assert.equal(store.removePin(w.id), null);
  assert.deepEqual(store.listPins().map((x) => x.id), [tw.id]);
});

test('the desktop drawer switch hides windows without unpinning them', () => {
  const { dir, store } = tempStore();
  const widget = store.createWidget({ title: 'Стикер' });
  const w = store.addPin({ kind: 'widget', refId: widget.id });
  assert.equal(store.getDesktopHidden(), false);

  // master switch off: pins stay in desktop.json, snapshot flags the hidden state
  assert.equal(store.setDesktopHidden(true), true);
  assert.equal(store.getDesktopHidden(), true);
  assert.equal(store.snapshot().desktopHidden, true);
  assert.equal(store.listPins().length, 1);

  // per-pin flag does not touch the master switch
  assert.equal(store.updatePin(w.id, { hidden: true }).hidden, true);
  assert.equal(store.updatePin(w.id, { hidden: false }).hidden, false);

  // pins and edits made while hidden keep the master switch as it was
  const task = store.createTask({ title: 'Задача' });
  store.addPin({ kind: 'task', refId: task.id });
  store.updatePin(w.id, { x: 5 });
  const reopened = createStore(dir);
  assert.equal(reopened.getDesktopHidden(), true);
  assert.equal(reopened.listPins().length, 2);

  assert.equal(store.setDesktopHidden(false), false);
  assert.equal(createStore(dir).getDesktopHidden(), false);
});

test('deleting a widget or a task also unpins its desktop window', () => {
  const { store } = tempStore();
  const widget = store.createWidget({ title: 'Стикер' });
  const task = store.createTask({ title: 'Задача' });
  const other = store.createTask({ title: 'Остаётся' });
  const widgetPin = store.addPin({ kind: 'widget', refId: widget.id });
  store.addPin({ kind: 'task', refId: task.id });
  const kept = store.addPin({ kind: 'task', refId: other.id });

  store.deleteTask(task.id);
  assert.deepEqual(store.listPins().map((x) => x.id).sort(), [widgetPin.id, kept.id].sort());

  store.deleteWidget(widget.id);
  assert.deepEqual(store.listPins().map((x) => x.id), [kept.id]);
});

test('legacy notes.json and kind "note" pins are migrated on first read', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'amadeus-notes-legacy-'));
  const legacyWidget = {
    id: '6dc5aeb9-0000-4000-8000-000000000001',
    title: 'Старый виджет',
    body: '# Привет\n\n```widget\n{ "type": "quote", "text": "…" }\n```',
    tags: ['a'],
    pinned: false,
    color: 'blue',
    created: '2026-01-01T00:00:00.000Z',
    updated: '2026-01-01T00:00:00.000Z',
  };
  fs.writeFileSync(path.join(dir, 'notes.json'), JSON.stringify({ version: 1, notes: [legacyWidget] }, null, 2));
  fs.writeFileSync(path.join(dir, 'desktop.json'), JSON.stringify({
    version: 1,
    hidden: false,
    widgets: [{ id: 'w-11111111', kind: 'note', refId: legacyWidget.id, x: 10, y: 20, w: 340, h: 220, top: true, created: '2026-01-01T00:00:00.000Z' }],
  }, null, 2));

  const store = createStore(dir);
  assert.deepEqual(store.listWidgets().map((w) => w.id), [legacyWidget.id]);
  assert.equal(store.getWidget(legacyWidget.id).title, 'Старый виджет');
  assert.deepEqual(store.listPins().map((p) => ({ id: p.id, kind: p.kind })), [{ id: 'w-11111111', kind: 'widget' }]);
  assert.equal(WIDGET_KINDS.includes('note'), false);

  // files on disk were rewritten under the new names
  assert.equal(fs.existsSync(path.join(dir, 'widgets.json')), true);
  assert.equal(fs.existsSync(path.join(dir, 'notes.json')), false);
  assert.equal(fs.existsSync(path.join(dir, 'notes.json.migrated')), true);
  const desktop = JSON.parse(fs.readFileSync(path.join(dir, 'desktop.json'), 'utf8'));
  assert.equal(desktop.widgets[0].kind, 'widget');
  const cards = JSON.parse(fs.readFileSync(path.join(dir, 'widgets.json'), 'utf8'));
  assert.deepEqual(cards.widgets.map((w) => w.id), [legacyWidget.id]);
});
