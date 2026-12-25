// node --test amadeus-notes/test/
// Pure (DOM-less) checks of the note widget format: parsing ```widget JSON blocks,
// applying clicks back into the note body, the agent guide and the companion markdown.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  WIDGET_TYPES,
  WIDGET_EXAMPLES,
  widgetSnippet,
  widgetExamplesPayload,
  widgetGuide,
} from '../lib/widget-examples.js';
import { applyWidgetAction, buildWidgetAction, summarizeBlocks } from '../lib/widget-action.js';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WidgetBox = require('../companion/renderer/widgetbox.js');
const {
  parseSpec,
  toWidgetSource,
  applyAction,
  applyActionToBody,
  findWidgetBlocks,
  widgetSources,
  hasWidgets,
  summarize,
  normalizeItems,
  normalizeBars,
  resolveAccent,
} = WidgetBox;

const fence = (spec) => '```widget\n' + JSON.stringify(spec, null, 2) + '\n```';
const progressSpec = {
  type: 'progress',
  title: 'Переезд',
  items: [
    { text: 'База', done: true },
    { text: 'Домены', done: false },
  ],
};
const checklistSpec = {
  type: 'checklist',
  title: 'Дом',
  items: [
    { text: 'Хлеб', done: false },
    { text: 'Кофе', done: true },
  ],
};

test('every widget example is a valid block of its declared type', () => {
  assert.deepEqual(WIDGET_TYPES, [
    'progress', 'checklist', 'counter', 'countdown', 'bars', 'stat', 'quote',
    'line', 'pie', 'gauge', 'heatmap', 'clock', 'table', 'links', 'image', 'video', 'audio', 'rating', 'steps',
    'document',
  ]);
  assert.equal(WIDGET_EXAMPLES.length, WIDGET_TYPES.length);
  assert.deepEqual(WIDGET_EXAMPLES.map((example) => example.type), WIDGET_TYPES);
  for (const example of WIDGET_EXAMPLES) {
    const parsed = parseSpec(widgetSnippet(example));
    assert.equal(parsed.error, '');
    assert.equal(parsed.spec.type, example.type);
    assert.equal(parseSpec(example.spec).spec.type, example.type);
  }
});

test('parseSpec explains broken input instead of throwing', () => {
  assert.equal(parseSpec('').spec, null);
  assert.match(parseSpec('').error, /Пустой/);
  assert.match(parseSpec('```widget\n\n```').error, /нет JSON/);
  assert.match(parseSpec('{oops').error, /^JSON:/);
  assert.match(parseSpec('[1, 2]').error, /JSON-объект/);
  assert.match(parseSpec('{"title": "без типа"}').error, /"type"/);
  const spec = { type: 'quote', text: 'Мысль' };
  assert.deepEqual(parseSpec(toWidgetSource(spec)).spec, spec);
});

