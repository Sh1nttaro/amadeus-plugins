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
  normalizeChecklist,
  checklistSummary,
  dependencyWarning,
  defaultStoreDir,
  WIDGET_KINDS,
  cleanMediaName,
  uniqueMediaName,
  mediaMime,
  isTextMedia,
} from '../lib/store.js';
import { applyChecklistAction, buildChecklistAction } from '../lib/task-action.js';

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
  // documents: text and code are served as text, HTML as plain text (never runs scripts)
  assert.equal(mediaMime('notes.txt'), 'text/plain');
  assert.equal(mediaMime('notes.md'), 'text/markdown');
  assert.equal(mediaMime('diagram.mmd'), 'text/plain');
  assert.equal(mediaMime('page.html'), 'text/plain');
  assert.equal(mediaMime('logo.svg'), 'image/svg+xml');
  assert.equal(mediaMime('doc.pdf'), 'application/pdf');
  assert.equal(mediaMime('archive.zip'), 'application/octet-stream');
  assert.equal(isTextMedia('notes.md'), true);
  assert.equal(isTextMedia('diagram.mermaid'), true);
  assert.equal(isTextMedia('app.js'), true);
  assert.equal(isTextMedia('data.json'), true);
  assert.equal(isTextMedia('clip.mp4'), false);
  assert.equal(isTextMedia('doc.pdf'), false);
  assert.equal(isTextMedia('logo.svg'), false);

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

test('checklists normalize from lines or objects and record progress in history', () => {
  const fromText = normalizeChecklist('- [x] База\n[ ] Домены\n\nпросто пункт\n- [X] Финал');
  assert.deepEqual(fromText.map((i) => [i.text, i.done]), [['База', true], ['Домены', false], ['просто пункт', false], ['Финал', true]]);
  assert.ok(fromText.every((i) => typeof i.id === 'string' && i.id.length > 0));
  assert.equal(checklistSummary(fromText), '2/4');
  assert.equal(checklistSummary([]), '0/0');

  const { store } = tempStore();
  const task = store.createTask({ title: 'С чек-листом', checklist: '- [x] один\n- [ ] два' });
  assert.equal(task.checklist.length, 2);
  assert.equal(task.checklist[0].done, true);
  const updated = store.updateTask(task.id, { checklist: [{ text: 'один', done: true }, { text: 'два', done: true }] });
  const event = updated.history.find((e) => e.field === 'checklist');
  assert.equal(event.from, '1/2');
  assert.equal(event.to, '2/2');
  assert.equal(event.label, 'чек-лист');
  // same checklist again is not a change
  const same = store.updateTask(task.id, { checklist: updated.checklist });
  assert.equal(same.history.length, updated.history.length);
});

test('checklist actions validate args and edit one item at a time', () => {
  const empty = normalizeTask({ title: 'x' });
  assert.match(buildChecklistAction({ action: 'nope' }).error, /toggle, add, remove, set, clear/);
  assert.match(buildChecklistAction({ action: 'toggle' }).error, /index/);
  assert.match(buildChecklistAction({ action: 'toggle', index: -1 }).error, /целым/);
  assert.match(buildChecklistAction({ action: 'add' }).error, /text/);
  assert.match(buildChecklistAction({ action: 'set', index: 0 }).error, /done/);

  assert.match(applyChecklistAction(empty, { type: 'toggle', index: 0 }).error, /нет пунктов/);
  const added = applyChecklistAction(empty, buildChecklistAction({ action: 'add', text: 'Первый' }).action);
  assert.equal(added.ok, true);
  assert.equal(added.checklist[0].done, false);
  const toggled = applyChecklistAction({ checklist: added.checklist }, { type: 'toggle', index: 0 });
  assert.equal(toggled.checklist[0].done, true);
  const set = applyChecklistAction({ checklist: toggled.checklist }, { type: 'set', index: 0, done: false });
  assert.equal(set.checklist[0].done, false);
  const again = applyChecklistAction({ checklist: set.checklist }, { type: 'set', index: 0, done: false });
  assert.equal(again.changed, false);
  assert.match(applyChecklistAction({ checklist: set.checklist }, { type: 'remove', index: 5 }).error, /не найден/);
  assert.deepEqual(applyChecklistAction({ checklist: set.checklist }, { type: 'remove', index: 0 }).checklist, []);
  assert.deepEqual(applyChecklistAction({ checklist: added.checklist }, { type: 'clear' }).checklist, []);
});

