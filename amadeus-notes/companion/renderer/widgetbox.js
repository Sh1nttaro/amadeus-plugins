// amadeus-notes widget box: turns a ```widget fenced block inside a note into a
// small interactive visual (progress, checklist, counter, countdown, bars, stat,
// quote). One renderer for both places a note is shown: the live field in DSH
// (served at /amadeus-notes/assets/widgetbox.js) and the desktop companion.
//
// The block itself is plain JSON in the note body, so the agent and the live
// field edit the very same text:
//
//   ```widget
//   { "type": "progress", "title": "Переезд", "items": [ { "text": "База", "done": true } ] }
//   ```
//
// Pure helpers (parseSpec, applyAction, applyActionToBody, …) work in Node too
// and are covered by test/widget-box.test.mjs. DOM views are created only when a
// document is present.
(function (global) {
  'use strict';

  var TYPES = ['progress', 'checklist', 'counter', 'countdown', 'bars', 'stat', 'quote'];
  var ACCENTS = { violet: '#8b5cf6', blue: '#3b82f6', cyan: '#06b6d4', green: '#22c55e', amber: '#f59e0b', rose: '#f43f5e' };
  var DEFAULT_ACCENT = '#4d6bfe';

  // ---------------------------------------------------------------- pure helpers
  function parseSpec(source) {
    // An already parsed spec object is accepted as is (examples, tests, callers).
    if (source && typeof source === 'object' && !Array.isArray(source)) {
      if (typeof source.type !== 'string' || !source.type) {
        return { spec: null, error: 'Не указан "type". Доступно: ' + TYPES.join(', ') };
      }
      return { spec: source, error: '' };
    }
    var text = String(source == null ? '' : source).replace(/\r\n/g, '\n').trim();
    if (!text) return { spec: null, error: 'Пустой блок виджета' };
    if (/^```/.test(text)) {
      var lines = text.split('\n');
      var body = [];
      var started = false;
      for (var i = 0; i < lines.length; i += 1) {
        var line = lines[i];
        if (!started) {
          if (/^```/.test(line.trim())) started = true;
          else body.push(line);
        } else if (/^```\s*$/.test(line.trim())) {
          break;
        } else {
          body.push(line);
        }
      }
      text = body.join('\n').trim();
    }
    if (!text) return { spec: null, error: 'В блоке ```widget нет JSON' };
    var spec;
    try {
      spec = JSON.parse(text);
    } catch (e) {
      return { spec: null, error: 'JSON: ' + String((e && e.message) || e) };
    }
    if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
      return { spec: null, error: 'Ожидается JSON-объект вида { "type": "progress", … }' };
    }
    if (typeof spec.type !== 'string' || !spec.type) {
      return { spec: null, error: 'Не указан "type". Доступно: ' + TYPES.join(', ') };
    }
    return { spec: spec, error: '' };
  }

  function toWidgetSource(spec) {
    return '```widget\n' + JSON.stringify(spec, null, 2) + '\n```';
  }

  function sourceFromLines(code) { return '```widget\n' + code + '\n```'; }

  /** Finds every ```widget fence in a note body, in order, with raw source kept as written. */
  function findWidgetBlocks(body) {
    var lines = String(body || '').replace(/\r\n/g, '\n').split('\n');
    var blocks = [];
    var i = 0;
    while (i < lines.length) {
      var trimmed = lines[i].trim();
      if (/^```/.test(trimmed)) {
        var lang = (trimmed.match(/^```\s*([\w+#.-]*)/) || [])[1] || '';
        var startLine = i;
        var code = [];
        i += 1;
        while (i < lines.length && !/^```/.test(lines[i].trim())) { code.push(lines[i]); i += 1; }
        if (i < lines.length) i += 1;
        if (lang.toLowerCase() === 'widget') {
          blocks.push({ startLine: startLine, endLine: i, source: sourceFromLines(code.join('\n')) });
        }
        continue;
      }
      i += 1;
    }
    return blocks;
  }

  /** Widget block sources in order (raw, as written in the note). */
  function widgetSources(body) {
    return findWidgetBlocks(body).map(function (block) { return block.source; });
  }

  function hasWidgets(body) {
    return /^```\s*widget\b/im.test(String(body || ''));
  }

  function normalizeItems(items) {
    if (!Array.isArray(items)) return [];
    return items.map(function (item) {
      if (typeof item === 'string') {
        var m = item.match(/^\s*\[([ xX])\]\s*(.*)$/);
        if (m) return { text: m[2], done: m[1].toLowerCase() === 'x' };
        return { text: item.trim(), done: false };
      }
      if (item && typeof item === 'object') {
        var text = item.text != null ? item.text : item.label != null ? item.label : '';
        return { text: String(text), done: item.done === true || item.checked === true };
      }
      return { text: String(item == null ? '' : item), done: false };
    });
  }

  function normalizeBars(items) {
    if (Array.isArray(items)) {
      return items.map(function (item, index) {
        if (item && typeof item === 'object') {
          var label = item.label != null ? item.label : item.name != null ? item.name : '';
          return { label: String(label), value: Number(item.value) || 0 };
        }
        return { label: String(index + 1), value: Number(item) || 0 };
      });
    }
    if (items && typeof items === 'object') {
      return Object.keys(items).map(function (key) { return { label: key, value: Number(items[key]) || 0 }; });
    }
    return [];
  }

  function ratioOf(items) {
    var total = items.length;
    var done = 0;
    for (var i = 0; i < total; i += 1) if (items[i].done) done += 1;
    return { total: total, done: done, ratio: total ? done / total : 0 };
  }

  function resolveAccent(spec, opts) {
    var raw = spec && spec.accent;
    if (typeof raw === 'string') {
      if (ACCENTS[raw]) return ACCENTS[raw];
      if (/^#[0-9a-fA-F]{3,8}$/.test(raw)) return raw;
    }
    return (opts && opts.accent) || DEFAULT_ACCENT;
  }

  function summarize(body) {
    var blocks = widgetSources(body);
    if (!blocks.length) return null;
    for (var i = 0; i < blocks.length; i += 1) {
      var parsed = parseSpec(blocks[i]);
      if (parsed.spec) {
        var title = parsed.spec.title != null ? parsed.spec.title : parsed.spec.label != null ? parsed.spec.label : '';
        return { type: parsed.spec.type, title: String(title) };
      }
    }
    return { type: '', title: '' };
  }

  /**
   * Applies a widget action ({ type: 'toggle', index } or { type: 'inc', delta })
   * to one fenced block and returns the rewritten block text.
   */
  function applyAction(source, action) {
    var parsed = parseSpec(source);
    if (!parsed.spec || !action || typeof action !== 'object') return { changed: false, source: source };
    var spec = parsed.spec;
    var changed = false;

    if (action.type === 'toggle') {
      var index = Number(action.index);
      if (Array.isArray(spec.items) && Number.isInteger(index) && index >= 0 && index < spec.items.length) {
        var item = spec.items[index];
        if (typeof item === 'string') {
          var m = item.match(/^\s*\[([ xX])\]\s*(.*)$/);
          if (m) spec.items[index] = '[' + (m[1].toLowerCase() === 'x' ? ' ' : 'x') + '] ' + m[2];
          else spec.items[index] = '[x] ' + item;
          changed = true;
        } else if (item && typeof item === 'object') {
          var was = item.done === true || item.checked === true;
          item.done = !was;
          if (item.checked !== undefined) delete item.checked;
          changed = true;
        }
      }
    } else if (action.type === 'inc') {
      var delta = Number(action.delta);
      if (Number.isFinite(delta) && delta !== 0) {
        var cur = Number(spec.value);
        if (!Number.isFinite(cur)) cur = 0;
        var next = cur + delta;
        if (Number.isFinite(Number(spec.min))) next = Math.max(Number(spec.min), next);
        if (Number.isFinite(Number(spec.max))) next = Math.min(Number(spec.max), next);
        next = Math.round(next * 1e6) / 1e6;
        if (next !== cur) { spec.value = next; changed = true; }
      }
    }

    if (!changed) return { changed: false, source: source };
    return { changed: true, source: toWidgetSource(spec) };
  }

  /** Applies an action to the N-th ```widget block of a note body. */
  function applyActionToBody(body, blockIndex, action) {
    var text = String(body || '').replace(/\r\n/g, '\n');
    var blocks = findWidgetBlocks(text);
    if (!Number.isInteger(blockIndex) || blockIndex < 0 || blockIndex >= blocks.length) return { changed: false, body: body };
    var block = blocks[blockIndex];
    var result = applyAction(block.source, action);
    if (!result.changed) return { changed: false, body: body };
    var lines = text.split('\n');
    var next = lines.slice(0, block.startLine).concat(result.source.split('\n'), lines.slice(block.endLine));
    return { changed: true, body: next.join('\n') };
  }

  // ---------------------------------------------------------------- dom helpers
  function hasDom() { return typeof document !== 'undefined' && !!document.createElement; }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null && text !== '') node.textContent = String(text);
    return node;
  }

  function svgEl(tag, attrs) {
    var node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) { node.setAttribute(key, String(attrs[key])); });
    }
    return node;
  }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function prefersReduced() {
    try { return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }

  function raf(fn) {
    if (typeof global.requestAnimationFrame === 'function') return global.requestAnimationFrame(fn);
    return setTimeout(fn, 16);
  }

  function fmtNum(value) {
    var n = Number(value);
    if (!Number.isFinite(n)) return String(value == null ? '' : value);
    var parts = String(Math.round(n * 1000) / 1000).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return parts.join(',');
  }

  // Timer-driven (not requestAnimationFrame) so the count-up also finishes in a
  // hidden/background window where frames are throttled.
  function animateNumber(node, from, to, state, done) {
    if (!Number.isFinite(from)) from = 0;
    if (!Number.isFinite(to)) to = 0;
    function finish() {
      node.textContent = fmtNum(to);
      if (done) done();
    }
    if (prefersReduced() || typeof global.setTimeout !== 'function' || from === to) { finish(); return; }
    var duration = 520;
    var startedAt = Date.now();
    function step() {
      if (!state.alive) return;
      var p = Math.min(1, (Date.now() - startedAt) / duration);
      var eased = 1 - Math.pow(1 - p, 3);
      node.textContent = fmtNum(from + (to - from) * eased);
      if (p < 1) global.setTimeout(step, 16);
      else finish();
    }
    step();
  }

  // ---------------------------------------------------------------- css
  var CSS = [
    '.aw{position:relative;margin:0;padding:14px 16px;border-radius:16px;border:.5px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 26%,var(--aw-line,rgba(15,17,21,.10)));background:linear-gradient(160deg,color-mix(in srgb,var(--aw-a,#4d6bfe) 9%,var(--aw-panel,#fff)) 0%,var(--aw-panel,#fff) 72%);color:var(--aw-ink,#15171c);font-family:"Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased;box-sizing:border-box;opacity:0;transform:translateY(4px);transition:opacity .26s ease,transform .26s ease}',
    '.aw.aw-in{opacity:1;transform:none}',
    '.aw *{box-sizing:border-box}',
    '.aw-title{font-size:14px;font-weight:650;letter-spacing:-.01em;line-height:1.3;margin-bottom:10px}',
    '.aw-title:empty{display:none}',
    '.aw-empty{font-size:12px;line-height:1.45;color:var(--aw-muted,#8b909e);padding:2px 0}',
    // list (progress + checklist)
    '.aw-phead{display:flex;align-items:center;gap:14px}',
    '.aw-ring{position:relative;flex:none;width:72px;height:72px}',
    '.aw-ring svg{display:block;width:72px;height:72px;transform:rotate(-90deg)}',
    '.aw-ring-bg{fill:none;stroke:var(--aw-chip2,rgba(15,17,21,.09));stroke-width:7}',
    '.aw-ring-fg{fill:none;stroke:var(--aw-a,#4d6bfe);stroke-width:7;stroke-linecap:round;transition:stroke-dashoffset .7s cubic-bezier(.22,.9,.25,1)}',
    '.aw-ring-mid{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1}',
    '.aw-ring-mid b{font-size:15px;font-weight:750;letter-spacing:-.02em;font-variant-numeric:tabular-nums}',
    '.aw-ring-mid em{font-style:normal;font-size:9px;font-weight:600;color:var(--aw-muted,#8b909e);margin-top:4px;letter-spacing:.04em;text-transform:uppercase}',
    '.aw-pinfo{min-width:0;flex:1}',
    '.aw-kind{font-size:9.5px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:var(--aw-a,#4d6bfe);margin-bottom:3px}',
    '.aw-ptitle{font-size:14px;font-weight:650;line-height:1.3;letter-spacing:-.01em;overflow-wrap:anywhere}',
    '.aw-pmeta{font-size:11.5px;color:var(--aw-muted,#8b909e);margin-top:3px}',
    '.aw-list{margin-top:12px;display:flex;flex-direction:column;gap:2px}',
    '.aw-list-gap{margin-top:10px}',
    '.aw-item{display:flex;align-items:flex-start;gap:9px;width:100%;padding:5px 6px;margin:0 -6px;border:none;border-radius:9px;background:transparent;color:inherit;font:inherit;font-size:12.5px;line-height:1.4;text-align:left;cursor:pointer;transition:background .14s}',
    '.aw-item:hover{background:var(--aw-chip,rgba(15,17,21,.055))}',
    '.aw-check{flex:none;width:16px;height:16px;margin-top:1px;border-radius:5px;border:1.5px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 55%,var(--aw-muted,#8b909e));display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;line-height:1;color:#fff;transition:background .18s,border-color .18s,transform .18s}',
    '.aw-item.is-done .aw-check{background:var(--aw-a,#4d6bfe);border-color:var(--aw-a,#4d6bfe);transform:scale(1.05)}',
    '.aw-item.is-done .aw-itext{color:var(--aw-muted,#8b909e);text-decoration:line-through;text-decoration-color:color-mix(in srgb,var(--aw-muted,#8b909e) 70%,transparent)}',
    '.aw-itext{min-width:0;overflow-wrap:anywhere;transition:color .18s}',
    // checklist header
    '.aw-chead{display:flex;align-items:baseline;gap:10px;margin-bottom:8px}',
    '.aw-chead .aw-title{margin-bottom:0;flex:1;min-width:0}',
    '.aw-cnum{font-size:12px;font-weight:650;color:var(--aw-a,#4d6bfe);font-variant-numeric:tabular-nums;flex:none}',
    '.aw-cbar{height:7px;border-radius:99px;background:var(--aw-chip2,rgba(15,17,21,.09));overflow:hidden}',
    '.aw-cbar>i{display:block;height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,color-mix(in srgb,var(--aw-a,#4d6bfe) 72%,#fff),var(--aw-a,#4d6bfe));transition:width .6s cubic-bezier(.22,.9,.25,1)}',
    // counter
    '.aw-counter{text-align:center}',
    '.aw-counter .aw-title{text-align:left}',
    '.aw-counter-row{display:flex;align-items:center;justify-content:center;gap:14px;padding:2px 0 4px}',
    '.aw-cbtn{flex:none;width:34px;height:34px;padding:0;border-radius:11px;border:.5px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 30%,var(--aw-line,rgba(15,17,21,.1)));background:var(--aw-panel,#fff);color:var(--aw-a,#4d6bfe);font:inherit;font-size:18px;font-weight:600;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:transform .12s,background .14s}',
    '.aw-cbtn:hover{background:color-mix(in srgb,var(--aw-a,#4d6bfe) 12%,var(--aw-panel,#fff))}',
    '.aw-cbtn:active{transform:scale(.94)}',
    '.aw-cbtn[disabled]{opacity:.35;cursor:default}',
    '.aw-cval{display:flex;align-items:baseline;gap:6px;min-width:0;justify-content:center}',
    '.aw-cval b{font-size:34px;font-weight:750;letter-spacing:-.03em;line-height:1;font-variant-numeric:tabular-nums}',
    '.aw-cunit{font-size:12.5px;font-weight:550;color:var(--aw-muted,#8b909e)}',
    '.aw-clabel{font-size:12px;color:var(--aw-ink2,#4a4f5e)}',
    '.aw-clabel:empty{display:none}',
    '.aw-target{margin-top:12px;text-align:left}',
    '.aw-target-meta{display:flex;justify-content:space-between;font-size:11px;color:var(--aw-muted,#8b909e);margin-top:5px}',
    // countdown
    '.aw-cd-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:7px}',
    '.aw-cd-cell{border-radius:12px;background:color-mix(in srgb,var(--aw-a,#4d6bfe) 9%,var(--aw-panel,#fff));border:.5px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 20%,var(--aw-line,rgba(15,17,21,.1)));padding:8px 4px 6px;text-align:center}',
    '.aw-cd-cell b{display:block;font-size:21px;font-weight:750;letter-spacing:-.02em;line-height:1.1;font-variant-numeric:tabular-nums}',
    '.aw-cd-cell em{display:block;font-style:normal;font-size:9.5px;font-weight:600;letter-spacing:.03em;text-transform:uppercase;color:var(--aw-muted,#8b909e);margin-top:3px}',
    '.aw-cd-note{font-size:11px;color:var(--aw-muted,#8b909e);margin-top:8px}',
    '.aw-cd-note:empty{display:none}',
    '.aw-cd-near .aw-cd-cell:last-child b{color:var(--aw-a,#4d6bfe);animation:aw-pulse 1s ease-in-out infinite}',
    '@keyframes aw-pulse{0%,100%{opacity:1}50%{opacity:.45}}',
    '.aw-cd-over-msg{display:flex;align-items:center;gap:9px;padding:12px 14px;border-radius:12px;background:color-mix(in srgb,var(--aw-a,#4d6bfe) 12%,transparent);font-size:13.5px;font-weight:600}',
    // bars
    '.aw-bars-chart{display:flex;align-items:stretch;gap:8px;height:122px;padding-top:4px}',
    '.aw-bars-chart .aw-empty{align-self:center;width:100%;text-align:center}',
    '.aw-bar{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:4px}',
    '.aw-bar-val{font-size:10.5px;font-weight:650;color:var(--aw-ink2,#4a4f5e);font-variant-numeric:tabular-nums;line-height:1;flex:none}',
    '.aw-bar-track{flex:1;width:100%;max-width:36px;display:flex;align-items:flex-end;border-radius:8px;background:color-mix(in srgb,var(--aw-a,#4d6bfe) 8%,transparent);overflow:hidden}',
    '.aw-bar-fill{width:100%;height:0;border-radius:8px 8px 4px 4px;background:linear-gradient(180deg,color-mix(in srgb,var(--aw-a,#4d6bfe) 70%,#fff),var(--aw-a,#4d6bfe));transition:height .65s cubic-bezier(.22,.9,.25,1)}',
    '.aw-bar-lab{font-size:10px;color:var(--aw-muted,#8b909e);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;flex:none}',
    // stat
    '.aw-stat-row{display:flex;gap:8px;flex-wrap:wrap}',
    '.aw-stat-row .aw-empty{padding:0}',
    '.aw-stat-cell{flex:1 1 90px;min-width:90px;padding:10px 11px;border-radius:12px;background:color-mix(in srgb,var(--aw-a,#4d6bfe) 7%,var(--aw-panel,#fff));border:.5px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 18%,var(--aw-line,rgba(15,17,21,.1)))}',
    '.aw-stat-val{display:flex;align-items:baseline;gap:3px;line-height:1.1}',
    '.aw-stat-val b{font-size:21px;font-weight:750;letter-spacing:-.02em;font-variant-numeric:tabular-nums}',
    '.aw-stat-val span{font-size:11.5px;font-weight:550;color:var(--aw-muted,#8b909e)}',
    '.aw-stat-lab{font-size:11px;color:var(--aw-muted,#8b909e);margin-top:4px}',
    '.aw-delta{display:inline-flex;align-items:center;gap:2px;font-size:10.5px;font-weight:650;margin-top:5px;padding:1px 6px;border-radius:999px;background:var(--aw-chip,rgba(15,17,21,.055));color:var(--aw-muted,#8b909e)}',
    '.aw-delta.up{color:#16a34a;background:color-mix(in srgb,#16a34a 13%,transparent)}',
    '.aw-delta.down{color:#dc2626;background:color-mix(in srgb,#dc2626 12%,transparent)}',
    // quote
    '.aw-quote{padding:16px 18px 14px;overflow:hidden}',
    '.aw-qmark{position:absolute;right:14px;top:2px;font-family:Georgia,"Times New Roman",serif;font-size:78px;line-height:1;color:var(--aw-a,#4d6bfe);opacity:.16;pointer-events:none}',
    '.aw-qtext{position:relative;font-size:16.5px;font-weight:600;line-height:1.36;letter-spacing:-.012em;padding-right:22px;overflow-wrap:anywhere}',
    '.aw-qby{display:flex;align-items:center;gap:7px;margin-top:10px;font-size:11.5px;color:var(--aw-muted,#8b909e)}',
    '.aw-qby::before{content:"";width:14px;height:2px;border-radius:2px;background:var(--aw-a,#4d6bfe);opacity:.7}',
    '.aw-qby:empty{display:none}',
    // error / unknown
    '.aw-error,.aw-unknown{background:color-mix(in srgb,#dc2626 6%,var(--aw-panel,#fff));border-color:color-mix(in srgb,#dc2626 34%,transparent);opacity:1;transform:none}',
    '.aw-err-title{font-size:12.5px;font-weight:650;color:#dc2626;margin-bottom:4px}',
    '.aw-err-msg{font-size:12px;line-height:1.45;color:var(--aw-ink2,#4a4f5e);overflow-wrap:anywhere}',
    '.aw-err-src{margin:8px 0 0;padding:8px 10px;border-radius:9px;background:var(--aw-chip,rgba(15,17,21,.055));font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere;max-height:120px;overflow:auto}',
    '@media (prefers-reduced-motion:reduce){.aw,.aw *{opacity:1!important;transform:none!important;transition:none!important;animation:none!important}}'
  ].join('');

  var stylesInjected = false;
  function injectStyles() {
    if (stylesInjected || !hasDom()) return;
    stylesInjected = true;
    var existing = document.getElementById('aw-styles');
    if (!existing) {
      existing = document.createElement('style');
      existing.id = 'aw-styles';
      document.head.appendChild(existing);
    }
    existing.textContent = CSS;
  }

  // ---------------------------------------------------------------- views
  function createErrorView(message, source) {
    var root = el('div', 'aw aw-error');
    root.appendChild(el('div', 'aw-err-title', 'Виджет не прочитан'));
    root.appendChild(el('div', 'aw-err-msg', message));
    if (source) {
      var pre = el('pre', 'aw-err-src');
      pre.textContent = String(source).trim().slice(0, 600);
      root.appendChild(pre);
    }
    return { type: '', el: root };
  }

  function createUnknownView(type) {
    var root = el('div', 'aw aw-unknown');
    root.appendChild(el('div', 'aw-err-title', 'Неизвестный тип виджета: ' + String(type)));
    root.appendChild(el('div', 'aw-err-msg', 'Доступные типы: ' + TYPES.join(', ') + '.'));
    return { type: '', el: root };
  }

  function createChecklistLike(spec, state, prev, mode) {
    var isProgress = mode === 'progress';
    var root = el('div', 'aw aw-' + mode);
    root.dataset.type = mode;
    root.style.setProperty('--aw-a', resolveAccent(spec, state.opts));

    var titleNode = el('div', 'aw-title');
    if (!isProgress) root.appendChild(titleNode);

    var R = 26;
    var C = 2 * Math.PI * R;
    var fg = null, midB = null, midEm = null, metaNode = null, cnum = null, cbarFill = null;
    var startRatio = prev && prev.type === mode ? ratioOf(normalizeItems(prev.items)).ratio : 0;

    if (isProgress) {
      root.appendChild(titleNode);
      var head = el('div', 'aw-phead');
      var ring = el('div', 'aw-ring');
      var svg = svgEl('svg', { viewBox: '0 0 64 64', width: 72, height: 72, 'aria-hidden': 'true' });
      svg.appendChild(svgEl('circle', { class: 'aw-ring-bg', cx: 32, cy: 32, r: R }));
      fg = svgEl('circle', { class: 'aw-ring-fg', cx: 32, cy: 32, r: R, 'stroke-dasharray': C.toFixed(2) });
      fg.setAttribute('stroke-dashoffset', (C * (1 - startRatio)).toFixed(2));
      svg.appendChild(fg);
      ring.appendChild(svg);
      var mid = el('div', 'aw-ring-mid');
      midB = el('b');
      midEm = el('em', '', spec.unit || 'готово');
      mid.appendChild(midB);
      mid.appendChild(midEm);
      ring.appendChild(mid);
      var info = el('div', 'aw-pinfo');
      info.appendChild(el('div', 'aw-kind', 'Прогресс'));
      info.appendChild(el('div', 'aw-ptitle', spec.label || 'Выполнение'));
      metaNode = el('div', 'aw-pmeta');
      info.appendChild(metaNode);
      head.appendChild(ring);
      head.appendChild(info);
      root.appendChild(head);
    } else {
      var chead = el('div', 'aw-chead');
      chead.appendChild(titleNode);
      cnum = el('div', 'aw-cnum');
      chead.appendChild(cnum);
      root.appendChild(chead);
      var cbar = el('div', 'aw-cbar');
      cbarFill = el('i');
      cbarFill.style.width = Math.round(startRatio * 100) + '%';
      cbar.appendChild(cbarFill);
      root.appendChild(cbar);
    }

    var list = el('div', 'aw-list' + (isProgress ? '' : ' aw-list-gap'));
    root.appendChild(list);

    var curItems = [];
    var targetRatio = 0;
    var first = true;

    function renderList(items) {
      list.textContent = '';
      if (!items.length) {
        list.appendChild(el('div', 'aw-empty', 'Нет пунктов. Добавьте в JSON: "items": [{ "text": "Пункт", "done": false }]'));
        return;
      }
      items.forEach(function (item, index) {
        var row = el('button', 'aw-item' + (item.done ? ' is-done' : ''));
        row.type = 'button';
        row.setAttribute('aria-pressed', item.done ? 'true' : 'false');
        var box = el('span', 'aw-check');
        box.textContent = item.done ? '✓' : '';
        row.appendChild(box);
        row.appendChild(el('span', 'aw-itext', item.text || '—'));
        row.addEventListener('click', function (ev) {
          // Keep the click from bubbling to the live-field block (it would open the JSON editor).
          if (ev && ev.stopPropagation) ev.stopPropagation();
          var opts = state.opts || {};
          if (opts.interactive === false) return;
          if (typeof opts.onAction === 'function') opts.onAction({ type: 'toggle', index: index });
        });
        list.appendChild(row);
      });
    }

    function paint(nextSpec, animate) {
      var items = normalizeItems(nextSpec.items);
      var sameShape = items.length === curItems.length && items.every(function (it, i) { return it.text === curItems[i].text; });
      if (!sameShape) renderList(items);
      else {
        var rows = list.querySelectorAll('.aw-item');
        for (var r = 0; r < rows.length; r += 1) {
          var done = items[r].done;
          rows[r].classList.toggle('is-done', done);
          rows[r].setAttribute('aria-pressed', done ? 'true' : 'false');
          var box = rows[r].querySelector('.aw-check');
          if (box) box.textContent = done ? '✓' : '';
        }
      }
      curItems = items;
      var stat = ratioOf(items);
      targetRatio = stat.ratio;
      if (isProgress) {
        midB.textContent = stat.done + '/' + stat.total;
        if (nextSpec.unit) midEm.textContent = String(nextSpec.unit);
        metaNode.textContent = stat.total
          ? stat.done + ' из ' + stat.total + ' · осталось ' + (stat.total - stat.done)
          : 'нет пунктов';
      } else {
        cnum.textContent = stat.done + ' / ' + stat.total;
      }
      if (animate) {
        if (fg) fg.setAttribute('stroke-dashoffset', (C * (1 - stat.ratio)).toFixed(2));
        if (cbarFill) cbarFill.style.width = Math.round(stat.ratio * 100) + '%';
      }
    }

    var curSpec = spec;
    titleNode.textContent = isProgress ? (spec.title || '') : (spec.title || 'Чек-лист');
    paint(spec, false);

    return {
      type: mode,
      el: root,
      canUpdate: function () { return true; },
      reveal: function () {
        if (first) {
          first = false;
          if (fg) fg.setAttribute('stroke-dashoffset', (C * (1 - targetRatio)).toFixed(2));
          if (cbarFill) cbarFill.style.width = Math.round(targetRatio * 100) + '%';
        }
      },
      update: function (nextSpec) {
        curSpec = nextSpec;
        root.style.setProperty('--aw-a', resolveAccent(nextSpec, state.opts));
        titleNode.textContent = isProgress ? (nextSpec.title || '') : (nextSpec.title || 'Чек-лист');
        paint(nextSpec, true);
      },
      destroy: function () {},
      getSpec: function () { return curSpec; }
    };
  }

  function createCounter(spec, state, prev) {
    var root = el('div', 'aw aw-counter');
    root.dataset.type = 'counter';
    root.style.setProperty('--aw-a', resolveAccent(spec, state.opts));
    var titleNode = el('div', 'aw-title');
    root.appendChild(titleNode);
    var row = el('div', 'aw-counter-row');
    var minus = el('button', 'aw-cbtn aw-cminus', '−');
    minus.type = 'button';
    minus.setAttribute('aria-label', 'Уменьшить');
    var valWrap = el('div', 'aw-cval');
    var num = el('b', 'aw-cnum');
    var unit = el('span', 'aw-cunit');
    valWrap.appendChild(num);
    valWrap.appendChild(unit);
    var plus = el('button', 'aw-cbtn aw-cplus', '+');
    plus.type = 'button';
    plus.setAttribute('aria-label', 'Увеличить');
    row.appendChild(minus);
    row.appendChild(valWrap);
    row.appendChild(plus);
    root.appendChild(row);
    var labelNode = el('div', 'aw-clabel');
    root.appendChild(labelNode);

    var curSpec = spec;
    var cur = prev && prev.type === 'counter' && Number.isFinite(Number(prev.value)) ? Number(prev.value) : 0;
    var target = cur;
    num.textContent = fmtNum(cur);

    var targetWrap = null, targetFill = null, targetMeta = null;

    function step() {
      var s = Number(curSpec.step);
      return Number.isFinite(s) && s !== 0 ? s : 1;
    }
    function click(delta, ev) {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      var opts = state.opts || {};
      if (opts.interactive === false) return;
      if (typeof opts.onAction === 'function') opts.onAction({ type: 'inc', delta: delta });
    }
    minus.addEventListener('click', function (ev) { click(-step(), ev); });
    plus.addEventListener('click', function (ev) { click(step(), ev); });

    function paint(nextSpec, animate) {
      curSpec = nextSpec;
      root.style.setProperty('--aw-a', resolveAccent(nextSpec, state.opts));
      titleNode.textContent = nextSpec.title ? String(nextSpec.title) : '';
      var value = Number(nextSpec.value);
      if (!Number.isFinite(value)) value = 0;
      unit.textContent = nextSpec.unit ? String(nextSpec.unit) : '';
      labelNode.textContent = nextSpec.label ? String(nextSpec.label) : '';

      var hasTarget = Number.isFinite(Number(nextSpec.target)) && Number(nextSpec.target) > 0;
      if (hasTarget) {
        if (!targetWrap) {
          targetWrap = el('div', 'aw-target');
          var bar = el('div', 'aw-cbar');
          targetFill = el('i');
          bar.appendChild(targetFill);
          targetMeta = el('div', 'aw-target-meta');
          targetWrap.appendChild(bar);
          targetWrap.appendChild(targetMeta);
          root.appendChild(targetWrap);
        }
        var pct = Math.max(0, Math.min(100, (value / Number(nextSpec.target)) * 100));
        targetFill.style.width = pct.toFixed(1) + '%';
        targetMeta.textContent = 'цель ' + fmtNum(nextSpec.target) + (nextSpec.unit ? ' ' + nextSpec.unit : '');
      } else if (targetWrap && targetWrap.parentNode) {
        targetWrap.parentNode.removeChild(targetWrap);
        targetWrap = null; targetFill = null; targetMeta = null;
      }

      target = value;
      if (animate) {
        animateNumber(num, cur, target, state, null);
        cur = target;
      }
    }

    titleNode.textContent = spec.title ? String(spec.title) : '';
    paint(spec, false);

    return {
      type: 'counter',
      el: root,
      canUpdate: function () { return true; },
      reveal: function () {
        var from = cur;
        animateNumber(num, from, target, state, null);
        cur = target;
      },
      update: function (nextSpec) { paint(nextSpec, true); },
      destroy: function () {}
    };
  }

  function parseDateValue(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return null;
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0);
    var d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }

  function fmtDateLong(date) {
    try { return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }); }
    catch (e) { return date.toISOString().slice(0, 10); }
  }

  function createCountdown(spec, state) {
    var root = el('div', 'aw aw-countdown');
    root.dataset.type = 'countdown';
    root.style.setProperty('--aw-a', resolveAccent(spec, state.opts));
    var titleNode = el('div', 'aw-title');
    root.appendChild(titleNode);
    var grid = el('div', 'aw-cd-grid');
    var numbers = [];
    ['дней', 'часов', 'минут', 'секунд'].forEach(function (label) {
      var cell = el('div', 'aw-cd-cell');
      var b = el('b', '', '00');
      cell.appendChild(b);
      cell.appendChild(el('em', '', label));
      grid.appendChild(cell);
      numbers.push(b);
    });
    root.appendChild(grid);
    var over = el('div', 'aw-cd-over-msg');
    over.style.display = 'none';
    root.appendChild(over);
    var note = el('div', 'aw-cd-note');
    root.appendChild(note);

    var curSpec = spec;

    function tick() {
      var date = parseDateValue(curSpec.date);
      if (!date) {
        grid.style.display = 'none';
        over.style.display = '';
        over.textContent = 'Укажите дату: "date": "2027-01-01"';
        note.textContent = '';
        root.classList.remove('aw-cd-near');
        return;
      }
      var diff = date.getTime() - Date.now();
      var dateText = 'до ' + fmtDateLong(date);
      if (diff <= 0) {
        root.classList.add('aw-cd-over');
        root.classList.remove('aw-cd-near');
        grid.style.display = 'none';
        over.style.display = '';
        over.textContent = 'Срок наступил · ' + fmtDateLong(date);
        note.textContent = '';
        return;
      }
      root.classList.remove('aw-cd-over');
      grid.style.display = '';
      over.style.display = 'none';
      root.classList.toggle('aw-cd-near', diff < 86400000);
      var secs = Math.floor(diff / 1000);
      numbers[0].textContent = String(Math.floor(secs / 86400));
      numbers[1].textContent = pad2(Math.floor((secs % 86400) / 3600));
      numbers[2].textContent = pad2(Math.floor((secs % 3600) / 60));
      numbers[3].textContent = pad2(secs % 60);
      note.textContent = curSpec.label ? String(curSpec.label) + ' · ' + dateText : dateText;
    }

    titleNode.textContent = spec.title ? String(spec.title) : '';
    tick();
    var timer = setInterval(tick, 1000);

    return {
      type: 'countdown',
      el: root,
      canUpdate: function () { return true; },
      update: function (nextSpec) {
        curSpec = nextSpec;
        root.style.setProperty('--aw-a', resolveAccent(nextSpec, state.opts));
        titleNode.textContent = nextSpec.title ? String(nextSpec.title) : '';
        tick();
      },
      destroy: function () { clearInterval(timer); }
    };
  }

  function maxOfBars(spec) {
    var items = normalizeBars(spec.items);
    var max = Number(spec.max);
    if (!Number.isFinite(max) || max <= 0) {
      max = items.reduce(function (acc, item) { return Math.max(acc, item.value); }, 0) || 1;
    }
    return max;
  }

  function createBars(spec, state, prev) {
    var root = el('div', 'aw aw-bars');
    root.dataset.type = 'bars';
    root.style.setProperty('--aw-a', resolveAccent(spec, state.opts));
    var titleNode = el('div', 'aw-title');
    root.appendChild(titleNode);
    var chart = el('div', 'aw-bars-chart');
    root.appendChild(chart);

    var prevItems = prev && prev.type === 'bars' ? normalizeBars(prev.items) : null;
    var prevMax = prev && prev.type === 'bars' ? maxOfBars(prev) : 0;
    var cols = [];
    var curSpec = spec;
    var first = true;

    function build(items, startPcts) {
      chart.textContent = '';
      cols = [];
      if (!items.length) {
        chart.appendChild(el('div', 'aw-empty', 'Нет данных. Добавьте в JSON: "items": [{ "label": "Пн", "value": 12 }]'));
        return;
      }
      items.forEach(function (item, index) {
        var col = el('div', 'aw-bar');
        var val = el('div', 'aw-bar-val', fmtNum(item.value));
        var track = el('div', 'aw-bar-track');
        var fill = el('div', 'aw-bar-fill');
        var startPct = startPcts && Number.isFinite(startPcts[index]) ? startPcts[index] : 0;
        fill.style.height = Math.max(0, Math.min(100, startPct)).toFixed(1) + '%';
        track.appendChild(fill);
        var lab = el('div', 'aw-bar-lab', item.label);
        col.appendChild(val);
        col.appendChild(track);
        col.appendChild(lab);
        chart.appendChild(col);
        cols.push({ fill: fill, val: val, lab: lab, pct: 0 });
      });
    }

    function paint(nextSpec, animate) {
      curSpec = nextSpec;
      root.style.setProperty('--aw-a', resolveAccent(nextSpec, state.opts));
      titleNode.textContent = nextSpec.title ? String(nextSpec.title) : '';
      var items = normalizeBars(nextSpec.items);
      var max = maxOfBars(nextSpec);
      var sameShape = items.length === cols.length && items.every(function (it, i) { return cols[i] && cols[i].lab.textContent === it.label; });
      if (!sameShape) {
        var startPcts = cols.map(function (c) { return c.pct; });
        build(items, startPcts);
        if (animate) {
          items.forEach(function (it, i) {
            var pct = max > 0 ? Math.max(0, Math.min(100, (it.value / max) * 100)) : 0;
            cols[i].pct = pct;
            cols[i].val.textContent = fmtNum(it.value);
            cols[i].lab.textContent = it.label;
          });
          raf(function () {
            if (!state.alive) return;
            cols.forEach(function (c) { c.fill.style.height = c.pct.toFixed(1) + '%'; });
          });
          return;
        }
      }
      items.forEach(function (it, i) {
        var pct = max > 0 ? Math.max(0, Math.min(100, (it.value / max) * 100)) : 0;
        cols[i].pct = pct;
        if (cols[i].val.textContent !== fmtNum(it.value)) cols[i].val.textContent = fmtNum(it.value);
        if (cols[i].lab.textContent !== it.label) cols[i].lab.textContent = it.label;
        if (animate) cols[i].fill.style.height = pct.toFixed(1) + '%';
      });
    }

    titleNode.textContent = spec.title ? String(spec.title) : '';
    build(normalizeBars(spec.items), prevItems ? prevItems.map(function (it, i) {
      var pct = prevMax > 0 ? Math.max(0, Math.min(100, (it.value / prevMax) * 100)) : 0;
      return pct;
    }) : null);
    paint(spec, false);
    // remember target percents for reveal()
    var targetPcts = cols.map(function (c) { return c.pct; });

    return {
      type: 'bars',
      el: root,
      canUpdate: function () { return true; },
      reveal: function () {
        if (!first) return;
        first = false;
        cols.forEach(function (c, i) {
          c.fill.style.height = Math.max(0, Math.min(100, targetPcts[i] || 0)).toFixed(1) + '%';
        });
      },
      update: function (nextSpec) { paint(nextSpec, true); },
      destroy: function () {}
    };
  }

  function createStat(spec, state) {
    var root = el('div', 'aw aw-stat');
    root.dataset.type = 'stat';
    var titleNode = el('div', 'aw-title');
    root.appendChild(titleNode);
    var row = el('div', 'aw-stat-row');
    root.appendChild(row);
    var curSpec = spec;

    function deltaInfo(raw) {
      if (raw === undefined || raw === null || raw === '') return null;
      if (typeof raw === 'number') {
        if (raw > 0) return { dir: 'up', text: '↑ +' + fmtNum(raw) };
        if (raw < 0) return { dir: 'down', text: '↓ −' + fmtNum(Math.abs(raw)) };
        return { dir: '', text: '0' };
      }
      var str = String(raw).trim();
      if (!str) return null;
      var num = Number(str.replace(/[^0-9.+-]/g, ''));
      var dir = '';
      if (/^[-−]/.test(str) || (Number.isFinite(num) && num < 0)) dir = 'down';
      else if (/^\+/.test(str) || (Number.isFinite(num) && num > 0)) dir = 'up';
      return { dir: dir, text: str };
    }

    function paint(nextSpec) {
      curSpec = nextSpec;
      root.style.setProperty('--aw-a', resolveAccent(nextSpec, state.opts));
      titleNode.textContent = nextSpec.title ? String(nextSpec.title) : '';
      var items = Array.isArray(nextSpec.items) ? nextSpec.items : [];
      row.textContent = '';
      if (!items.length) {
        row.appendChild(el('div', 'aw-empty', 'Нет данных. Добавьте в JSON: "items": [{ "label": "Сделано", "value": 12 }]'));
        return;
      }
      items.forEach(function (item) {
        var cell = el('div', 'aw-stat-cell');
        var val = el('div', 'aw-stat-val');
        val.appendChild(el('b', '', fmtNum(item && item.value)));
        if (item && item.unit != null && item.unit !== '') val.appendChild(el('span', '', String(item.unit)));
        cell.appendChild(val);
        if (item && item.label != null && item.label !== '') cell.appendChild(el('div', 'aw-stat-lab', String(item.label)));
        var delta = deltaInfo(item && item.delta);
        if (delta) cell.appendChild(el('span', 'aw-delta' + (delta.dir ? ' ' + delta.dir : ''), delta.text));
        row.appendChild(cell);
      });
    }

    paint(spec);
    return {
      type: 'stat',
      el: root,
      canUpdate: function () { return true; },
      update: function (nextSpec) { paint(nextSpec); },
      destroy: function () {}
    };
  }

  function createQuote(spec, state) {
    var root = el('div', 'aw aw-quote');
    root.dataset.type = 'quote';
    root.style.setProperty('--aw-a', resolveAccent(spec, state.opts));
    root.appendChild(el('div', 'aw-qmark', '”'));
    var text = el('div', 'aw-qtext');
    var by = el('div', 'aw-qby');
    root.appendChild(text);
    root.appendChild(by);

    function paint(nextSpec) {
      root.style.setProperty('--aw-a', resolveAccent(nextSpec, state.opts));
      text.textContent = nextSpec.text != null ? String(nextSpec.text) : nextSpec.quote != null ? String(nextSpec.quote) : '';
      by.textContent = nextSpec.author != null ? String(nextSpec.author) : nextSpec.source != null ? String(nextSpec.source) : '';
    }

    paint(spec);
    return {
      type: 'quote',
      el: root,
      canUpdate: function () { return true; },
      update: function (nextSpec) { paint(nextSpec); },
      destroy: function () {}
    };
  }

  var FACTORIES = {
    progress: function (spec, state, prev) { return createChecklistLike(spec, state, prev, 'progress'); },
    checklist: function (spec, state, prev) { return createChecklistLike(spec, state, prev, 'checklist'); },
    counter: createCounter,
    countdown: createCountdown,
    bars: createBars,
    stat: createStat,
    quote: createQuote,
  };

  // ---------------------------------------------------------------- mounting
  // Remember the last spec per widget key so a fresh DOM (companion re-renders
  // the whole card) animates from the previous values instead of from zero.
  var memory = {};

  function renderInto(host, source, opts) {
    if (!host) return null;
    injectStyles();
    var parsed = parseSpec(source);
    var key = opts && opts.key;
    var prev = key && memory[key] ? memory[key] : null;
    var old = host.__aw;
    if (old && old.destroy) { try { old.destroy(); } catch (e) { /* ignore */ } }
    host.__aw = null;
    while (host.firstChild) host.removeChild(host.firstChild);

    var state = { alive: true, opts: opts || {} };
    var view;
    if (!parsed.spec) view = createErrorView(parsed.error, source);
    else if (TYPES.indexOf(parsed.spec.type) < 0) view = createUnknownView(parsed.spec.type);
    else view = FACTORIES[parsed.spec.type](parsed.spec, state, prev);

    host.appendChild(view.el);
    host.__aw = {
      view: view,
      state: state,
      opts: state.opts,
      key: key || '',
      destroy: function () {
        state.alive = false;
        try { if (view.destroy) view.destroy(); } catch (e) { /* ignore */ }
      },
    };
    if (key) memory[key] = parsed.spec || null;

    raf(function () {
      if (!host.__aw || host.__aw.state !== state) return;
      if (view.el && view.el.classList) view.el.classList.add('aw-in');
      if (typeof view.reveal === 'function') view.reveal();
    });
    return view;
  }

  /** React/DOM host: mount or update one widget inside `el`. */
  function update(el, source, opts) {
    if (!el) return;
    var next = opts || {};
    var st = el.__aw;
    if (st && st.view && typeof st.view.update === 'function' && typeof st.view.canUpdate === 'function') {
      var parsed = parseSpec(source);
      if (parsed.spec && st.view.type === parsed.spec.type && st.view.canUpdate(parsed.spec)) {
        if (st.opts) {
          Object.keys(next).forEach(function (k) { st.opts[k] = next[k]; });
          if (next.key && !st.key) st.key = next.key;
        }
        st.view.update(parsed.spec);
        if (st.key) memory[st.key] = parsed.spec;
        return;
      }
    }
    renderInto(el, source, next);
  }

  function mount(el, source, opts) {
    renderInto(el, source, opts || {});
  }

  function unmount(el) {
    if (!el) return;
    var st = el.__aw;
    if (!st) return;
    try { if (st.destroy) st.destroy(); } catch (e) { /* ignore */ }
    el.__aw = null;
  }

  /**
   * Companion: fills every <div class="md-widget" data-src="…"> under `root`.
   * Block index runs over those placeholders in document order.
   */
  function hydrate(root, opts) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    injectStyles();
    var previous = root.__awCleanup;
    if (Array.isArray(previous)) {
      for (var p = 0; p < previous.length; p += 1) { try { previous[p](); } catch (e) { /* ignore */ } }
    }
    root.__awCleanup = [];
    var nodes = root.querySelectorAll('.md-widget');
    for (var i = 0; i < nodes.length; i += 1) {
      (function (node, index) {
        var src = node.getAttribute('data-src') || '';
        var localOpts = {};
        if (opts) Object.keys(opts).forEach(function (k) { localOpts[k] = opts[k]; });
        localOpts.key = ((opts && opts.keyPrefix) || 'root') + ':' + index;
        if (opts && typeof opts.onAction === 'function') {
          var baseAction = opts.onAction;
          localOpts.onAction = function (action) { baseAction(action, index); };
        }
        var host = node;
        if (!root.__awCleanup) root.__awCleanup = [];
        renderInto(host, src, localOpts);
        root.__awCleanup.push(function () {
          var st = host.__aw;
          if (st && st.destroy) { try { st.destroy(); } catch (e) { /* ignore */ } }
          host.__aw = null;
        });
      })(nodes[i], i);
    }
  }

  /** Drops widget timers/animations mounted under a root whose DOM is about to be replaced. */
  function release(root) {
    if (!root) return;
    var list = root.__awCleanup;
    if (Array.isArray(list)) {
      for (var i = 0; i < list.length; i += 1) { try { list[i](); } catch (e) { /* ignore */ } }
    }
    root.__awCleanup = [];
  }

  var api = {
    TYPES: TYPES,
    ACCENTS: ACCENTS,
    parseSpec: parseSpec,
    toWidgetSource: toWidgetSource,
    findWidgetBlocks: findWidgetBlocks,
    widgetSources: widgetSources,
    hasWidgets: hasWidgets,
    normalizeItems: normalizeItems,
    normalizeBars: normalizeBars,
    resolveAccent: resolveAccent,
    summarize: summarize,
    applyAction: applyAction,
    applyActionToBody: applyActionToBody,
    renderInto: renderInto,
    mount: mount,
    update: update,
    unmount: unmount,
    hydrate: hydrate,
    release: release,
    injectStyles: injectStyles,
  };

  global.AmadeusWidgets = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