test('finds widget fences among text, code blocks and other fences', () => {
  const body = [
    '# Виджет',
    '',
    '```js',
    'const type = "widget";',
    '```',
    '',
    fence(progressSpec),
    '',
    'Между виджетами.',
    '',
    fence({ type: 'bars', title: 'Часы', items: { Пн: 2, Вт: 4 } }),
    '',
    '```mermaid',
    'graph TD',
    '  A --> B',
    '```',
  ].join('\n');

  assert.equal(hasWidgets(body), true);
  assert.equal(hasWidgets('# Просто текст\n\n```js\nx\n```'), false);
  const blocks = findWidgetBlocks(body);
  assert.equal(blocks.length, 2);
  assert.deepEqual(blocks.map((block) => block.startLine), [6, 25]);
  assert.equal(widgetSources(body).length, 2);
  assert.match(widgetSources(body)[0], /^```widget\n\{/);

  const summary = summarize(body);
  assert.equal(summary.type, 'progress');
  assert.equal(summary.title, 'Переезд');
  assert.equal(summarize('просто текст'), null);
  assert.deepEqual(summarize('```widget\nnot json\n```'), { type: '', title: '' });
});

test('a toggle rewrites only its own block and keeps surrounding text', () => {
  const body = ['Заголовок', '', fence(progressSpec), '', 'Хвост', '', fence(checklistSpec)].join('\n');
  const result = applyActionToBody(body, 0, { type: 'toggle', index: 1 });
  assert.equal(result.changed, true);
  assert.ok(result.body.startsWith('Заголовок\n\n```widget\n'));
  assert.ok(result.body.endsWith('\n\nХвост\n\n' + fence(checklistSpec)));

  const blocks = widgetSources(result.body);
  assert.equal(blocks.length, 2);
  assert.equal(parseSpec(blocks[0]).spec.items[1].done, true);
  assert.equal(parseSpec(blocks[0]).spec.items[0].done, true);
  assert.equal(parseSpec(blocks[1]).spec.items[0].done, false, 'the other widget is untouched');
  assert.equal(parseSpec(blocks[1]).spec.items[1].done, true);
});

test('toggle also works for string items written as "[x] текст"', () => {
  const source = fence({ type: 'checklist', items: ['[x] готово', 'сделать'] });
  const toggled = applyAction(source, { type: 'toggle', index: 1 });
  assert.equal(parseSpec(toggled.source).spec.items[1], '[x] сделать');
  const back = applyAction(toggled.source, { type: 'toggle', index: 0 });
  assert.equal(parseSpec(back.source).spec.items[0], '[ ] готово');
});

test('counter +/- stays inside min/max and reports no-op changes', () => {
  const source = fence({ type: 'counter', value: 5, step: 2, min: 0, max: 6 });
  const up = applyAction(source, { type: 'inc', delta: 2 });
  assert.equal(up.changed, true);
  assert.equal(parseSpec(up.source).spec.value, 6);
  const capped = applyAction(up.source, { type: 'inc', delta: 2 });
  assert.equal(capped.changed, false);
  assert.equal(capped.source, up.source);
  const down = applyAction(up.source, { type: 'inc', delta: -2 });
  assert.equal(parseSpec(down.source).spec.value, 4);
  const floor = applyAction(fence({ type: 'counter', value: 1, min: 1 }), { type: 'inc', delta: -1 });
  assert.equal(floor.changed, false);
});

test('unknown actions, bad indices and broken JSON leave the body untouched', () => {
  const body = fence(progressSpec);
  assert.equal(applyActionToBody(body, 3, { type: 'toggle', index: 0 }).changed, false);
  assert.equal(applyActionToBody(body, -1, { type: 'toggle', index: 0 }).changed, false);
  assert.equal(applyActionToBody(body, 0, { type: 'toggle', index: 99 }).changed, false);
  assert.equal(applyActionToBody(body, 0, { type: 'explode' }).changed, false);
  assert.equal(applyActionToBody(body, 0, null).changed, false);

  const broken = 'А\n\n```widget\n{ "type": "progress", }\n```\n\nБ';
  const result = applyActionToBody(broken, 0, { type: 'toggle', index: 0 });
  assert.equal(result.changed, false);
  assert.equal(result.body, broken);
});

test('legacy shapes are normalized for rendering', () => {
  assert.deepEqual(normalizeItems(['[X] раз', 'два', { label: 'три', checked: true }]), [
    { text: 'раз', done: true },
    { text: 'два', done: false },
    { text: 'три', done: true },
  ]);
  assert.deepEqual(normalizeBars({ A: 2, B: '4' }), [
    { label: 'A', value: 2 },
    { label: 'B', value: 4 },
  ]);
  assert.deepEqual(normalizeBars([3, '5']), [
    { label: '1', value: 3 },
    { label: '2', value: 5 },
  ]);
  assert.deepEqual(normalizeBars(null), []);
});

test('display types normalize their data (pie, links, heatmap, steps)', () => {
  assert.deepEqual(WidgetBox.normalizePie({ A: 2, B: { value: '3', color: 'green' }, C: { value: 1, color: '#123456' } }), [
    { label: 'A', value: 2, color: '' },
    { label: 'B', value: 3, color: '#22c55e' },
    { label: 'C', value: 1, color: '#123456' },
  ]);
  assert.deepEqual(WidgetBox.normalizePie(null), []);

  assert.deepEqual(WidgetBox.normalizeLinks([
    { label: 'Док', url: 'https://example.com/docs', note: 'API' },
    'https://openai.com/',
    { label: 'Зло', url: 'javascript:alert(1)' },
    { label: 'Пусто', url: '   ' },
  ]), [
    { label: 'Док', url: 'https://example.com/docs', note: 'API' },
    { label: 'https://openai.com/', url: 'https://openai.com/', note: '' },
  ]);

  const hm = WidgetBox.normalizeHeatmap({ weeks: 4, to: '2026-12-20', items: [{ date: '2026-12-20', value: 4 }, { date: '2026-12-19', value: 2 }] });
  assert.equal(hm.weeks, 4);
  assert.equal(hm.max, 4);
  assert.equal(hm.cells.length, 28);
  assert.equal(hm.cells[hm.cells.length - 1].date, '2026-12-20');
  assert.equal(hm.cells[hm.cells.length - 1].level, 4);
  assert.equal(hm.cells[hm.cells.length - 2].level, 2);
  assert.equal(hm.cells[0].level, 0);
  assert.equal(WidgetBox.normalizeHeatmap({ weeks: 1 }).weeks, 4, 'weeks are clamped to 4..26');

  assert.deepEqual(WidgetBox.normalizeSteps({ items: [
    { text: 'Собрать', status: 'done' },
    { text: 'Проверить', status: 'active' },
    { text: 'Отключить' },
  ] }), [
    { text: 'Собрать', status: 'done' },
    { text: 'Проверить', status: 'active' },
    { text: 'Отключить', status: 'todo' },
  ]);
  assert.deepEqual(WidgetBox.normalizeSteps({ items: ['[x] раз', 'два', 'три'], active: 1 }), [
    { text: 'раз', status: 'done' },
    { text: 'два', status: 'active' },
    { text: 'три', status: 'todo' },
  ]);
});

test('video links become embed URLs and unsafe sources are rejected', () => {
  const nv = (spec) => WidgetBox.normalizeVideo(spec);
  assert.deepEqual(nv({ url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }), {
    mode: 'embed', src: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0', provider: 'youtube', start: 0,
  });
  assert.equal(nv({ url: 'https://youtu.be/dQw4w9WgXcQ?t=10' }).src, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');
  assert.equal(nv({ url: 'https://www.youtube.com/shorts/dQw4w9WgXcQ' }).provider, 'youtube');
  assert.equal(nv({ url: 'https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=abc' }).src, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');
  assert.equal(nv({ url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', start: 42 }).src, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&start=42');
  assert.deepEqual(nv({ url: 'https://vimeo.com/123456789' }), {
    mode: 'embed', src: 'https://player.vimeo.com/video/123456789', provider: 'vimeo', start: 0,
  });
  assert.equal(nv({ url: 'https://rutube.ru/video/0123456789abcdef0123456789abcdef/' }).src, 'https://rutube.ru/play/embed/0123456789abcdef0123456789abcdef/');
  assert.equal(nv({ url: 'https://vk.com/video-22822305_456239017' }).src, 'https://vk.com/video_ext.php?oid=-22822305&id=456239017&hd=2');
  assert.equal(nv({ url: 'https://vkvideo.ru/video-22822305_456239017' }).provider, 'vk');
  assert.equal(nv({ url: 'https://ok.ru/video/1234567890' }).src, 'https://ok.ru/videoembed/1234567890');
  assert.equal(nv({ url: 'https://dzen.ru/video/watch/abcdef123' }).src, 'https://dzen.ru/embed/abcdef123');

  // a direct file plays in <video>; an explicit "file" flag forces file mode
  assert.deepEqual(nv({ url: 'https://cdn.example.com/clip.webm?token=1' }), {
    mode: 'file', src: 'https://cdn.example.com/clip.webm?token=1', provider: 'file', start: 0,
  });
  assert.equal(nv({ url: 'https://cdn.example.com/stream', file: true }).mode, 'file');

  // explicit embed only for whitelisted hosts
  assert.equal(nv({ embed: 'https://player.vimeo.com/video/123456' }).mode, 'embed');
  assert.equal(nv({ embed: 'https://www.youtube.com/embed/dQw4w9WgXcQ' }).provider, 'embed');
  assert.equal(nv({ embed: 'https://evil.example.com/embed/x' }).mode, '', 'foreign iframe hosts are rejected');
  assert.equal(nv({ embed: 'https://youtube.com.evil.example/embed/x' }).mode, '');
  assert.equal(nv({ embed: 'javascript:alert(1)' }).mode, '');

  // javascript:, ftp and unknown pages never produce a player
  assert.equal(nv({ url: 'javascript:alert(1)' }).mode, '');
  assert.equal(nv({ url: 'ftp://example.com/a.mp4' }).mode, '');
  assert.equal(nv({ url: 'https://example.com/not-a-video-page' }).mode, '');
  assert.equal(nv({ url: 'https://www.youtube.com/' }).mode, '');
  assert.equal(nv(null).mode, '');
});

test('audio tracks normalize from a single url or a playlist', () => {
  const na = (spec) => WidgetBox.normalizeAudio(spec);
  assert.deepEqual(na({ title: 'Трек', url: 'https://example.com/a.mp3', artist: 'Я', cover: 'https://example.com/c.jpg' }), [
    { src: 'https://example.com/a.mp3', title: 'Трек', artist: 'Я', cover: 'https://example.com/c.jpg' },
  ]);
  assert.deepEqual(na({
    items: [
      { title: 'Один', artist: 'A', url: 'https://example.com/1.mp3' },
      'https://example.com/2.ogg',
      { url: 'javascript:alert(1)', title: 'Зло' },
      { url: 'ftp://example.com/3.mp3' },
      { url: 'data:audio/mpeg;base64,AAAA', title: 'Данные', cover: 'javascript:x' },
    ],
  }), [
    { src: 'https://example.com/1.mp3', title: 'Один', artist: 'A', cover: '' },
    { src: 'https://example.com/2.ogg', title: 'Трек 2', artist: '', cover: '' },
    { src: 'data:audio/mpeg;base64,AAAA', title: 'Данные', artist: '', cover: '' },
  ]);
  assert.deepEqual(na({ tracks: [{ src: 'https://example.com/x.mp3', label: 'X' }] }), [
    { src: 'https://example.com/x.mp3', title: 'X', artist: '', cover: '' },
  ]);
  assert.deepEqual(na({ url: 'javascript:alert(1)' }), []);
  assert.deepEqual(na(null), []);
});

test('media refs: local: names, file paths and per-host resolution', () => {
  const nv = (spec) => WidgetBox.normalizeVideo(spec);
  assert.deepEqual(nv({ url: 'local:клип.mp4' }), { mode: 'file', src: 'local:клип.mp4', provider: 'local', start: 0 });
  assert.equal(nv({ url: 'local:../secret.mp4' }).mode, '');
  assert.equal(nv({ url: 'local:a/b.mp4' }).mode, '');
  assert.equal(nv({ url: 'local:.hidden.mp4' }).mode, '');
  assert.deepEqual(nv({ url: 'C:\\video\\clip.mp4' }), { mode: 'file', src: 'C:\\video\\clip.mp4', provider: 'path', start: 0 });
  assert.equal(nv({ url: 'file:///C:/video/clip.mp4' }).provider, 'path');
  assert.equal(nv({ url: '\\\\srv\\share\\clip.mp4' }).provider, 'path');

  const na = (spec) => WidgetBox.normalizeAudio(spec);
  assert.deepEqual(na({ url: 'local:song.mp3', title: 'Песня' }), [
    { src: 'local:song.mp3', title: 'Песня', artist: '', cover: '' },
  ]);
  assert.deepEqual(na({
    items: [
      { url: 'local:1.mp3' },
      { url: 'D:\\music\\2.ogg', cover: 'local:cover.png' },
    ],
  }), [
    { src: 'local:1.mp3', title: 'Трек 1', artist: '', cover: '' },
    { src: 'D:\\music\\2.ogg', title: 'Трек 2', artist: '', cover: 'local:cover.png' },
  ]);
  assert.deepEqual(na({ url: 'local:..\\x.mp3' }), []);

  // DSH page: local:<name> is served same-origin; raw paths are desktop-window only there.
  assert.deepEqual(WidgetBox.resolveMedia('local:клип 1.mp4', {}), {
    url: '/amadeus-notes/media/' + encodeURIComponent('клип 1.mp4'), state: 'ok',
  });
  assert.deepEqual(WidgetBox.resolveMedia('C:\\video\\clip.mp4', {}), { url: '', state: 'companion' });
  assert.deepEqual(WidgetBox.resolveMedia('local:../x.mp4', {}), { url: '', state: 'bad' });
  assert.deepEqual(WidgetBox.resolveMedia('javascript:alert(1)', {}), { url: '', state: 'bad' });

  // Desktop window: its own file:// media folder plus raw local paths.
  const desktop = { media: { base: 'file:///C:/dsh/storages/amadeus-notes/media/', files: true } };
  assert.deepEqual(WidgetBox.resolveMedia('local:клип.mp4', desktop), {
    url: 'file:///C:/dsh/storages/amadeus-notes/media/' + encodeURIComponent('клип.mp4'), state: 'ok',
  });
  assert.deepEqual(WidgetBox.resolveMedia('C:\\video\\clip.mp4', desktop), { url: 'file:///C:/video/clip.mp4', state: 'ok' });
  assert.deepEqual(WidgetBox.resolveMedia('D:\\мои файлы\\a.mp4', desktop), {
    url: 'file:///D:/' + encodeURIComponent('мои файлы') + '/a.mp4', state: 'ok',
  });

  assert.equal(WidgetBox.toFileUrl('file:///C:/a b/x.mp4'), 'file:///C:/a%20b/x.mp4');
  assert.equal(WidgetBox.toFileUrl('\\\\srv\\share\\x.mp4'), 'file://srv/share/x.mp4');
  assert.equal(WidgetBox.toFileUrl('nope'), '');
  assert.equal(WidgetBox.localMediaName('local:a b.mp3'), 'a b.mp3');
});

test('documents: file kinds, limits and normalizing the document widget spec', () => {
  const kind = (url) => WidgetBox.documentKindOf(url);
  assert.equal(kind('local:notes.md'), 'markdown');
  assert.equal(kind('local:README.MARKDOWN'), 'markdown');
  assert.equal(kind('local:flow.mmd'), 'mermaid');
  assert.equal(kind('local:flow.mermaid'), 'mermaid');
  assert.equal(kind('local:pic.svg'), 'image');
  assert.equal(kind('local:photo.jpg'), 'image');
  assert.equal(kind('local:diagram.png?v=2'), 'image');
  assert.equal(kind('local:app.log'), 'code');
  assert.equal(kind('local:data.json'), 'code');
  assert.equal(kind('local:script.py'), 'code');
  assert.equal(kind('local:doc.pdf'), 'pdf');
  assert.equal(kind('local:archive.zip'), 'file');
  assert.equal(kind('local:noext'), 'file');
  assert.equal(kind('https://example.com/notes.md'), 'markdown');
  assert.equal(kind('https://example.com/file.pdf#page=2'), 'pdf');
  assert.equal(kind('data:image/png;base64,AAAA'), 'image');
  assert.equal(WidgetBox.documentExtension('local:a.tar.gz'), 'gz');

  const nd = (spec) => WidgetBox.normalizeDocument(spec);
  assert.deepEqual(nd({ url: 'local:notes.md' }), {
    url: 'local:notes.md',
    kind: 'markdown',
    maxHeight: 420,
    source: { kind: 'local', name: 'notes.md', src: 'local:notes.md' },
  });
  assert.equal(nd({ src: 'https://example.com/flow.mmd', maxHeight: 9999 }).kind, 'mermaid');
  assert.equal(nd({ src: 'https://example.com/flow.mmd', maxHeight: 9999 }).maxHeight, 2000);
  assert.equal(nd({ url: 'local:notes.md', maxHeight: 10 }).maxHeight, 120);
  assert.equal(nd({ url: 'javascript:alert(1)' }).url, '');
  assert.equal(nd({ url: 'local:../secret.md' }).url, '');
  assert.equal(nd({}).url, '');
  assert.equal(nd(null).kind, '');
  assert.deepEqual(nd({ url: 'data:image/png;base64,AAAA' }), {
    url: 'data:image/png;base64,AAAA', kind: 'image', maxHeight: 420,
  });
});

test('widgets_action finds blocks inside a Markdown document among mermaid fences', () => {
  const body = [
    '# Заметки',
    '',
    '```mermaid',
    'graph TD',
    '  A --> B',
    '```',
    '',
    '```widget',
    JSON.stringify({ type: 'checklist', title: 'Дела', items: [{ text: 'Раз', done: false }] }, null, 2),
    '```',
    '',
    '```widget',
    JSON.stringify({ type: 'counter', title: 'Счёт', value: 1 }, null, 2),
    '```',
  ].join('\n');
  assert.deepEqual(summarizeBlocks(WidgetBox, body).map((b) => b.type), ['checklist', 'counter']);
  const res = applyWidgetAction(WidgetBox, body, 1, { type: 'inc', delta: 2 });
  assert.equal(res.ok, true);
  assert.equal(parseSpec(widgetSources(res.body)[1]).spec.value, 3);
  assert.ok(res.body.includes('graph TD'), 'mermaid source must stay untouched');
  const bad = applyWidgetAction(WidgetBox, body, 5, { type: 'inc', delta: 1 });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /Блок 5 не найден/);
  assert.equal(bad.blocks.length, 2);
});

test('rating "set" action writes the value and clamps to min/max', () => {
  const source = fence({ type: 'rating', value: 2, max: 5 });
  const set = applyAction(source, { type: 'set', value: 4 });
  assert.equal(set.changed, true);
  assert.equal(parseSpec(set.source).spec.value, 4);
  assert.equal(parseSpec(applyAction(source, { type: 'set', value: 99 }).source).spec.value, 5);
  assert.equal(parseSpec(applyAction(source, { type: 'set', value: -3 }).source).spec.value, 0);
  assert.equal(applyAction(source, { type: 'set', value: 2 }).changed, false);
  const body = ['# Оценка', '', source].join('\n');
  const result = applyActionToBody(body, 0, { type: 'set', value: 3 });
  assert.equal(result.changed, true);
  assert.ok(result.body.startsWith('# Оценка\n\n```widget\n'));
  assert.equal(parseSpec(widgetSources(result.body)[0]).spec.value, 3);
});

test('accents fall back from the widget to the note color', () => {
  assert.equal(resolveAccent({ accent: 'green' }, { accent: '#123456' }), '#22c55e');
  assert.equal(resolveAccent({ accent: '#ABCDEF' }, { accent: '#123456' }), '#ABCDEF');
  assert.equal(resolveAccent({ accent: 'rainbow' }, { accent: '#123456' }), '#123456');
  assert.equal(resolveAccent({}, {}), '#4d6bfe');
  assert.equal(resolveAccent(null, null), '#4d6bfe');
});

test('block style: whitelisted knobs are normalized, clamped and bad values dropped', () => {
  const empty = { accent: '', font: '', scale: null, surface: '', radius: null, align: '' };
  assert.deepEqual(WidgetBox.normalizeBlockStyle({}), empty);
  assert.deepEqual(WidgetBox.normalizeBlockStyle(null), empty);
  assert.deepEqual(WidgetBox.normalizeBlockStyle({ style: 'neon' }), empty);
  assert.deepEqual(WidgetBox.normalizeBlockStyle({ style: ['neon'] }), empty);

  assert.deepEqual(WidgetBox.normalizeBlockStyle({
    style: { accent: 'green', font: 'MONO', scale: 1.2, surface: 'Glass', radius: 18, align: 'center' },
  }), { accent: 'green', font: 'mono', scale: 1.2, surface: 'glass', radius: 18, align: 'center' });

  // unknown / hostile values are ignored instead of reaching CSS
  assert.deepEqual(WidgetBox.normalizeBlockStyle({
    style: { accent: 'rainbow', font: 'comic", background:url(x)', scale: 'big', surface: 'metal', radius: 'huge', align: 'justify' },
  }), empty);
  assert.deepEqual(WidgetBox.normalizeBlockStyle({
    style: { accent: 'url(javascript:alert(1))', font: 'sans;display:none' },
  }), empty);

  // clamping
  assert.equal(WidgetBox.normalizeBlockStyle({ style: { scale: 9 } }).scale, 1.5);
  assert.equal(WidgetBox.normalizeBlockStyle({ style: { scale: 0.1 } }).scale, 0.85);
  assert.equal(WidgetBox.normalizeBlockStyle({ style: { scale: '1.234' } }).scale, 1.23);
  assert.equal(WidgetBox.normalizeBlockStyle({ style: { radius: -10 } }).radius, 0);
  assert.equal(WidgetBox.normalizeBlockStyle({ style: { radius: 99 } }).radius, 28);
  assert.equal(WidgetBox.normalizeBlockStyle({ style: { radius: 12.6 } }).radius, 13);
  assert.equal(WidgetBox.normalizeBlockStyle({ style: { accent: '#ABCDEF' } }).accent, '#ABCDEF');

  // style.accent overrides the legacy top-level accent and the widget colour
  assert.equal(resolveAccent({ accent: 'green', style: { accent: 'rose' } }, { accent: '#123456' }), '#f43f5e');
  assert.equal(resolveAccent({ accent: 'green', style: { accent: '#ABCDEF' } }, { accent: '#123456' }), '#ABCDEF');
  assert.equal(resolveAccent({ accent: 'green', style: { accent: 'rainbow' } }, { accent: '#123456' }), '#22c55e');
  assert.equal(resolveAccent({ style: { accent: 'cyan' } }, {}), '#06b6d4');
});

test('widget themes are presets of surface, font and radius', () => {
  assert.deepEqual(Object.keys(WidgetBox.THEMES).sort(), ['default', 'glass', 'minimal', 'neon', 'terminal']);
  assert.deepEqual(WidgetBox.themeOf('terminal'), { name: 'terminal', surface: 'plain', font: 'mono', radius: 10 });
  assert.deepEqual(WidgetBox.themeOf('Glass'), { name: 'glass', surface: 'glass', font: 'sans', radius: 18 });
  assert.deepEqual(WidgetBox.themeOf('neon'), { name: 'neon', surface: 'neon', font: 'sans', radius: 16 });
  assert.deepEqual(WidgetBox.themeOf('minimal'), { name: 'minimal', surface: 'plain', font: 'sans', radius: 12 });
  assert.deepEqual(WidgetBox.themeOf('nonsense'), { name: 'default', surface: 'default', font: 'sans', radius: 16 });
  assert.deepEqual(WidgetBox.themeOf(''), { name: 'default', surface: 'default', font: 'sans', radius: 16 });
  assert.deepEqual(WidgetBox.themeOf(null), { name: 'default', surface: 'default', font: 'sans', radius: 16 });
});

test('the agent guide documents every type with a ready example', () => {
  const full = widgetGuide();
  assert.match(full, /widgets_guide|```widget/);
  assert.match(full, /widgets_action/);
  assert.match(full, /"style"/, 'guide documents the per-block style');
  assert.match(full, /"surface": "neon"/);
  assert.match(full, /Оформление виджета целиком/);
  for (const type of WIDGET_TYPES) {
    assert.ok(full.includes('"type": "' + type + '"'), 'guide has an example for ' + type);
  }
  const counterOnly = widgetGuide('counter');
  assert.ok(counterOnly.includes('"type": "counter"'));
  assert.ok(!counterOnly.includes('"type": "quote"'));
  assert.match(widgetGuide('nope'), /Неизвестный тип/);

  const payload = widgetExamplesPayload();
  assert.equal(payload.length, WIDGET_TYPES.length);
  for (const example of payload) {
    assert.equal(parseSpec(example.snippet).error, '');
    assert.ok(example.name && example.hint);
  }
});

test('desktop markdown turns widget fences into placeholders and can show widgets only', () => {
  const source = fs.readFileSync(path.join(__dirname, '../companion/renderer/md.js'), 'utf8');
  const sandbox = { window: {}, setTimeout, clearTimeout, Promise };
  sandbox.window = sandbox;
  vm.runInNewContext(source, sandbox, { timeout: 3000 });

  const body = ['# Виджет', '', 'Текст абзаца.', '', fence(progressSpec), '', 'Хвост.', '', fence(checklistSpec)].join('\n');

  const html = sandbox.AmadeusMd.render(body);
  assert.match(html, /<h1>Виджет<\/h1>/);
  assert.match(html, /<p>Текст абзаца\.<\/p>/);
  assert.equal((html.match(/class="md-widget"/g) || []).length, 2);
  assert.ok(html.includes('&quot;type&quot;'), 'JSON is HTML-escaped inside data-src');

  const placeholders = (text) => text.match(/class="md-widget"/g) || [];
  const widgetsOnly = sandbox.AmadeusMd.renderWidgets(body);
  assert.equal(placeholders(widgetsOnly).length, 2);
  assert.ok(!widgetsOnly.includes('Виджет'));
  assert.ok(!widgetsOnly.includes('Текст абзаца'));
  assert.ok(!widgetsOnly.includes('md-mermaid'));

  assert.equal(sandbox.AmadeusMd.hasWidgets(body), true);
  assert.equal(sandbox.AmadeusMd.hasWidgets('# Просто текст\n\n```js\nx\n```'), false);
  assert.equal(sandbox.AmadeusMd.hasWidgets(''), false);
});

test('widgets_action: buildWidgetAction validates toggle, inc and set arguments', () => {
  assert.deepEqual(buildWidgetAction({ action: 'toggle', index: 2 }), { action: { type: 'toggle', index: 2 } });
  assert.deepEqual(buildWidgetAction({ action: 'inc', delta: -3 }), { action: { type: 'inc', delta: -3 } });
  assert.deepEqual(buildWidgetAction({ action: 'SET', value: '4' }), { action: { type: 'set', value: 4 } });

  assert.match(buildWidgetAction({ action: 'toggle' }).error, /index/);
  assert.match(buildWidgetAction({ action: 'toggle', index: -1 }).error, /index/);
  assert.match(buildWidgetAction({ action: 'toggle', index: 1.5 }).error, /index/);
  assert.match(buildWidgetAction({ action: 'inc' }).error, /delta/);
  assert.match(buildWidgetAction({ action: 'inc', delta: 0 }).error, /delta/);
  assert.match(buildWidgetAction({ action: 'inc', delta: 'abc' }).error, /delta/);
  assert.match(buildWidgetAction({ action: 'set' }).error, /value/);
  assert.match(buildWidgetAction({ action: 'set', value: 'abc' }).error, /value/);
  assert.match(buildWidgetAction({ action: 'explode' }).error, /toggle, inc, set/);
  assert.match(buildWidgetAction({}).error, /toggle, inc, set/);
});

test('widgets_action: applyWidgetAction clicks one block and keeps the rest of the body', () => {
  const counter = { type: 'counter', title: 'Чашки', value: 3, min: 0, max: 5 };
  const rating = { type: 'rating', title: 'Оценка', value: 2, max: 5 };
  const body = ['# План', '', fence(checklistSpec), '', 'Текст между блоками.', '', fence(counter), '', fence(rating)].join('\n');

  assert.deepEqual(summarizeBlocks(WidgetBox, body), [
    { index: 0, type: 'checklist', title: 'Дом' },
    { index: 1, type: 'counter', title: 'Чашки' },
    { index: 2, type: 'rating', title: 'Оценка' },
  ]);

  // toggle block 0: item 0 turns done, item 1 stays as it was, text around is intact
  const toggled = applyWidgetAction(WidgetBox, body, 0, { type: 'toggle', index: 0 });
  assert.equal(toggled.ok, true);
  assert.equal(toggled.block, 0);
  assert.ok(toggled.body.startsWith('# План\n\n```widget\n'));
  assert.ok(toggled.body.includes('Текст между блоками.'));
  const afterToggle = widgetSources(toggled.body).map((source) => parseSpec(source).spec);
  assert.equal(afterToggle[0].items[0].done, true);
  assert.equal(afterToggle[0].items[1].done, true);
  assert.deepEqual(afterToggle[1], counter);
  assert.deepEqual(afterToggle[2], rating);

  // inc block 1: +2 clamps to max 5
  const inc = applyWidgetAction(WidgetBox, toggled.body, 1, { type: 'inc', delta: 2 });
  assert.equal(inc.ok, true);
  assert.equal(parseSpec(widgetSources(inc.body)[1]).spec.value, 5);

  // set block 2: rating clamps to 5, default block is the first one
  const set = applyWidgetAction(WidgetBox, inc.body, 2, { type: 'set', value: 9 });
  assert.equal(set.ok, true);
  assert.equal(parseSpec(widgetSources(set.body)[2]).spec.value, 5);
  const first = applyWidgetAction(WidgetBox, body, undefined, { type: 'toggle', index: 1 });
  assert.equal(first.block, 0);
  assert.equal(parseSpec(widgetSources(first.body)[0]).spec.items[1].done, false);
});

test('widgets_action: applyWidgetAction reports missing blocks and actions that change nothing', () => {
  const body = ['Только текст.', '', fence(checklistSpec), '', fence({ type: 'counter', value: 1 })].join('\n');

  const empty = applyWidgetAction(WidgetBox, '# Без блоков', undefined, { type: 'toggle', index: 0 });
  assert.equal(empty.ok, false);
  assert.match(empty.error, /нет блоков/);

  const missing = applyWidgetAction(WidgetBox, body, 7, { type: 'toggle', index: 0 });
  assert.equal(missing.ok, false);
  assert.match(missing.error, /Блок 7 не найден/);
  assert.equal(missing.blocks.length, 2);
  assert.equal(missing.blocks[1].type, 'counter');

  const outOfRange = applyWidgetAction(WidgetBox, body, 0, { type: 'toggle', index: 99 });
  assert.equal(outOfRange.ok, false);
  assert.match(outOfRange.error, /не изменился/);
  assert.equal(outOfRange.blocks[0].title, 'Дом');

  const noChange = applyWidgetAction(WidgetBox, body, 1, { type: 'set', value: 1 });
  assert.equal(noChange.ok, false);
  assert.equal(applyWidgetAction(WidgetBox, body, -1, { type: 'toggle', index: 0 }).ok, false);
});