test('task relations resolve keys to ids, avoid self and cycles, and warn on close', () => {
  const { store } = tempStore();
  const a = store.createTask({ title: 'A' });
  const b = store.createTask({ title: 'B' });
  const c = store.createTask({ title: 'C' });

  const b2 = store.updateTask(b.id, { parent: a.key, dependsOn: `${a.key}, ${c.id}, ${a.key}, NT-404, ${b.key}` });
  assert.equal(b2.parent, a.id);
  assert.deepEqual(b2.dependsOn, [a.id, c.id]);
  assert.equal(b2.history.find((e) => e.field === 'parent').to, a.id);
  assert.deepEqual(b2.history.find((e) => e.field === 'dependsOn').to, [a.id, c.id]);

  // b already depends on c, so c depending on b would close a loop and is dropped
  const c2 = store.updateTask(c.id, { dependsOn: b.key });
  assert.deepEqual(c2.dependsOn, []);
  const b3 = store.updateTask(b.id, { dependsOn: a.key });
  assert.deepEqual(b3.dependsOn, [a.id]);

  // closing b while a is not done warns; closing a clears the warning
  const closed = store.updateTask(b.id, { status: 'done' });
  assert.match(dependencyWarning(closed, store.listTasks()), /NT-1/);
  assert.equal(dependencyWarning(closed, store.listTasks()).includes('NT-3'), false);
  store.updateTask(a.id, { status: 'done' });
  assert.equal(dependencyWarning(store.getTask(b.id), store.listTasks()), '');

  // deleting a task clears references to it
  const d = store.createTask({ title: 'D', parent: b.key, dependsOn: `${a.key}, ${b.key}` });
  store.deleteTask(a.id);
  assert.equal(store.getTask(d.id).parent, b.id);
  assert.deepEqual(store.getTask(d.id).dependsOn, [b.id]);
  store.deleteTask(b.id);
  assert.equal(store.getTask(d.id).parent, '');
  assert.deepEqual(store.getTask(d.id).dependsOn, []);
});

test('duplicating a task makes a fresh todo copy without relations or checked items', () => {
  const { store } = tempStore();
  const parent = store.createTask({ title: 'Родитель' });
  const src = store.createTask({
    title: 'Исходная', description: 'текст', type: 'bug', priority: 'high', labels: 'a, b',
    due: '2026-12-31', assignee: 'Иван', checklist: '- [x] один\n- [ ] два', parent: parent.key,
  });
  store.updateTask(src.id, { status: 'done', comment: 'готово' });
  const copy = store.duplicateTask('NT-2');
  assert.equal(copy.key, 'NT-3');
  assert.equal(copy.title, 'Исходная (копия)');
  assert.equal(copy.status, 'todo');
  assert.equal(copy.type, 'bug');
  assert.equal(copy.priority, 'high');
  assert.equal(copy.assignee, 'Иван');
  assert.deepEqual(copy.labels, ['a', 'b']);
  assert.equal(copy.due, '2026-12-31');
  assert.equal(copy.parent, '');
  assert.deepEqual(copy.dependsOn, []);
  assert.equal(copy.archived, false);
  assert.deepEqual(copy.checklist.map((i) => [i.text, i.done]), [['один', false], ['два', false]]);
  assert.equal(copy.history.length, 1);
  assert.equal(copy.history[0].kind, 'created');
  assert.equal(store.listTasks().length, 3);
  assert.equal(store.listPins().length, 0);
  assert.throws(() => store.duplicateTask('NT-99'), /не найдена/);
});

test('archiving keeps the task with a timestamp and can be undone', () => {
  const { store } = tempStore();
  const task = store.createTask({ title: 'Архивная' });
  const archived = store.updateTask(task.id, { archived: true });
  assert.equal(archived.archived, true);
  assert.ok(archived.archivedAt);
  const event = archived.history.find((e) => e.field === 'archived');
  assert.equal(event.from, false);
  assert.equal(event.to, true);
  assert.equal(event.label, 'архив');
  const same = store.updateTask(task.id, { archived: true });
  assert.equal(same.history.length, archived.history.length);
  const restored = store.updateTask(task.id, { archived: false });
  assert.equal(restored.archived, false);
  assert.equal(restored.archivedAt, '');
});

test('bulk updates and deletes work on many tasks at once', () => {
  const { store } = tempStore();
  const a = store.createTask({ title: 'A' });
  const b = store.createTask({ title: 'B' });
  const c = store.createTask({ title: 'C' });
  store.addPin({ kind: 'task', refId: b.id });
  store.updateTask(c.id, { dependsOn: [b.id, a.id], parent: b.id });

  const updated = store.bulkUpdateTasks([a.id, b.key], { priority: 'highest', labels: 'срочно' });
  assert.deepEqual(updated.map((t) => t.priority), ['highest', 'highest']);
  assert.deepEqual(store.getTask(a.id).labels, ['срочно']);
  assert.equal(store.getTask(c.id).priority, 'medium');
  assert.deepEqual(store.bulkUpdateTasks(['nope'], { priority: 'low' }), []);
  const archived = store.bulkUpdateTasks([a.id, b.id], { archived: true });
  assert.equal(archived.every((t) => t.archived === true), true);

  const removed = store.bulkDeleteTasks([a.id, c.key]);
  assert.deepEqual(removed.map((t) => t.id).sort(), [a.id, c.id].sort());
  assert.deepEqual(store.listTasks().map((t) => t.id), [b.id]);
  assert.equal(store.listPins().length, 1, 'pin of b is kept');
  store.bulkDeleteTasks([b.id]);
  assert.equal(store.listPins().length, 0, 'pin is dropped with its task');
});

test('reordering assigns 1..N order and moves tasks between columns with history', () => {
  const { store } = tempStore();
  const a = store.createTask({ title: 'A' });
  const b = store.createTask({ title: 'B' });
  const c = store.createTask({ title: 'C' });
  const moved = store.reorderTasks([c.id, a.key, b.id, c.id, 'nope'], 'in_progress');
  assert.deepEqual(moved.map((t) => t.order), [1, 2, 3]);
  assert.ok(moved.every((t) => t.status === 'in_progress'));
  assert.equal(store.getTask(c.id).history.filter((e) => e.field === 'status').length, 1);
  assert.deepEqual(store.listTasks().map((t) => `${t.key}:${t.order}`).sort(), ['NT-1:2', 'NT-2:3', 'NT-3:1']);

  // pure reorder (same status) still persists and does not add history events
  const before = store.getTask(a.id).history.length;
  store.reorderTasks([b.id, a.id], 'in_progress');
  assert.equal(store.getTask(a.id).order, 2);
  assert.equal(store.getTask(b.id).order, 1);
  assert.equal(store.getTask(a.id).history.length, before);
  // order-only update through updateTask is persisted too
  store.updateTask(c.id, { order: 9 });
  assert.equal(createStore(store.dir).getTask(c.id).order, 9);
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

test('widgets: theme, font and text scale are normalized and clamped', () => {
  const { dir, store } = tempStore();
  const plain = store.createWidget({ title: 'Обычный' });
  assert.equal(plain.theme, '');
  assert.equal(plain.font, '');
  assert.equal(plain.scale, 1);

  const styled = store.createWidget({ title: 'Неон', theme: 'neon', font: 'mono', scale: 9 });
  assert.equal(styled.theme, 'neon');
  assert.equal(styled.font, 'mono');
  assert.equal(styled.scale, 1.5, 'scale clamps to 0.85..1.5');

  const patched = store.updateWidget(styled.id, { theme: 'glass', font: 'nonsense', scale: 0.2 });
  assert.equal(patched.theme, 'glass');
  assert.equal(patched.font, '', 'an unknown font clears instead of failing');
  assert.equal(patched.scale, 0.85);

  const direct = applyWidgetPatch(normalizeWidget({ theme: 'nonsense', font: 'serif', scale: '1.25' }), { scale: 1.33 });
  assert.equal(direct.widget.theme, '');
  assert.equal(direct.widget.font, 'serif');
  assert.equal(direct.widget.scale, 1.33);
  assert.equal(direct.changed, true);
  assert.equal(applyWidgetPatch(direct.widget, { scale: 1.33 }).changed, false, 'an unchanged patch is a no-op');

  const reopened = createStore(dir);
  assert.equal(reopened.getWidget(styled.id).theme, 'glass');
  assert.equal(reopened.getWidget(styled.id).scale, 0.85);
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

test('desktop pins: window size is clamped and autoH remembers a manual height', () => {
  const { dir, store } = tempStore();
  const widget = store.createWidget({ title: 'Стикер' });
  const w = store.addPin({ kind: 'widget', refId: widget.id });
  assert.equal(w.autoH, true);

  // addPin clamps to the allowed range (the companion and the drawer share it)
  const task = store.createTask({ title: 'Задача' });
  const tw = store.addPin({ kind: 'task', refId: task.id, w: 50, h: 9999, autoH: false });
  assert.equal(tw.w, 240);
  assert.equal(tw.h, 900);
  assert.equal(tw.autoH, false);

  // width keeps the auto height; height alone switches it off; autoH hands it back to content
  assert.equal(store.updatePin(w.id, { w: 420 }).autoH, true);
  const manual = store.updatePin(w.id, { h: 90, autoH: false });
  assert.equal(manual.w, 420);
  assert.equal(manual.h, 120);
  assert.equal(manual.autoH, false);
  assert.equal(store.updatePin(w.id, { w: 5000 }).w, 900);
  assert.equal(store.updatePin(w.id, { autoH: true }).autoH, true);

  const reopened = createStore(dir);
  assert.equal(reopened.listPins().find((p) => p.id === w.id).autoH, true);
  assert.equal(reopened.listPins().find((p) => p.id === tw.id).autoH, false);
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
