// amadeus-notes widget box: turns a ```widget fenced block inside a widget card
// into a small interactive visual (progress, checklist, counter, countdown, bars,
// stat, quote) or a display of some data (line, pie, gauge, heatmap, clock, table,
// links, image, video, audio, rating, steps, document). One renderer for both places a widget is shown:
// the live field in DSH (served at /amadeus-notes/assets/widgetbox.js) and the
// desktop companion.
//
// The block itself is plain JSON in the widget body, so the agent and the live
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

  var TYPES = [
    'progress', 'checklist', 'counter', 'countdown', 'bars', 'stat', 'quote',
    'line', 'pie', 'gauge', 'heatmap', 'clock', 'table', 'links', 'image', 'video', 'audio', 'rating', 'steps', 'document'
  ];
  var ACCENTS = { violet: '#8b5cf6', blue: '#3b82f6', cyan: '#06b6d4', green: '#22c55e', amber: '#f59e0b', rose: '#f43f5e' };
  var DEFAULT_ACCENT = '#4d6bfe';
  // Block style (spec.style) and widget themes: a small whitelist of safe knobs.
  var FONTS = ['sans', 'mono', 'serif'];
  var SURFACES = ['default', 'plain', 'soft', 'glass', 'neon'];
  var ALIGNS = ['left', 'center'];
  var SCALE_MIN = 0.85;
  var SCALE_MAX = 1.5;
  var RADIUS_MIN = 0;
  var RADIUS_MAX = 28;
  // Widget theme presets: defaults for every card of a widget; a block's own `style` overrides them.
  var THEMES = {
    default: { surface: 'default', font: 'sans', radius: 16 },
    minimal: { surface: 'plain', font: 'sans', radius: 12 },
    glass: { surface: 'glass', font: 'sans', radius: 18 },
    terminal: { surface: 'plain', font: 'mono', radius: 10 },
    neon: { surface: 'neon', font: 'sans', radius: 16 }
  };
  var STYLE_CLASSES = ['aw-font-mono', 'aw-font-serif', 'aw-surface-plain', 'aw-surface-soft', 'aw-surface-glass', 'aw-surface-neon', 'aw-align-center'];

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

  // ---------------------------------------------------------------- display helpers (pure)
  function finiteNumber(raw) {
    if (raw === null || raw === undefined || typeof raw === 'boolean') return null;
    if (typeof raw === 'string' && !raw.trim()) return null;
    var n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }

  function resolveItemColor(raw) {
    if (typeof raw !== 'string') return '';
    var s = raw.trim();
    if (ACCENTS[s]) return ACCENTS[s];
    if (/^#[0-9a-fA-F]{3,8}$/.test(s)) return s;
    return '';
  }

  /** Pie slices: [{ label, value, color }]; color is a resolved hex or '' (accent palette). */
  function normalizePie(items) {
    var list = [];
    if (Array.isArray(items)) {
      items.forEach(function (item, index) {
        if (item && typeof item === 'object') {
          var label = item.label != null ? item.label : item.name != null ? item.name : '';
          var val = finiteNumber(item.value);
          list.push({ label: String(label), value: val === null ? 0 : val, color: resolveItemColor(item.color) });
        } else {
          var num = finiteNumber(item);
          list.push({ label: String(index + 1), value: num === null ? 0 : num, color: '' });
        }
      });
    } else if (items && typeof items === 'object') {
      Object.keys(items).forEach(function (key) {
        var raw = items[key];
        if (raw && typeof raw === 'object') {
          var v = finiteNumber(raw.value);
          list.push({ label: key, value: v === null ? 0 : v, color: resolveItemColor(raw.color) });
        } else {
          var n = finiteNumber(raw);
          list.push({ label: key, value: n === null ? 0 : n, color: '' });
        }
      });
    }
    return list;
  }

  /** Links: [{ label, url, note }] with http:/https:/mailto: URLs only. */
  function normalizeLinks(items) {
    if (!Array.isArray(items)) return [];
    var out = [];
    items.forEach(function (item) {
      var rawUrl = '', label = '', note = '';
      if (typeof item === 'string') {
        rawUrl = item;
      } else if (item && typeof item === 'object') {
        rawUrl = item.url != null ? item.url : item.href != null ? item.href : '';
        label = item.label != null ? item.label : item.title != null ? item.title : '';
        note = item.note != null ? item.note : item.desc != null ? item.desc : '';
      }
      var url = String(rawUrl == null ? '' : rawUrl).trim();
      if (!url || !/^(https?:\/\/|mailto:)/i.test(url)) return;
      var lab = String(label).trim();
      out.push({ label: lab || url, url: url, note: String(note == null ? '' : note).trim() });
    });
    return out;
  }

  function hostOfUrl(url) {
    var s = String(url == null ? '' : url).trim();
    if (/^mailto:/i.test(s)) return s.slice(7).split('?')[0];
    try {
      if (typeof global.URL === 'function') {
        return String(new global.URL(s).hostname || '').replace(/^www\./i, '');
      }
    } catch (e) { /* fall through to the regex */ }
    var m = s.match(/^https?:\/\/([^\/?#]+)/i);
    return m ? m[1].replace(/^www\./i, '') : '';
  }

  function parseYmdLocal(raw) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(raw == null ? '' : raw).trim());
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]) - 1, d = Number(m[3]);
    var date = new Date(y, mo, d);
    if (isNaN(date.getTime()) || date.getFullYear() !== y || date.getMonth() !== mo || date.getDate() !== d) return null;
    return date;
  }

  function ymdLocal(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  /**
   * Heatmap calendar data. Columns are weeks, rows are Monday..Sunday; the grid
   * is aligned so the last column ends at `to` (default today, local).
   * Returns { weeks, max, cells: [{ date, value, level }] }, cells ascending.
   */
  function normalizeHeatmap(spec, nowMs) {
    var src = spec && typeof spec === 'object' ? spec : {};
    var weeksRaw = finiteNumber(src.weeks);
    var weeks = weeksRaw === null ? 12 : Math.round(weeksRaw);
    if (weeks < 4) weeks = 4;
    else if (weeks > 26) weeks = 26;
    var nowNum = finiteNumber(nowMs);
    var now = nowNum === null ? new Date() : new Date(nowNum);
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var end = parseYmdLocal(src.to) || today;
    var endIdx = (end.getDay() + 6) % 7; // Monday = 0 .. Sunday = 6
    var start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - endIdx - (weeks - 1) * 7);

    var data = {};
    function addEntry(dateRaw, valueRaw) {
      var key = String(dateRaw == null ? '' : dateRaw).trim();
      if (!parseYmdLocal(key)) return;
      var v = finiteNumber(valueRaw);
      if (v === null || v < 0) v = 0;
      data[key] = (data[key] || 0) + v;
    }
    if (Array.isArray(src.items)) {
      src.items.forEach(function (item) {
        if (item && typeof item === 'object') addEntry(item.date != null ? item.date : item.day, item.value != null ? item.value : item.count);
      });
    } else if (src.items && typeof src.items === 'object') {
      Object.keys(src.items).forEach(function (key) { addEntry(key, src.items[key]); });
    }

    var dataMax = 0;
    Object.keys(data).forEach(function (key) { if (data[key] > dataMax) dataMax = data[key]; });
    var maxRaw = finiteNumber(src.max);
    var max = maxRaw !== null && maxRaw > 0 ? maxRaw : (dataMax > 0 ? dataMax : 1);

    var cells = [];
    var total = (weeks - 1) * 7 + endIdx + 1;
    for (var i = 0; i < total; i += 1) {
      var day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      var key = ymdLocal(day);
      var value = data[key] || 0;
      var level = 0;
      if (value > 0) level = Math.max(1, Math.min(4, Math.ceil((value / max) * 4)));
      cells.push({ date: key, value: value, level: level });
    }
    return { weeks: weeks, max: max, cells: cells };
  }

  /** Steps: [{ text, status }] where status is 'done' | 'active' | 'todo'. */
  function normalizeSteps(spec) {
    var src = spec && typeof spec === 'object' ? spec : {};
    var raw = Array.isArray(src.items) ? src.items : [];
    var list = raw.map(function (item) {
      if (typeof item === 'string') {
        var m = item.match(/^\s*\[([ xX])\]\s*(.*)$/);
        if (m) return { text: m[2], done: m[1].toLowerCase() === 'x', status: '' };
        return { text: item.trim(), done: false, status: '' };
      }
      if (item && typeof item === 'object') {
        var text = item.text != null ? item.text : item.label != null ? item.label : item.title != null ? item.title : '';
        return {
          text: String(text),
          done: item.done === true || item.checked === true,
          status: item.status != null ? String(item.status).trim().toLowerCase() : ''
        };
      }
      return { text: String(item == null ? '' : item), done: false, status: '' };
    });
    var activeRaw = finiteNumber(src.active);
    var hasActive = activeRaw !== null;
    var activeIdx = hasActive ? Math.floor(activeRaw) : -1;
    return list.map(function (item, index) {
      var status = 'todo';
      if (hasActive) {
        if (index < activeIdx) status = 'done';
        else if (index === activeIdx) status = 'active';
        else status = 'todo';
      } else {
        var st = item.status;
        if (st === 'active' || st === 'current' || st === 'in_progress' || st === 'in-progress' || st === 'progress' || st === 'now') status = 'active';
        else if (st === 'done' || st === 'complete' || st === 'completed' || st === 'finished' || st === 'success' || st === 'ok') status = 'done';
        else if (item.done) status = 'done';
        else status = 'todo';
      }
      return { text: item.text, status: status };
    });
  }

  // ---------------------------------------------------------------- media helpers
  // Hosts whose pages may be embedded via an explicit "embed" URL. A widget can
  // only ever create an iframe pointing at one of these (never an arbitrary host).
  var EMBED_HOSTS = [
    'youtube.com', 'youtube-nocookie.com', 'youtu.be', 'vimeo.com',
    'rutube.ru', 'vk.com', 'vkvideo.ru', 'ok.ru', 'dzen.ru',
    'twitch.tv', 'clips.twitch.tv', 'kick.com',
    'w.soundcloud.com', 'soundcloud.com', 'open.spotify.com', 'music.yandex.ru', 'music.yandex.com'
  ];
  var VIDEO_FILE_RE = /\.(mp4|webm|ogv|mov|m4v)(?:[?#].*)?$/i;
  var VIDEO_URL_RE = /^https?:\/\//i;
  var DATA_IMAGE_RE = /^data:image\//i;
  var DATA_AUDIO_RE = /^data:audio\//i;
  // Where "local:<name>" is served in DSH; the desktop window passes its own file:// media folder.
  var DEFAULT_MEDIA_BASE = '/amadeus-notes/media/';
  var LOCAL_REF_RE = /^local:(.+)$/i;

  function decodePart(s) {
    try { return decodeURIComponent(s); } catch (e) { return s; }
  }

  /** File name inside the plugin media library: never a path, never hidden, never "..". */
  function localMediaName(raw) {
    var m = String(raw == null ? '' : raw).trim().match(LOCAL_REF_RE);
    if (!m) return '';
    var name = m[1].trim();
    if (!name || name.length > 160) return '';
    if (/[\\/\x00-\x1f]/.test(name)) return '';
    if (name.charAt(0) === '.' || name.indexOf('..') >= 0) return '';
    return name;
  }

  /** C:\\…, \\\\server\\… or file:///… — a local file the desktop window can open. */
  function isLocalPath(raw) {
    var s = String(raw == null ? '' : raw).trim();
    return /^file:\/\//i.test(s) || /^[A-Za-z]:[\\/]/.test(s) || /^\\\\[^\\]+\\[^\\]+/.test(s);
  }

  /**
   * Classifies a media reference from widget JSON:
   *   { kind: 'local', name, src } — local:<file> from the plugin media library
   *   { kind: 'path',  src }       — C:\\…, \\\\server\\… or file:///… (desktop window only)
   *   { kind: 'url',   src }       — http(s) URL
   *   { kind: '',      src: '' }
   */
  function classifyMediaSrc(raw) {
    var s = typeof raw === 'string' ? raw.trim() : '';
    if (!s) return { kind: '', src: '' };
    if (/^local:/i.test(s)) {
      var name = localMediaName(s);
      return name ? { kind: 'local', name: name, src: 'local:' + name } : { kind: '', src: '' };
    }
    if (/^https?:\/\//i.test(s)) return parseUrlParts(s) ? { kind: 'url', src: s } : { kind: '', src: '' };
    if (isLocalPath(s)) return { kind: 'path', src: s };
    return { kind: '', src: '' };
  }

  /** C:\\dir\\file → file:///C:/dir/file (also normalises file:///… and UNC paths). */
  function toFileUrl(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    if (/^file:\/\//i.test(s)) {
      var rest = s.replace(/^file:\/\//i, '').replace(/\\/g, '/');
      if (/^[A-Za-z]:/.test(rest)) rest = '/' + rest; // file://C:/x → file:///C:/x
      var parts = rest.split('/');
      var host = parts.shift() || '';
      var segs = [];
      for (var i = 0; i < parts.length; i += 1) {
        segs.push(encodeURIComponent(decodePart(parts[i])).replace(/%3A/gi, ':'));
      }
      return 'file://' + encodeURIComponent(host) + '/' + segs.join('/');
    }
    if (/^[A-Za-z]:[\\/]/.test(s)) {
      var pieces = s.replace(/\\/g, '/').split('/');
      var out = [];
      for (var j = 0; j < pieces.length; j += 1) {
        if (j === 0) out.push(pieces[j]); // "C:"
        else if (pieces[j]) out.push(encodeURIComponent(pieces[j]));
      }
      return 'file:///' + out.join('/');
    }
    if (/^\\\\[^\\]+\\[^\\]+/.test(s)) {
      var bits = s.replace(/^\\\\/, '').replace(/\\/g, '/').split('/');
      var server = bits.shift() || '';
      var tail = [];
      for (var k = 0; k < bits.length; k += 1) if (bits[k]) tail.push(encodeURIComponent(bits[k]));
      return 'file://' + encodeURIComponent(server) + '/' + tail.join('/');
    }
    return '';
  }

  /**
   * Turns a media reference into a URL for the current host:
   *   DSH page       — local:<name> → /amadeus-notes/media/<name>
   *   desktop window — opts.media.base (file://…/media/) and opts.media.files allows C:\\… paths
   * Returns { url, state } with state 'ok' | 'companion' (local path, DSH cannot read it) | 'bad'.
   */
  function resolveMedia(raw, opts) {
    var s = typeof raw === 'string' ? raw.trim() : '';
    if (/^data:/i.test(s)) return { url: s, state: 'ok' };
    var info = classifyMediaSrc(s);
    var media = (opts && opts.media) || {};
    if (!info.kind) return { url: '', state: 'bad' };
    if (info.kind === 'url') return { url: info.src, state: 'ok' };
    if (info.kind === 'local') {
      var base = typeof media.base === 'string' && media.base ? media.base : DEFAULT_MEDIA_BASE;
      if (base.charAt(base.length - 1) !== '/') base += '/';
      return { url: base + encodeURIComponent(info.name), state: 'ok' };
    }
    if (media.files === true) {
      var fileUrl = toFileUrl(info.src);
      return fileUrl ? { url: fileUrl, state: 'ok' } : { url: '', state: 'bad' };
    }
    return { url: '', state: 'companion' };
  }

  // ---------------------------------------------------------------- document helpers
  // A "document" widget shows a file from the media library (local:<name>) or an
  // http(s) URL: Markdown (with mermaid + nested ```widget blocks), a Mermaid diagram,
  // an image, a text/code block, a PDF link or a generic file card. The kind comes
  // from the file extension, so one <input type=file> can attach any file.
  var DOC_TEXT_MAX = 2 * 1024 * 1024;
  var DOC_DEFAULT_MAX_HEIGHT = 420;
  var DOC_MARKDOWN_RE = /^(md|markdown)$/i;
  var DOC_MERMAID_RE = /^(mmd|mermaid)$/i;
  var DOC_PDF_RE = /^pdf$/i;
  var DOC_IMAGE_RE = /^(png|jpe?g|gif|webp|avif|bmp|svg|ico)$/i;
  var DOC_TEXT_RE = /^(txt|log|text|json|jsonc|csv|tsv|ya?ml|xml|html?|ini|cfg|conf|toml|env|css|scss|less|js|mjs|cjs|jsx|tsx?|py|rb|go|rs|java|kt|c|h|cc|cpp|hpp|cs|php|sh|bash|zsh|ps1|bat|cmd|sql|graphql|gql|vue|svelte)$/i;

  /** Lower-case extension of a file ref (local:name, URL, path), '' when there is none. */
  function documentExtension(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    s = s.replace(/[?#].*$/, '').replace(/\\/g, '/');
    var base = s.slice(s.lastIndexOf('/') + 1);
    var dot = base.lastIndexOf('.');
    if (dot <= 0 || dot === base.length - 1) return '';
    return base.slice(dot + 1).toLowerCase();
  }

  /**
   * How a document is displayed:
   *   'markdown' | 'mermaid' | 'image' | 'code' | 'pdf' | 'file'
   */
  function documentKindOf(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (/^data:image\//i.test(s)) return 'image';
    var ext = documentExtension(s);
    if (!ext) return 'file';
    if (DOC_MARKDOWN_RE.test(ext)) return 'markdown';
    if (DOC_MERMAID_RE.test(ext)) return 'mermaid';
    if (DOC_IMAGE_RE.test(ext)) return 'image';
    if (DOC_PDF_RE.test(ext)) return 'pdf';
    if (DOC_TEXT_RE.test(ext)) return 'code';
    return 'file';
  }

  /** Normalised document spec: { url, kind, maxHeight, source? } (source = classifyMediaSrc). */
  function normalizeDocument(spec) {
    var src = spec && typeof spec === 'object' ? spec : {};
    var raw = src.url != null ? src.url : src.src != null ? src.src : src.file != null ? src.file : '';
    var url = typeof raw === 'string' ? raw.trim() : '';
    var maxRaw = finiteNumber(src.maxHeight);
    var maxHeight = maxRaw !== null && maxRaw > 0
      ? Math.min(2000, Math.max(120, Math.round(maxRaw)))
      : DOC_DEFAULT_MAX_HEIGHT;
    if (!url) return { url: '', kind: '', maxHeight: maxHeight };
    if (/^data:image\//i.test(url)) return { url: url, kind: 'image', maxHeight: maxHeight };
    var info = classifyMediaSrc(url);
    if (!info.kind) return { url: '', kind: '', maxHeight: maxHeight };
    return { url: url, kind: documentKindOf(url), maxHeight: maxHeight, source: info };
  }

  function hostAllowed(host, list) {
    var h = String(host || '').toLowerCase().replace(/^www\./, '');
    if (!h) return false;
    for (var i = 0; i < list.length; i += 1) {
      var allowed = list[i];
      if (h === allowed || h.slice(-(allowed.length + 1)) === '.' + allowed) return true;
    }
    return false;
  }

  function parseUrlParts(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!VIDEO_URL_RE.test(s)) return null;
    var Ctor = typeof URL === 'function' ? URL : null;
    if (!Ctor && global && typeof global.URL === 'function') Ctor = global.URL;
    if (Ctor) {
      try {
        var u = new Ctor(s);
        return { host: String(u.hostname || '').toLowerCase(), path: String(u.pathname || ''), query: String(u.search || '') };
      } catch (e) { /* fall through to the regex */ }
    }
    var m = s.match(/^https?:\/\/([^\/?#]+)([^?#]*)(\?[^#]*)?/i);
    if (!m) return null;
    return { host: m[1].toLowerCase().replace(/:\d+$/, ''), path: m[2] || '/', query: m[3] || '' };
  }

  function isYouTubeHost(host) {
    return /^(?:(?:www|m|music)\.)?youtube(?:-nocookie)?\.com$/.test(host) || host === 'youtu.be';
  }

  function youtubeId(parts) {
    var id = '';
    var m;
    if (parts.host === 'youtu.be') {
      m = parts.path.match(/^\/([A-Za-z0-9_-]{6,})/);
      if (m) id = m[1];
    } else {
      m = parts.query.match(/[?&]v=([A-Za-z0-9_-]{6,})/);
      if (m) id = m[1];
      if (!id) {
        m = parts.path.match(/^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{6,})/);
        if (m) id = m[1];
      }
    }
    return /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : '';
  }

  /**
   * Video source resolution: YouTube / Vimeo / Rutube / VK Видео / Ok.ru / Дзен
   * pages become embed URLs, an explicit "embed" is accepted only for EMBED_HOSTS,
   * and direct .mp4/.webm/.ogv/... links play in a <video> element.
   * Returns { mode: 'embed' | 'file' | '', src, provider, start }.
   */
  function normalizeVideo(spec) {
    var src = spec && typeof spec === 'object' ? spec : {};
    var startRaw = finiteNumber(src.start);
    var start = startRaw !== null && startRaw > 0 ? Math.round(startRaw) : 0;

    var rawEmbed = src.embed != null ? src.embed : src.iframe != null ? src.iframe : '';
    var embedUrl = typeof rawEmbed === 'string' ? rawEmbed.trim() : '';
    var embedParts = embedUrl ? parseUrlParts(embedUrl) : null;
    if (embedParts && hostAllowed(embedParts.host, EMBED_HOSTS)) {
      return { mode: 'embed', src: embedUrl, provider: 'embed', start: start };
    }

    var rawUrl = src.url != null ? src.url : src.src != null ? src.src : src.video != null ? src.video : '';
    var url = typeof rawUrl === 'string' ? rawUrl.trim() : '';
    // Local files: "local:<name>" (plugin media library) or a filesystem path (desktop window).
    var localName = localMediaName(url);
    if (localName) return { mode: 'file', src: 'local:' + localName, provider: 'local', start: start };
    if (isLocalPath(url)) return { mode: 'file', src: url, provider: 'path', start: start };
    var parts = url ? parseUrlParts(url) : null;
    if (!parts) return { mode: '', src: '', provider: '', start: start };
    var host = parts.host;
    var m;

    if (isYouTubeHost(host)) {
      var yt = youtubeId(parts);
      if (yt) {
        return {
          mode: 'embed',
          src: 'https://www.youtube-nocookie.com/embed/' + yt + '?rel=0' + (start ? '&start=' + start : ''),
          provider: 'youtube',
          start: start
        };
      }
    }
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      m = parts.path.match(/^\/(?:video\/)?(\d{4,})/);
      if (m) return { mode: 'embed', src: 'https://player.vimeo.com/video/' + m[1], provider: 'vimeo', start: start };
    }
    if (host === 'rutube.ru') {
      m = parts.path.match(/^\/(?:video(?:\/private)?|play\/embed)\/([0-9a-f]{32})/i);
      if (m) return { mode: 'embed', src: 'https://rutube.ru/play/embed/' + m[1].toLowerCase() + '/', provider: 'rutube', start: start };
    }
    if (host === 'vk.com' || host === 'm.vk.com' || host === 'vkvideo.ru' || host === 'm.vkvideo.ru') {
      m = (parts.path + parts.query).match(/video(-?\d+)_(\d+)/);
      if (m) {
        return {
          mode: 'embed',
          src: 'https://vk.com/video_ext.php?oid=' + m[1] + '&id=' + m[2] + '&hd=2',
          provider: 'vk',
          start: start
        };
      }
    }
    if (host === 'ok.ru' || host === 'm.ok.ru') {
      m = parts.path.match(/^\/video\/(\d+)/);
      if (m) return { mode: 'embed', src: 'https://ok.ru/videoembed/' + m[1], provider: 'ok', start: start };
    }
    if (host === 'dzen.ru' || host === 'zen.yandex.ru') {
      m = parts.path.match(/^\/video\/watch\/([A-Za-z0-9_-]+)/);
      if (m) return { mode: 'embed', src: 'https://dzen.ru/embed/' + m[1], provider: 'dzen', start: start };
    }
    if (VIDEO_FILE_RE.test(parts.path) || src.file === true) {
      return { mode: 'file', src: url, provider: 'file', start: start };
    }
    return { mode: '', src: '', provider: '', start: start };
  }

  /**
   * Audio tracks from either "url"/"src" (one track) or "items"/"tracks" (a playlist).
   * Returns [{ src, title, artist, cover }] — only http(s)/data:audio sources and
   * http(s)/data:image covers get through, at most 50 tracks.
   */
  function normalizeAudio(spec) {
    var src = spec && typeof spec === 'object' ? spec : {};
    var out = [];

    function mediaUrl(raw) {
      var s = typeof raw === 'string' ? raw.trim() : '';
      if (!s) return '';
      if (DATA_AUDIO_RE.test(s)) return s;
      var info = classifyMediaSrc(s);
      return info.kind ? info.src : '';
    }

    function imageUrl(raw) {
      var s = typeof raw === 'string' ? raw.trim() : '';
      if (!s) return '';
      if (DATA_IMAGE_RE.test(s)) return s;
      var info = classifyMediaSrc(s);
      return info.kind ? info.src : '';
    }

    function push(srcRaw, titleRaw, artistRaw, coverRaw, fallbackTitle) {
      if (out.length >= 50) return;
      var media = mediaUrl(srcRaw);
      if (!media) return;
      var title = String(titleRaw == null ? '' : titleRaw).trim();
      out.push({
        src: media,
        title: title || fallbackTitle || '',
        artist: String(artistRaw == null ? '' : artistRaw).trim(),
        cover: imageUrl(coverRaw)
      });
    }

    var list = Array.isArray(src.items) ? src.items : Array.isArray(src.tracks) ? src.tracks : null;
    if (list) {
      list.forEach(function (item, index) {
        var fallback = 'Трек ' + (index + 1);
        if (typeof item === 'string') {
          push(item, '', '', '', fallback);
        } else if (item && typeof item === 'object') {
          var url = item.url != null ? item.url : item.src != null ? item.src : item.file != null ? item.file : '';
          push(url, item.title != null ? item.title : item.label, item.artist != null ? item.artist : item.author,
            item.cover != null ? item.cover : item.poster, fallback);
        }
      });
    }
    if (!out.length) {
      var single = src.url != null ? src.url : src.src != null ? src.src : src.audio != null ? src.audio : '';
      push(single, src.track != null ? src.track : src.title, src.artist, src.cover != null ? src.cover : src.poster, 'Аудио');
    }
    return out;
  }

  function ratioOf(items) {
    var total = items.length;
    var done = 0;
    for (var i = 0; i < total; i += 1) if (items[i].done) done += 1;
    return { total: total, done: done, ratio: total ? done / total : 0 };
  }

  /** '#rrggbb' or an accent palette name -> resolved colour, '' when unknown. */
  function accentValue(raw) {
    if (typeof raw !== 'string') return '';
    var s = raw.trim();
    if (ACCENTS[s]) return ACCENTS[s];
    if (/^#[0-9a-fA-F]{3,8}$/.test(s)) return s;
    return '';
  }

  function resolveAccent(spec, opts) {
    // `style.accent` wins over the legacy top-level `accent`.
    var style = spec && spec.style && typeof spec.style === 'object' && !Array.isArray(spec.style) ? spec.style : null;
    var styled = style ? accentValue(style.accent) : '';
    if (styled) return styled;
    var raw = spec && spec.accent;
    if (typeof raw === 'string') {
      if (ACCENTS[raw]) return ACCENTS[raw];
      if (/^#[0-9a-fA-F]{3,8}$/.test(raw)) return raw;
    }
    return (opts && opts.accent) || DEFAULT_ACCENT;
  }

  /** Theme preset by name (unknown names fall back to `default`). */
  function themeOf(name) {
    var n = String(name == null ? '' : name).trim().toLowerCase();
    var t = THEMES[n] || THEMES.default;
    return { name: THEMES[n] ? n : 'default', surface: t.surface, font: t.font, radius: t.radius };
  }

  /** Normalizes `spec.style` ({ accent, font, scale, surface, radius, align }); bad values are dropped. */
  function normalizeBlockStyle(spec) {
    var raw = spec && spec.style;
    var out = { accent: '', font: '', scale: null, surface: '', radius: null, align: '' };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    if (typeof raw.accent === 'string') {
      var a = raw.accent.trim();
      if (ACCENTS[a] || /^#[0-9a-fA-F]{3,8}$/.test(a)) out.accent = a;
    }
    if (typeof raw.font === 'string') {
      var f = raw.font.trim().toLowerCase();
      if (FONTS.indexOf(f) >= 0) out.font = f;
    }
    if (raw.scale !== undefined && raw.scale !== null && raw.scale !== '') {
      var s = Number(raw.scale);
      if (Number.isFinite(s)) out.scale = Math.round(Math.min(SCALE_MAX, Math.max(SCALE_MIN, s)) * 100) / 100;
    }
    if (typeof raw.surface === 'string') {
      var sf = raw.surface.trim().toLowerCase();
      if (SURFACES.indexOf(sf) >= 0) out.surface = sf;
    }
    if (raw.radius !== undefined && raw.radius !== null && raw.radius !== '') {
      var r = Number(raw.radius);
      if (Number.isFinite(r)) out.radius = Math.max(RADIUS_MIN, Math.min(RADIUS_MAX, Math.round(r)));
    }
    if (typeof raw.align === 'string') {
      var al = raw.align.trim().toLowerCase();
      if (ALIGNS.indexOf(al) >= 0) out.align = al;
    }
    return out;
  }

  /** Applies block `style` (with the widget theme as defaults) to a rendered `.aw` card root. */
  function applyBlockStyle(root, spec, opts) {
    if (!root || !root.style) return;
    var st = normalizeBlockStyle(spec);
    var theme = themeOf(opts && opts.theme);
    var widgetFont = opts && typeof opts.font === 'string' ? opts.font.trim().toLowerCase() : '';
    var font = st.font || widgetFont || theme.font;
    if (FONTS.indexOf(font) < 0) font = 'sans';
    var surface = st.surface || theme.surface || 'default';
    if (SURFACES.indexOf(surface) < 0) surface = 'default';
    var radius = st.radius !== null ? st.radius : theme.radius;
    if (root.classList) {
      for (var i = 0; i < STYLE_CLASSES.length; i += 1) root.classList.remove(STYLE_CLASSES[i]);
      if (font === 'mono') root.classList.add('aw-font-mono');
      else if (font === 'serif') root.classList.add('aw-font-serif');
      if (surface !== 'default') root.classList.add('aw-surface-' + surface);
      if (st.align === 'center') root.classList.add('aw-align-center');
    }
    if (radius !== null && radius !== undefined) root.style.borderRadius = radius + 'px';
    // The card scale is block-only: the widget scale zooms the whole Markdown container.
    if (st.scale !== null && Math.abs(st.scale - 1) > 0.001) root.style.zoom = String(st.scale);
    else if (root.style.removeProperty) root.style.removeProperty('zoom');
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
   * Applies a widget action ({ type: 'toggle', index }, { type: 'inc', delta }
   * or { type: 'set', value }) to one fenced block and returns the rewritten
   * block text.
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
    } else if (action.type === 'set') {
      var wanted = Number(action.value);
      if (Number.isFinite(wanted)) {
        var lower = spec.type === 'rating'
          ? (Number.isFinite(Number(spec.min)) ? Number(spec.min) : 0)
          : (Number.isFinite(Number(spec.min)) ? Number(spec.min) : -Infinity);
        var upper = spec.type === 'rating'
          ? (Number.isFinite(Number(spec.max)) ? Number(spec.max) : 5)
          : (Number.isFinite(Number(spec.max)) ? Number(spec.max) : Infinity);
        if (spec.type === 'rating') wanted = Math.round(wanted);
        wanted = Math.max(lower, Math.min(upper, wanted));
        var current = Number(spec.value);
        if (!Number.isFinite(current)) current = 0;
        if (wanted !== current) { spec.value = wanted; changed = true; }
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

  // ---------------------------------------------------------------- mermaid (documents)
  var mermaidLoading = null;
  var mermaidInited = false;
  var mermaidSeq = 0;

  function wantsDark() {
    try {
      if (document.body && document.body.hasAttribute && document.body.hasAttribute('data-ds-dark-theme')) return true;
    } catch (e) { /* ignore */ }
    try {
      if (document.documentElement && document.documentElement.getAttribute && document.documentElement.getAttribute('data-an-dark') === 'true') return true;
    } catch (e) { /* ignore */ }
    try { return !!(global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e2) { /* ignore */ }
    return false;
  }

  function initMermaid() {
    if (mermaidInited || !global.mermaid || typeof global.mermaid.initialize !== 'function') return;
    try {
      global.mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: wantsDark() ? 'dark' : 'default',
        fontFamily: 'inherit',
        themeVariables: { background: 'transparent' }
      });
      mermaidInited = true;
    } catch (e) { /* retry next time */ }
  }

  /**
   * Mermaid for diagrams inside a Markdown document. The desktop window already
   * loads vendor/mermaid.min.js; DSH/mobile pass opts.mermaidSrc to lazy-load it.
   */
  function ensureMermaid(src) {
    if (global.mermaid && typeof global.mermaid.render === 'function') {
      initMermaid();
      return Promise.resolve(global.mermaid);
    }
    if (mermaidLoading) return mermaidLoading;
    var link = typeof src === 'string' ? src.trim() : '';
    if (!link || !hasDom()) return Promise.reject(new Error('mermaid недоступен'));
    mermaidLoading = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = link;
      script.async = true;
      script.dataset.pluginAsset = 'amadeus-notes-mermaid';
      script.onload = function () {
        try {
          if (!global.mermaid || typeof global.mermaid.render !== 'function') throw new Error('mermaid не загрузился');
          initMermaid();
          resolve(global.mermaid);
        } catch (e) { mermaidLoading = null; reject(e); }
      };
      script.onerror = function () { mermaidLoading = null; reject(new Error('Не удалось загрузить mermaid')); };
      document.head.appendChild(script);
    });
    return mermaidLoading;
  }

  function removeStrayMermaid(id) {
    try {
      for (var k = 0; k < 2; k += 1) {
        var stray = document.getElementById((k ? 'd' : '') + id);
        if (stray && stray.parentNode) stray.parentNode.removeChild(stray);
      }
    } catch (e) { /* ignore */ }
  }

  /** Draws every .aw-doc-mermaid block under `root` that has not been drawn yet. */
  function renderMermaidBlocks(root, opts) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    var nodes = root.querySelectorAll('.aw-doc-mermaid:not([data-done])');
    if (!nodes.length) return;
    var list = [];
    for (var i = 0; i < nodes.length; i += 1) list.push(nodes[i]);
    ensureMermaid(opts && opts.mermaidSrc).then(function (mermaid) {
      var chain = Promise.resolve();
      list.forEach(function (node) {
        chain = chain.then(function () {
          if (node.getAttribute('data-done')) return;
          node.setAttribute('data-done', '1');
          var srcNode = node.querySelector('.aw-doc-mermaid-src');
          var text = (srcNode ? srcNode.textContent : '').trim();
          if (!text) {
            node.classList.add('is-error');
            node.appendChild(el('div', 'aw-doc-mermaid-msg', 'Пустая диаграмма'));
            return;
          }
          var id = 'aw-mmd-' + (++mermaidSeq) + '-' + Date.now();
          return mermaid.render(id, text).then(function (res) {
            var svg = res && res.svg ? res.svg : '';
            if (!svg) throw new Error('пустая диаграмма');
            node.innerHTML = svg;
            node.classList.add('is-drawn');
          }).catch(function (e) {
            removeStrayMermaid(id);
            node.classList.add('is-error');
            var msg = el('div', 'aw-doc-mermaid-msg', 'Mermaid: ' + String((e && e.message) || e).split('\n')[0]);
            node.appendChild(msg);
          });
        });
      });
      return chain;
    }, function () {
      for (var j = 0; j < list.length; j += 1) {
        var node = list[j];
        if (node.getAttribute('data-done')) continue;
        node.setAttribute('data-done', '1');
        node.classList.add('is-error');
        node.appendChild(el('div', 'aw-doc-mermaid-msg', 'Не удалось загрузить Mermaid'));
      }
    });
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

  function looksNumeric(raw) {
    if (typeof raw === 'number') return isFinite(raw);
    if (typeof raw !== 'string') return false;
    var s = raw.trim();
    if (!s) return false;
    return /^[-−+]?\s*\d[\d\s\u00a0.,]*%?$/.test(s);
  }

  function cellText(raw) {
    if (raw === null || raw === undefined) return '';
    if (typeof raw === 'number') return fmtNum(raw);
    if (typeof raw === 'object') {
      try { return JSON.stringify(raw); } catch (e) { return String(raw); }
    }
    return String(raw);
  }

  function pctLabel(p) {
    if (!(p > 0)) return '0%';
    if (p >= 99.95) return '100%';
    if (p >= 10) return Math.round(p) + '%';
    return fmtNum(Math.round(p * 10) / 10) + '%';
  }

  function clipLabel(raw, max) {
    var s = String(raw == null ? '' : raw);
    return s.length > max ? s.slice(0, max - 1) + '…' : s;
  }

  function altFor(spec) {
    var alt = spec.alt != null && spec.alt !== '' ? spec.alt
      : spec.caption != null && spec.caption !== '' ? spec.caption
        : spec.title != null && spec.title !== '' ? spec.title : '';
    return alt ? String(alt) : 'Изображение';
  }

  function normalizeZones(raw) {
    var out = [];
    if (Array.isArray(raw)) {
      raw.forEach(function (item) {
        if (item && typeof item === 'object') {
          var tz = item.tz != null ? item.tz : item.zone != null ? item.zone : item.timeZone;
          if (typeof tz === 'string' && tz.trim()) out.push({ label: item.label != null ? String(item.label) : tz.trim(), tz: tz.trim() });
        }
      });
    } else if (raw && typeof raw === 'object') {
      Object.keys(raw).forEach(function (key) {
        var tz = raw[key];
        if (typeof tz === 'string' && tz.trim()) out.push({ label: key, tz: tz.trim() });
      });
    }
    return out;
  }

  function makeZoneFormatter(tz, withSeconds) {
    try {
      if (typeof Intl === 'undefined' || !Intl.DateTimeFormat) return null;
      var opts = { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
      if (withSeconds) opts.second = '2-digit';
      return new Intl.DateTimeFormat('ru-RU', opts);
    } catch (e) { return null; }
  }

  function formatZoneTime(fmt, date) {
    if (!fmt) return '—';
    try {
      if (typeof fmt.formatToParts === 'function') {
        var parts = fmt.formatToParts(date);
        var h = '', m = '', s = '';
        for (var i = 0; i < parts.length; i += 1) {
          if (parts[i].type === 'hour') h = parts[i].value;
          else if (parts[i].type === 'minute') m = parts[i].value;
          else if (parts[i].type === 'second') s = parts[i].value;
        }
        if (h && m) return h + ':' + m + (s ? ':' + s : '');
      }
      return fmt.format(date);
    } catch (e) { return '—'; }
  }

  function pathPoint(cx, cy, r, angle) {
    return { x: cx + Math.sin(angle) * r, y: cy - Math.cos(angle) * r };
  }

  function wedgePath(cx, cy, r, a0, a1) {
    var sweep = a1 - a0;
    if (sweep >= Math.PI * 2 - 1e-6) {
      var top = pathPoint(cx, cy, r, 0);
      var bottom = pathPoint(cx, cy, r, Math.PI);
      return 'M ' + top.x.toFixed(2) + ' ' + top.y.toFixed(2) +
        ' A ' + r + ' ' + r + ' 0 1 1 ' + bottom.x.toFixed(2) + ' ' + bottom.y.toFixed(2) +
        ' A ' + r + ' ' + r + ' 0 1 1 ' + top.x.toFixed(2) + ' ' + top.y.toFixed(2) + ' Z';
    }
    var start = pathPoint(cx, cy, r, a0);
    var end = pathPoint(cx, cy, r, a1);
    var large = sweep > Math.PI ? 1 : 0;
    return 'M ' + cx + ' ' + cy + ' L ' + start.x.toFixed(2) + ' ' + start.y.toFixed(2) +
      ' A ' + r + ' ' + r + ' 0 ' + large + ' 1 ' + end.x.toFixed(2) + ' ' + end.y.toFixed(2) + ' Z';
  }

  // Empty-state hints shared by the display views.
  var HINT_NO_ITEMS = 'Нет данных. Добавьте в JSON: "items": [{ "label": "Пн", "value": 12 }]';
  var HINT_NO_PIE = 'Нет данных. Добавьте в JSON: "items": [{ "label": "А", "value": 3 }]';
  var HINT_NO_VALUE = 'Укажите число: "value": 72';
  var HINT_NO_HEAT = 'Нет данных. Добавьте в JSON: "items": [{ "date": "2026-12-25", "value": 3 }]';
  var HINT_NO_ROWS = 'Нет строк. Добавьте в JSON: "rows": [["Иван", 12]]';
  var HINT_NO_LINKS = 'Добавьте ссылки: "items": [{ "label": "Документация", "url": "https://..." }]';
  var HINT_NO_IMAGE = 'Укажите ссылку: "url": "https://..." (или "local:имя.png" из медиатеки)';
  var HINT_NO_VIDEO = 'Укажите видео: "url": "https://www.youtube.com/watch?v=..." или файл .mp4/.webm (или "local:имя.mp4")';
  var HINT_NO_AUDIO = 'Укажите трек: "url": "https://...mp3" или плейлист "items": [{ "title": "…", "url": "https://…" }] (или "local:имя.mp3")';
  var HINT_LOCAL_WINDOW = 'Локальный файл откроется только в окне на рабочем столе. Для DSH загрузите его в медиатеку (📎 в редакторе) и укажите local:имя.';

  function localOnlyNote(raw) {
    var box = el('div', 'aw-empty aw-local-note');
    box.appendChild(el('span', null, HINT_LOCAL_WINDOW));
    if (raw) box.appendChild(el('span', 'aw-local-path', String(raw)));
    return box;
  }
  var HINT_NO_STEPS = 'Добавьте шаги: "items": [{ "text": "Первый шаг", "status": "done" }]';
  var HINT_NO_DOCUMENT = 'Укажите файл: "url": "local:notes.md" или "url": "https://…/файл.md" (поддерживаются .md, .mmd, .svg, .txt, .json, .pdf и другие файлы)';

  // Colour palette for pie slices: derived from the accent via colour-mix so it
  // follows the theme. Custom item colors are applied inline and win over this.
  var PIE_MIX = [
    'var(--aw-a,#4d6bfe)',
    'color-mix(in srgb,var(--aw-a,#4d6bfe) 64%,#22c55e)',
    'color-mix(in srgb,var(--aw-a,#4d6bfe) 52%,#f59e0b)',
    'color-mix(in srgb,var(--aw-a,#4d6bfe) 46%,#06b6d4)',
    'color-mix(in srgb,var(--aw-a,#4d6bfe) 52%,#f43f5e)',
    'color-mix(in srgb,var(--aw-a,#4d6bfe) 44%,#8b5cf6)',
    'color-mix(in srgb,var(--aw-a,#4d6bfe) 40%,#f97316)',
    'color-mix(in srgb,var(--aw-a,#4d6bfe) 38%,#64748b)'
  ];
  var PIE_PALETTE_CSS = (function () {
    var out = '.aw-pie{';
    var m, n;
    for (m = 0; m < PIE_MIX.length; m += 1) out += '--aw-seg-' + m + ':' + PIE_MIX[m] + ';';
    out += '}';
    for (n = 0; n < PIE_MIX.length; n += 1) {
      out += '.aw-pie-seg.aw-seg-' + n + '{stroke:var(--aw-seg-' + n + ')}';
      out += '.aw-pie-wedge.aw-seg-' + n + '{fill:var(--aw-seg-' + n + ')}';
      out += '.aw-pie-dot.aw-seg-' + n + '{background:var(--aw-seg-' + n + ')}';
    }
    return out;
  })();

  // ---------------------------------------------------------------- css
  var CSS = [
    '.aw{position:relative;margin:0;padding:14px 16px;border-radius:16px;border:.5px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 26%,var(--aw-line,rgba(15,17,21,.10)));background:linear-gradient(160deg,color-mix(in srgb,var(--aw-a,#4d6bfe) 9%,var(--aw-panel,#fff)) 0%,var(--aw-panel,#fff) 72%);color:var(--aw-ink,#15171c);font-family:"Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased;box-sizing:border-box;opacity:0;transform:translateY(4px);transition:opacity .26s ease,transform .26s ease}',
    '.aw.aw-in{opacity:1;transform:none}',
    '.aw *{box-sizing:border-box}',
    // block style (`style`): surface, font, alignment (radius/scale are set inline by applyBlockStyle)
    '.aw-surface-plain{background:transparent;border-color:var(--aw-line,rgba(15,17,21,.10));box-shadow:none}',
    '.aw-surface-soft{background:color-mix(in srgb,var(--aw-a,#4d6bfe) 5%,var(--aw-panel,#fff));border-color:transparent}',
    '.aw-surface-glass{background:color-mix(in srgb,var(--aw-panel,#fff) 60%,transparent);-webkit-backdrop-filter:blur(14px) saturate(1.2);backdrop-filter:blur(14px) saturate(1.2);border-color:color-mix(in srgb,var(--aw-a,#4d6bfe) 24%,transparent)}',
    '.aw-surface-neon{background:linear-gradient(160deg,color-mix(in srgb,var(--aw-a,#4d6bfe) 22%,var(--aw-panel,#fff)),var(--aw-panel,#fff) 78%);border-color:color-mix(in srgb,var(--aw-a,#4d6bfe) 55%,transparent);box-shadow:0 0 0 1px color-mix(in srgb,var(--aw-a,#4d6bfe) 22%,transparent),0 10px 32px color-mix(in srgb,var(--aw-a,#4d6bfe) 26%,transparent)}',
    '.aw-font-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}',
    '.aw-font-serif{font-family:Georgia,"Times New Roman",serif}',
    '.aw-align-center{text-align:center}',
    '.aw-title{font-size:14px;font-weight:650;letter-spacing:-.01em;line-height:1.3;margin-bottom:10px}',
    '.aw-title:empty{display:none}',
    '.aw-empty{font-size:12px;line-height:1.45;color:var(--aw-muted,#8b909e);padding:2px 0}',
    '.aw-local-note{display:flex;flex-direction:column;gap:4px}',
    '.aw-local-path{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10.5px;color:var(--aw-muted,#8b909e);overflow-wrap:anywhere}',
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
    // line chart
    '.aw-line-head{display:flex;align-items:baseline;gap:10px;margin-bottom:8px}',
    '.aw-line-head .aw-title{margin-bottom:0;flex:1;min-width:0}',
    '.aw-line-last{flex:none;display:flex;align-items:baseline;gap:3px;line-height:1}',
    '.aw-line-last b{font-size:19px;font-weight:750;letter-spacing:-.02em;font-variant-numeric:tabular-nums}',
    '.aw-line-last span{font-size:11px;font-weight:550;color:var(--aw-muted,#8b909e)}',
    '.aw-line-last span:empty{display:none}',
    '.aw-line-chart{min-height:52px}',
    '.aw-line-svg{display:block;width:100%;height:auto}',
    '.aw-line-grid{stroke:var(--aw-line,rgba(15,17,21,.10));stroke-width:1;stroke-dasharray:3 4}',
    '.aw-line-area{fill:var(--aw-a,#4d6bfe);fill-opacity:.15;transition:fill-opacity .7s ease .1s}',
    '.aw-line-stroke{fill:none;stroke:var(--aw-a,#4d6bfe);stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round;transition:stroke-dashoffset .85s cubic-bezier(.22,.9,.25,1)}',
    '.aw-line-dot{fill:var(--aw-a,#4d6bfe);stroke:var(--aw-panel,#fff);stroke-width:1.5;opacity:1;transition:opacity .35s ease .5s}',
    '.aw-line-x,.aw-line-y{fill:var(--aw-muted,#8b909e);font-size:8.5px;font-family:inherit;font-weight:550}',
    // pie
    PIE_PALETTE_CSS,
    '.aw-pie-wrap{display:flex;align-items:center;gap:16px;flex-wrap:wrap}',
    '.aw-pie-dial{position:relative;flex:none;width:104px;height:104px;margin:2px 0}',
    '.aw-pie-svg{display:block;width:104px;height:104px}',
    '.aw-pie-seg{fill:none;stroke-width:12;stroke-linecap:butt;transition:stroke-dasharray .8s cubic-bezier(.22,.9,.25,1),opacity .3s ease}',
    '.aw-pie-wedge{stroke:var(--aw-panel,#fff);stroke-width:.8;transform-box:fill-box;transform-origin:center;transition:transform .5s cubic-bezier(.22,.9,.25,1),opacity .3s ease}',
    '.aw-pie-mid{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;pointer-events:none;text-align:center}',
    '.aw-pie-mid b{font-size:15px;font-weight:750;letter-spacing:-.02em;font-variant-numeric:tabular-nums;max-width:72px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.aw-pie-mid em{font-style:normal;font-size:9px;font-weight:600;color:var(--aw-muted,#8b909e);margin-top:3px;letter-spacing:.04em;text-transform:uppercase}',
    '.aw-pie-mid em:empty{display:none}',
    '.aw-pie-legend{flex:1;min-width:128px;display:flex;flex-direction:column;gap:5px}',
    '.aw-pie-row{display:flex;align-items:center;gap:7px;font-size:11.5px;line-height:1.3;min-width:0}',
    '.aw-pie-dot{flex:none;width:9px;height:9px;border-radius:3px}',
    '.aw-pie-lab{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.aw-pie-val{flex:none;font-weight:650;font-variant-numeric:tabular-nums;color:var(--aw-ink2,#4a4f5e)}',
    '.aw-pie-pct{flex:none;width:38px;text-align:right;color:var(--aw-muted,#8b909e);font-variant-numeric:tabular-nums}',
    // gauge
    '.aw-gauge-svg{display:block;width:100%;max-width:230px;height:auto;margin:0 auto}',
    '.aw-gauge-bg{fill:none;stroke:var(--aw-chip2,rgba(15,17,21,.09));stroke-width:11;stroke-linecap:round}',
    '.aw-gauge-fg{fill:none;stroke:var(--aw-a,#4d6bfe);stroke-width:11;stroke-linecap:round;transition:stroke-dashoffset .9s cubic-bezier(.22,.9,.25,1)}',
    '.aw-gauge-mid{display:flex;align-items:baseline;justify-content:center;gap:4px;margin-top:-12px;line-height:1}',
    '.aw-gauge-mid b{font-size:32px;font-weight:750;letter-spacing:-.03em;font-variant-numeric:tabular-nums}',
    '.aw-gauge-mid span{font-size:12.5px;font-weight:550;color:var(--aw-muted,#8b909e)}',
    '.aw-gauge-label{text-align:center;font-size:12px;color:var(--aw-ink2,#4a4f5e);margin-top:5px}',
    '.aw-gauge-label:empty{display:none}',
    // heatmap
    '.aw-hm-scroll{overflow-x:auto;padding:1px 0 3px}',
    '.aw-hm-inner{display:inline-block;vertical-align:top}',
    '.aw-hm-months{display:grid;grid-auto-flow:column;column-gap:3px;height:12px;margin-bottom:4px;font-size:9px;font-weight:600;line-height:12px;color:var(--aw-muted,#8b909e)}',
    '.aw-hm-lab{white-space:nowrap;overflow:visible}',
    '.aw-hm-grid{display:grid;grid-auto-flow:column;grid-template-rows:repeat(7,11px);grid-auto-columns:11px;gap:3px}',
    '.aw-hm-cell{display:block;width:11px;height:11px;border-radius:2.5px;background:var(--aw-chip2,rgba(15,17,21,.09));opacity:0;transform:scale(.55);transition:opacity .28s ease,transform .28s ease}',
    '.aw-hm-grid.is-in .aw-hm-cell{opacity:1;transform:none}',
    '.aw-hm-cell[data-level="1"],.aw-hm-key[data-level="1"]{background:color-mix(in srgb,var(--aw-a,#4d6bfe) 22%,var(--aw-panel,#fff))}',
    '.aw-hm-cell[data-level="2"],.aw-hm-key[data-level="2"]{background:color-mix(in srgb,var(--aw-a,#4d6bfe) 42%,var(--aw-panel,#fff))}',
    '.aw-hm-cell[data-level="3"],.aw-hm-key[data-level="3"]{background:color-mix(in srgb,var(--aw-a,#4d6bfe) 68%,var(--aw-panel,#fff))}',
    '.aw-hm-cell[data-level="4"],.aw-hm-key[data-level="4"]{background:var(--aw-a,#4d6bfe)}',
    '.aw-hm-legend{display:flex;align-items:center;justify-content:flex-end;gap:4px;margin-top:8px;font-size:10px;color:var(--aw-muted,#8b909e)}',
    '.aw-hm-key{display:inline-block;width:9px;height:9px;border-radius:2px;background:var(--aw-chip2,rgba(15,17,21,.09))}',
    '.aw-heatmap .aw-empty{margin-top:8px}',
    // clock
    '.aw-clock-time{font-size:36px;font-weight:750;letter-spacing:-.03em;line-height:1;font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1}',
    '.aw-clock-date{font-size:12px;color:var(--aw-ink2,#4a4f5e);margin-top:5px}',
    '.aw-clock-date:empty{display:none}',
    '.aw-clock-label{font-size:11.5px;color:var(--aw-muted,#8b909e);margin-top:2px}',
    '.aw-clock-label:empty{display:none}',
    '.aw-clock-zones{margin-top:11px;padding-top:9px;border-top:.5px solid color-mix(in srgb,var(--aw-line,rgba(15,17,21,.10)) 80%,transparent);display:flex;flex-direction:column;gap:5px}',
    '.aw-clock-zones:empty{display:none}',
    '.aw-clock-zone{display:flex;align-items:baseline;gap:10px;font-size:12px}',
    '.aw-clock-zlab{flex:1;min-width:0;color:var(--aw-ink2,#4a4f5e);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.aw-clock-ztime{flex:none;font-weight:650;font-variant-numeric:tabular-nums;letter-spacing:-.01em}',
    // table
    '.aw-table-scroll{overflow-x:auto;margin:0 -2px;padding:0 2px}',
    '.aw-tbl{width:100%;border-collapse:collapse;font-size:12.5px;line-height:1.4}',
    '.aw-tbl th{text-align:left;font-size:9.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--aw-muted,#8b909e);padding:2px 8px 6px;white-space:nowrap;border-bottom:.5px solid var(--aw-line,rgba(15,17,21,.10))}',
    '.aw-tbl th:first-child,.aw-tbl td:first-child{padding-left:4px}',
    '.aw-tbl th:last-child,.aw-tbl td:last-child{padding-right:4px}',
    '.aw-tbl td{padding:6px 8px;border-bottom:.5px solid color-mix(in srgb,var(--aw-line,rgba(15,17,21,.10)) 70%,transparent);vertical-align:top;overflow-wrap:anywhere}',
    '.aw-tbl tr:last-child td{border-bottom:none}',
    '.aw-tbl .aw-num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}',
    // links
    '.aw-link-list{display:flex;flex-direction:column;gap:5px}',
    '.aw-link{display:flex;flex-direction:column;gap:1px;padding:7px 10px;border-radius:11px;border:.5px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 18%,var(--aw-line,rgba(15,17,21,.10)));background:color-mix(in srgb,var(--aw-a,#4d6bfe) 5%,var(--aw-panel,#fff));text-decoration:none;color:inherit;transition:background .14s,border-color .14s}',
    '.aw-link:hover{background:color-mix(in srgb,var(--aw-a,#4d6bfe) 11%,var(--aw-panel,#fff));border-color:color-mix(in srgb,var(--aw-a,#4d6bfe) 38%,var(--aw-line,rgba(15,17,21,.10)))}',
    '.aw-link-top{display:flex;align-items:baseline;gap:5px;min-width:0}',
    '.aw-link-label{min-width:0;font-size:12.5px;font-weight:650;line-height:1.35;color:var(--aw-ink,#15171c);overflow-wrap:anywhere}',
    '.aw-link-arrow{flex:none;font-size:10px;color:var(--aw-a,#4d6bfe);line-height:1}',
    '.aw-link-host{font-size:10.5px;color:var(--aw-muted,#8b909e);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.aw-link-note{font-size:11px;color:var(--aw-ink2,#4a4f5e);margin-top:2px;overflow-wrap:anywhere}',
    // image
    '.aw-image-wrap{position:relative}',
    '.aw-image-link{display:block;text-decoration:none;color:inherit}',
    '.aw-image-img{display:block;width:100%;max-height:220px;object-fit:cover;border-radius:12px;border:.5px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 16%,var(--aw-line,rgba(15,17,21,.10)));background:var(--aw-chip,rgba(15,17,21,.055))}',
    '.aw-image-cap{font-size:11.5px;color:var(--aw-muted,#8b909e);margin-top:7px;line-height:1.4;overflow-wrap:anywhere}',
    '.aw-image-cap:empty{display:none}',
    '.aw-image-err{display:none;padding:14px;border-radius:12px;border:.5px dashed color-mix(in srgb,var(--aw-a,#4d6bfe) 30%,var(--aw-line,rgba(15,17,21,.10)));font-size:11.5px;color:var(--aw-muted,#8b909e);text-align:center}',
    '.aw-image-wrap.is-broken .aw-image-err{display:block}',
    '.aw-image-wrap.is-broken .aw-image-link{display:none}',
    // video
    '.aw-video-body{display:flex;flex-direction:column}',
    '.aw-video-wrap{position:relative;width:100%;aspect-ratio:16/9;border-radius:12px;overflow:hidden;border:.5px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 16%,var(--aw-line,rgba(15,17,21,.10)));background:#000}',
    '.aw-video-iframe,.aw-video-el{display:block;width:100%;height:100%;border:0;background:#000}',
    '.aw-video-cap{font-size:11.5px;color:var(--aw-muted,#8b909e);margin-top:7px;line-height:1.4;overflow-wrap:anywhere}',
    '.aw-video-cap:empty{display:none}',
    '.aw-video-err{display:none;position:absolute;inset:0;align-items:center;justify-content:center;padding:14px;background:color-mix(in srgb,var(--aw-panel,#fff) 92%,transparent);font-size:11.5px;color:var(--aw-muted,#8b909e);text-align:center}',
    '.aw-video-wrap.is-broken .aw-video-err{display:flex}',
    // audio
    '.aw-audio-card{display:flex;flex-direction:column;gap:10px}',
    '.aw-audio-head{display:flex;align-items:center;gap:11px;min-width:0}',
    '.aw-audio-cover{flex:none;width:46px;height:46px;border-radius:11px;object-fit:cover;border:.5px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 20%,var(--aw-line,rgba(15,17,21,.10)));background:var(--aw-chip,rgba(15,17,21,.055))}',
    '.aw-audio-meta{display:flex;flex-direction:column;gap:1px;min-width:0}',
    '.aw-audio-nowtitle{font-size:13px;font-weight:650;line-height:1.3;color:var(--aw-ink,#15171c);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.aw-audio-nowartist{font-size:11.5px;line-height:1.35;color:var(--aw-muted,#8b909e);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.aw-audio-nowartist:empty{display:none}',
    '.aw-audio-el{display:block;width:100%;height:38px;border-radius:10px}',
    '.aw-audio-list{display:flex;flex-direction:column;gap:4px}',
    '.aw-audio-trk{display:flex;align-items:center;gap:9px;width:100%;padding:7px 9px;margin:0;border:.5px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 16%,var(--aw-line,rgba(15,17,21,.10)));border-radius:10px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;transition:background .14s,border-color .14s}',
    '.aw-audio-trk:hover{background:color-mix(in srgb,var(--aw-a,#4d6bfe) 8%,var(--aw-panel,#fff))}',
    '.aw-audio-trk:focus-visible{outline:2px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 55%,transparent);outline-offset:1px}',
    '.aw-audio-trk.is-on{border-color:color-mix(in srgb,var(--aw-a,#4d6bfe) 46%,var(--aw-line,rgba(15,17,21,.10)));background:color-mix(in srgb,var(--aw-a,#4d6bfe) 11%,var(--aw-panel,#fff))}',
    '.aw-audio-num{flex:none;width:18px;height:18px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;color:var(--aw-muted,#8b909e);background:var(--aw-chip,rgba(15,17,21,.055))}',
    '.aw-audio-trk.is-on .aw-audio-num{background:var(--aw-a,#4d6bfe);color:#fff}',
    '.aw-audio-txt{display:flex;flex-direction:column;gap:1px;min-width:0}',
    '.aw-audio-tname{font-size:12.5px;font-weight:600;line-height:1.3;color:var(--aw-ink,#15171c);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.aw-audio-tartist{font-size:11px;line-height:1.3;color:var(--aw-muted,#8b909e);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.aw-audio-err{font-size:11.5px;color:#dc2626}',
    '.aw-audio-err:empty{display:none}',
    // document
    '.aw-doc-body{display:flex;flex-direction:column;gap:8px}',
    '.aw-doc-note{font-size:12px;line-height:1.45;color:var(--aw-muted,#8b909e);padding:4px 0}',
    '.aw-doc-error{display:flex;flex-direction:column;gap:3px;padding:10px 12px;border-radius:12px;border:.5px dashed color-mix(in srgb,#dc2626 34%,transparent);background:color-mix(in srgb,#dc2626 5%,var(--aw-panel,#fff))}',
    '.aw-doc-error-title{font-size:12.5px;font-weight:650;color:#dc2626}',
    '.aw-doc-error-msg{font-size:11.5px;color:var(--aw-ink2,#4a4f5e);overflow-wrap:anywhere}',
    '.aw-doc-scroll{overflow:auto;max-height:420px;border-radius:12px;border:.5px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 16%,var(--aw-line,rgba(15,17,21,.10)));background:color-mix(in srgb,var(--aw-panel,#fff) 92%,var(--aw-a,#4d6bfe));-webkit-overflow-scrolling:touch}',
    '.aw-doc-content{padding:12px 14px;font-size:12.5px;line-height:1.55;color:var(--aw-ink,#15171c);overflow-wrap:anywhere}',
    '.aw-doc-content>:first-child{margin-top:0}',
    '.aw-doc-content>:last-child{margin-bottom:0}',
    '.aw-doc-content h1{font-size:17px;font-weight:700;line-height:1.3;margin:14px 0 8px;padding-bottom:5px;border-bottom:.5px solid var(--aw-line,rgba(15,17,21,.10))}',
    '.aw-doc-content h2{font-size:15px;font-weight:680;line-height:1.3;margin:14px 0 7px}',
    '.aw-doc-content h3{font-size:13.5px;font-weight:650;line-height:1.35;margin:12px 0 6px}',
    '.aw-doc-content h4{font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--aw-muted,#8b909e);margin:12px 0 6px}',
    '.aw-doc-content p{margin:0 0 9px}',
    '.aw-doc-content ul,.aw-doc-content ol{margin:0 0 9px;padding-left:20px}',
    '.aw-doc-content li{margin:2px 0}',
    '.aw-doc-content a{color:var(--aw-a,#4d6bfe);text-decoration:none}',
    '.aw-doc-content a:hover{text-decoration:underline}',
    '.aw-doc-content code{padding:1px 5px;border-radius:5px;background:var(--aw-chip,rgba(15,17,21,.055));font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px}',
    '.aw-doc-code{margin:0 0 9px;padding:10px 12px;border-radius:10px;background:var(--aw-chip,rgba(15,17,21,.055));font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;line-height:1.5;white-space:pre;overflow:auto;max-width:100%}',
    '.aw-doc-code code{padding:0;border-radius:0;background:transparent;font-size:inherit}',
    '.aw-doc-content>pre.aw-doc-code{margin:0}',
    '.aw-doc-content blockquote{margin:0 0 9px;padding:2px 0 2px 11px;border-left:3px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 45%,transparent);color:var(--aw-ink2,#4a4f5e)}',
    '.aw-doc-content hr{border:none;border-top:.5px solid var(--aw-line,rgba(15,17,21,.10));margin:12px 0}',
    '.aw-doc-table-wrap{overflow-x:auto;margin:0 0 9px}',
    '.aw-doc-content table{width:100%;border-collapse:collapse;font-size:12px}',
    '.aw-doc-content th{text-align:left;font-size:10px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--aw-muted,#8b909e);padding:3px 8px 6px;border-bottom:.5px solid var(--aw-line,rgba(15,17,21,.10));white-space:nowrap}',
    '.aw-doc-content td{padding:6px 8px;border-bottom:.5px solid color-mix(in srgb,var(--aw-line,rgba(15,17,21,.10)) 70%,transparent);vertical-align:top}',
    '.aw-doc-content tr:last-child td{border-bottom:none}',
    '.aw-doc-task{display:flex;align-items:flex-start;gap:7px;list-style:none;margin-left:-16px}',
    '.aw-doc-check{flex:none;width:15px;height:15px;margin-top:1px;border-radius:4px;border:1.5px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 55%,var(--aw-muted,#8b909e));display:inline-flex;align-items:center;justify-content:center;font-size:9px;font-weight:800;line-height:1;color:#fff}',
    '.aw-doc-task.is-done .aw-doc-check{background:var(--aw-a,#4d6bfe);border-color:var(--aw-a,#4d6bfe)}',
    '.aw-doc-task.is-done>span:last-child{color:var(--aw-muted,#8b909e);text-decoration:line-through}',
    '.aw-doc-img{display:block;max-width:100%;height:auto;border-radius:8px}',
    '.aw-doc-mermaid{overflow-x:auto;margin:8px 0;padding:6px 0}',
    '.aw-doc-mermaid svg{display:block;max-width:100%;height:auto;margin:0 auto}',
    '.aw-doc-mermaid-src{margin:0;padding:10px 12px;border-radius:10px;background:var(--aw-chip,rgba(15,17,21,.055));font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere}',
    '.aw-doc-mermaid-msg{margin-top:6px;font-size:11px;color:var(--aw-muted,#8b909e)}',
    '.aw-doc-widget{margin:8px 0}',
    '.aw-doc-scroll .aw{margin:8px 0}',
    '.aw-doc-image{display:flex;flex-direction:column;gap:6px}',
    '.aw-doc-image .aw-doc-img{width:100%;max-height:420px;object-fit:contain;border-radius:12px;border:.5px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 16%,var(--aw-line,rgba(15,17,21,.10)))}',
    '.aw-doc-file{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;border:.5px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 20%,var(--aw-line,rgba(15,17,21,.10)));background:color-mix(in srgb,var(--aw-a,#4d6bfe) 6%,var(--aw-panel,#fff))}',
    '.aw-doc-file-meta{min-width:0;flex:1;display:flex;flex-direction:column;gap:1px}',
    '.aw-doc-file-name{font-size:12.5px;font-weight:650;line-height:1.35;overflow-wrap:anywhere}',
    '.aw-doc-file-kind{font-size:10.5px;color:var(--aw-muted,#8b909e)}',
    '.aw-doc-dl{flex:none;display:inline-flex;align-items:center;padding:5px 10px;border-radius:9px;border:.5px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 34%,transparent);background:color-mix(in srgb,var(--aw-a,#4d6bfe) 12%,var(--aw-panel,#fff));color:var(--aw-a,#4d6bfe);font-size:11.5px;font-weight:650;text-decoration:none;white-space:nowrap}',
    '.aw-doc-dl:hover{background:color-mix(in srgb,var(--aw-a,#4d6bfe) 20%,var(--aw-panel,#fff))}',
    '.aw-doc-cap{font-size:11.5px;color:var(--aw-muted,#8b909e);line-height:1.4;overflow-wrap:anywhere}',
    '.aw-doc-cap:empty{display:none}',
    // rating
    '.aw-rating-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
    '.aw-rating-stars{display:flex;align-items:center;gap:2px;margin-left:-5px}',
    '.aw-star{display:inline-flex;align-items:center;justify-content:center;padding:5px;margin:0;border:none;border-radius:9px;background:transparent;color:color-mix(in srgb,var(--aw-ink,#15171c) 17%,transparent);cursor:pointer;line-height:0;transition:color .16s ease,transform .14s ease,background .14s ease}',
    '.aw-star svg{display:block;width:22px;height:22px;transform-origin:center}',
    '.aw-star svg path{fill:currentColor}',
    '.aw-star:not([disabled]):hover{color:color-mix(in srgb,var(--aw-a,#4d6bfe) 60%,#fff);transform:scale(1.1)}',
    '.aw-star:not([disabled]):focus-visible{outline:2px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 55%,transparent);outline-offset:1px}',
    '.aw-star[disabled]{cursor:default}',
    '.aw-star.is-on{color:var(--aw-a,#4d6bfe)}',
    '.aw-rating.aw-in .aw-star.is-on svg{animation:aw-star-pop .34s cubic-bezier(.22,.9,.25,1)}',
    '@keyframes aw-star-pop{0%{transform:scale(.55)}60%{transform:scale(1.2)}100%{transform:scale(1)}}',
    '.aw-rating-num{font-size:12.5px;font-weight:650;color:var(--aw-ink2,#4a4f5e);font-variant-numeric:tabular-nums;white-space:nowrap}',
    '.aw-rating-label{font-size:11.5px;color:var(--aw-muted,#8b909e);margin-top:6px}',
    '.aw-rating-label:empty{display:none}',
    // steps
    '.aw-steps-list{display:flex;flex-direction:column}',
    '.aw-step{position:relative;display:flex;align-items:flex-start;gap:10px;padding-bottom:13px}',
    '.aw-step:last-child{padding-bottom:0}',
    '.aw-step:not(:last-child)::before{content:"";position:absolute;left:8px;top:19px;bottom:1px;width:2px;border-radius:2px;background:var(--aw-chip2,rgba(15,17,21,.09));transform:scaleY(0);transform-origin:top;transition:transform .45s cubic-bezier(.22,.9,.25,1)}',
    '.aw-steps-list.is-in .aw-step:not(:last-child)::before{transform:scaleY(1)}',
    '.aw-step.is-done:not(:last-child)::before{background:var(--aw-a,#4d6bfe)}',
    '.aw-step-mark{position:relative;z-index:1;flex:none;width:18px;height:18px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;line-height:1;background:var(--aw-panel,#fff);border:1.5px solid color-mix(in srgb,var(--aw-a,#4d6bfe) 34%,var(--aw-muted,#8b909e));color:#fff;transition:background .2s ease,border-color .2s ease}',
    '.aw-step.is-done .aw-step-mark{background:var(--aw-a,#4d6bfe);border-color:var(--aw-a,#4d6bfe)}',
    '.aw-step.is-active .aw-step-mark{border-color:var(--aw-a,#4d6bfe);animation:aw-step-pulse 1.7s ease-out infinite}',
    '.aw-step.is-active .aw-step-mark::after{content:"";position:absolute;inset:3px;border-radius:50%;background:var(--aw-a,#4d6bfe)}',
    '@keyframes aw-step-pulse{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--aw-a,#4d6bfe) 45%,transparent)}70%{box-shadow:0 0 0 7px transparent}100%{box-shadow:0 0 0 0 transparent}}',
    '.aw-step-text{font-size:12.5px;line-height:1.4;padding-top:1px;min-width:0;overflow-wrap:anywhere;color:var(--aw-muted,#8b909e);transition:color .2s ease}',
    '.aw-step.is-done .aw-step-text{color:var(--aw-ink2,#4a4f5e)}',
    '.aw-step.is-active .aw-step-text{color:var(--aw-a,#4d6bfe);font-weight:650}',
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

  // ---------------------------------------------------------------- display views
  function createLine(spec, state, prev) {
    var root = el('div', 'aw aw-line');
    root.dataset.type = 'line';
    root.style.setProperty('--aw-a', resolveAccent(spec, state.opts));
    var head = el('div', 'aw-line-head');
    var titleNode = el('div', 'aw-title');
    var lastWrap = el('div', 'aw-line-last');
    var lastVal = el('b');
    var lastUnit = el('span');
    lastWrap.appendChild(lastVal);
    lastWrap.appendChild(lastUnit);
    head.appendChild(titleNode);
    head.appendChild(lastWrap);
    root.appendChild(head);
    var chart = el('div', 'aw-line-chart');
    root.appendChild(chart);

    var curSpec = spec;
    var pending = null;

    function paint(nextSpec, animate) {
      curSpec = nextSpec;
      pending = null;
      root.style.setProperty('--aw-a', resolveAccent(nextSpec, state.opts));
      titleNode.textContent = nextSpec.title ? String(nextSpec.title) : '';
      chart.textContent = '';
      lastVal.textContent = '';
      lastUnit.textContent = '';
      var items = normalizeBars(nextSpec.items);
      if (!items.length) {
        lastWrap.style.display = 'none';
        chart.appendChild(el('div', 'aw-empty', HINT_NO_ITEMS));
        return;
      }
      lastWrap.style.display = '';
      var last = items[items.length - 1];
      lastVal.textContent = fmtNum(last.value);
      lastUnit.textContent = nextSpec.unit != null && nextSpec.unit !== '' ? String(nextSpec.unit) : '';

      var W = 300, H = 110;
      var x0 = 38, x1 = 286, yTop = 12, yBase = 88;
      var plotW = x1 - x0, plotH = yBase - yTop;
      var vals = items.map(function (it) { return it.value; });
      var lo = Math.min.apply(null, vals);
      var hi = Math.max.apply(null, vals);
      var specMin = finiteNumber(nextSpec.min);
      var specMax = finiteNumber(nextSpec.max);
      if (specMin !== null) lo = specMin;
      if (specMax !== null) hi = specMax;
      if (!(hi > lo)) {
        if (hi === lo && lo !== 0) {
          var pad = Math.abs(lo) * 0.1 || 1;
          lo -= pad;
          hi += pad;
        } else {
          hi = lo + 1;
        }
      }
      var px = function (i) { return items.length === 1 ? (x0 + x1) / 2 : x0 + (plotW * i) / (items.length - 1); };
      var py = function (v) {
        var r = (v - lo) / (hi - lo);
        if (!Number.isFinite(r)) r = 0;
        r = Math.max(0, Math.min(1, r));
        return yBase - r * plotH;
      };
      var fx = function (p) { return p.x.toFixed(1) + ' ' + p.y.toFixed(1); };
      var pts = items.map(function (it, i) { return { x: px(i), y: py(it.value) }; });

      var svg = svgEl('svg', { class: 'aw-line-svg', viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true' });
      svg.appendChild(svgEl('line', { class: 'aw-line-grid', x1: x0, y1: yBase, x2: x1 + 5, y2: yBase }));
      var area = null;
      if (pts.length > 1) {
        var areaD = 'M ' + fx(pts[0]);
        for (var p = 1; p < pts.length; p += 1) areaD += ' L ' + fx(pts[p]);
        areaD += ' L ' + pts[pts.length - 1].x.toFixed(1) + ' ' + yBase + ' L ' + pts[0].x.toFixed(1) + ' ' + yBase + ' Z';
        area = svgEl('path', { class: 'aw-line-area', d: areaD });
        svg.appendChild(area);
      }
      var stroke = svgEl('polyline', { class: 'aw-line-stroke', points: pts.map(fx).join(' ') });
      var len = 0;
      for (var q = 1; q < pts.length; q += 1) {
        len += Math.sqrt(Math.pow(pts[q].x - pts[q - 1].x, 2) + Math.pow(pts[q].y - pts[q - 1].y, 2));
      }
      if (!(len > 0)) len = 1;
      svg.appendChild(stroke);
      var dots = [];
      var dotR = items.length > 24 ? 2 : 3;
      pts.forEach(function (pt) {
        var dot = svgEl('circle', { class: 'aw-line-dot', cx: pt.x.toFixed(1), cy: pt.y.toFixed(1), r: dotR });
        svg.appendChild(dot);
        dots.push(dot);
      });

      var labelIdx = [];
      if (items.length <= 5) {
        for (var li = 0; li < items.length; li += 1) labelIdx.push(li);
      } else {
        for (var k = 0; k < 5; k += 1) {
          var idx = Math.round((k * (items.length - 1)) / 4);
          if (labelIdx.indexOf(idx) < 0) labelIdx.push(idx);
        }
      }
      labelIdx.forEach(function (idx) {
        var txt = svgEl('text', { class: 'aw-line-x', x: px(idx).toFixed(1), y: 103, 'text-anchor': 'middle' });
        txt.textContent = clipLabel(items[idx].label, 8);
        svg.appendChild(txt);
      });
      var yTopText = svgEl('text', { class: 'aw-line-y', x: 32, y: yTop + 3, 'text-anchor': 'end' });
      yTopText.textContent = fmtNum(hi);
      svg.appendChild(yTopText);
      var yBaseText = svgEl('text', { class: 'aw-line-y', x: 32, y: yBase + 3, 'text-anchor': 'end' });
      yBaseText.textContent = fmtNum(lo);
      svg.appendChild(yBaseText);
      chart.appendChild(svg);

      var reduced = prefersReduced();
      if (!reduced) {
        stroke.style.strokeDasharray = len.toFixed(1) + ' ' + len.toFixed(1);
        stroke.style.strokeDashoffset = len.toFixed(1);
        if (area) area.style.fillOpacity = '0';
        dots.forEach(function (d) { d.style.opacity = '0'; });
      }
      var finish = function () {
        if (!state.alive) return;
        stroke.style.strokeDashoffset = '0';
        if (area) area.style.fillOpacity = '';
        dots.forEach(function (d) { d.style.opacity = ''; });
      };
      if (animate) {
        if (reduced) finish();
        else raf(finish);
      } else if (!reduced) {
        pending = finish;
      }
    }

    paint(spec, false);

    return {
      type: 'line',
      el: root,
      canUpdate: function () { return true; },
      reveal: function () {
        if (!pending) return;
        var fn = pending;
        pending = null;
        raf(fn);
      },
      update: function (nextSpec) { paint(nextSpec, true); },
      destroy: function () { pending = null; }
    };
  }

  function createPie(spec, state, prev) {
    var root = el('div', 'aw aw-pie');
    root.dataset.type = 'pie';
    root.style.setProperty('--aw-a', resolveAccent(spec, state.opts));
    var titleNode = el('div', 'aw-title');
    root.appendChild(titleNode);
    var wrap = el('div', 'aw-pie-wrap');
    root.appendChild(wrap);

    var curSpec = spec;
    var pending = null;

    function paint(nextSpec, animate) {
      curSpec = nextSpec;
      pending = null;
      root.style.setProperty('--aw-a', resolveAccent(nextSpec, state.opts));
      titleNode.textContent = nextSpec.title ? String(nextSpec.title) : '';
      wrap.textContent = '';
      wrap.style.display = '';
      var items = normalizePie(nextSpec.items);
      var total = 0;
      items.forEach(function (it) { if (it.value > 0) total += it.value; });
      if (!items.length || !(total > 0)) {
        wrap.appendChild(el('div', 'aw-empty', HINT_NO_PIE));
        return;
      }
      var donut = nextSpec.donut !== false;
      var unit = nextSpec.unit != null && nextSpec.unit !== '' ? String(nextSpec.unit) : '';
      var reduced = prefersReduced();
      var finishers = [];
      var visibleCount = 0;
      items.forEach(function (it) { if (it.value > 0) visibleCount += 1; });
      var dial = el('div', 'aw-pie-dial');
      var svg = svgEl('svg', { class: 'aw-pie-svg', viewBox: '0 0 64 64', 'aria-hidden': 'true' });
      dial.appendChild(svg);

      if (donut) {
        var R = 22;
        var C = 2 * Math.PI * R;
        var group = svgEl('g', { transform: 'rotate(-90 32 32)' });
        svg.appendChild(group);
        var offset = 0;
        items.forEach(function (item, i) {
          if (!(item.value > 0)) return;
          var p = item.value / total;
          var full = p * C;
          var len = visibleCount > 1 ? Math.max(0, full - 1.8) : full;
          var seg = svgEl('circle', {
            class: 'aw-pie-seg aw-seg-' + (i % PIE_MIX.length),
            cx: 32, cy: 32, r: R,
            'stroke-dashoffset': (-offset).toFixed(2)
          });
          if (item.color) seg.style.stroke = item.color;
          var finalDash = len.toFixed(2) + ' ' + C.toFixed(2);
          if (reduced) {
            seg.style.strokeDasharray = finalDash;
          } else {
            seg.style.strokeDasharray = '0 ' + C.toFixed(2);
            seg.style.opacity = '0';
          }
          group.appendChild(seg);
          finishers.push(function () {
            seg.style.strokeDasharray = finalDash;
            seg.style.opacity = '';
          });
          offset += full;
        });
        var mid = el('div', 'aw-pie-mid');
        mid.appendChild(el('b', '', fmtNum(total)));
        mid.appendChild(el('em', '', unit));
        dial.appendChild(mid);
      } else {
        var R2 = 28;
        var a0 = 0;
        items.forEach(function (item, i) {
          if (!(item.value > 0)) return;
          var p2 = item.value / total;
          var a1 = a0 + p2 * Math.PI * 2;
          var wedge = svgEl('path', { class: 'aw-pie-wedge aw-seg-' + (i % PIE_MIX.length), d: wedgePath(32, 32, R2, a0, a1) });
          if (item.color) wedge.style.fill = item.color;
          if (!reduced) {
            wedge.style.opacity = '0';
            wedge.style.transform = 'scale(.55)';
          }
          svg.appendChild(wedge);
          finishers.push(function () {
            wedge.style.opacity = '';
            wedge.style.transform = '';
          });
          a0 = a1;
        });
      }

      var legend = el('div', 'aw-pie-legend');
      items.forEach(function (item, i) {
        var row = el('div', 'aw-pie-row');
        var dot = el('span', 'aw-pie-dot aw-seg-' + (i % PIE_MIX.length));
        if (item.color) dot.style.background = item.color;
        row.appendChild(dot);
        row.appendChild(el('span', 'aw-pie-lab', item.label || '—'));
        row.appendChild(el('span', 'aw-pie-val', fmtNum(item.value) + (unit ? ' ' + unit : '')));
        var pct = item.value > 0 ? (item.value / total) * 100 : 0;
        row.appendChild(el('span', 'aw-pie-pct', pctLabel(pct)));
        legend.appendChild(row);
      });
      wrap.appendChild(dial);
      wrap.appendChild(legend);

      var finish = function () {
        if (!state.alive) return;
        for (var i = 0; i < finishers.length; i += 1) finishers[i]();
      };
      if (animate) {
        if (reduced) finish();
        else raf(finish);
      } else if (!reduced) {
        pending = finish;
      }
    }

    paint(spec, false);

    return {
      type: 'pie',
      el: root,
      canUpdate: function () { return true; },
      reveal: function () {
        if (!pending) return;
        var fn = pending;
        pending = null;
        raf(fn);
      },
      update: function (nextSpec) { paint(nextSpec, true); },
      destroy: function () { pending = null; }
    };
  }

  var GAUGE_D = 'M 12 60 A 48 48 0 0 1 108 60';
  var GAUGE_L = Math.PI * 48;

  function gaugeRange(spec) {
    var min = finiteNumber(spec.min);
    var max = finiteNumber(spec.max);
    if (min === null) min = 0;
    if (max === null) max = 100;
    if (!(max > min)) max = min + 1;
    return { min: min, max: max };
  }

  function gaugeFraction(spec) {
    var range = gaugeRange(spec);
    var raw = finiteNumber(spec.value);
    if (raw === null) return 0;
    var v = Math.max(range.min, Math.min(range.max, raw));
    return (v - range.min) / (range.max - range.min);
  }

  function createGauge(spec, state, prev) {
    var root = el('div', 'aw aw-gauge');
    root.dataset.type = 'gauge';
    root.style.setProperty('--aw-a', resolveAccent(spec, state.opts));
    var titleNode = el('div', 'aw-title');
    root.appendChild(titleNode);
    var body = el('div', 'aw-gauge-body');
    root.appendChild(body);

    var svg = svgEl('svg', { class: 'aw-gauge-svg', viewBox: '0 0 120 68', 'aria-hidden': 'true' });
    svg.appendChild(svgEl('path', { class: 'aw-gauge-bg', d: GAUGE_D }));
    var fg = svgEl('path', { class: 'aw-gauge-fg', d: GAUGE_D });
    fg.style.strokeDasharray = GAUGE_L.toFixed(2);
    svg.appendChild(fg);
    var mid = el('div', 'aw-gauge-mid');
    var valNode = el('b');
    var unitNode = el('span');
    mid.appendChild(valNode);
    mid.appendChild(unitNode);
    var labelNode = el('div', 'aw-gauge-label');
    var hintNode = el('div', 'aw-empty', HINT_NO_VALUE);
    hintNode.style.display = 'none';
    body.appendChild(svg);
    body.appendChild(mid);
    body.appendChild(labelNode);
    body.appendChild(hintNode);

    var curSpec = spec;
    var first = true;
    var targetFrac = 0;
    var startFrac = prev && prev.type === 'gauge' ? gaugeFraction(prev) : 0;
    fg.style.strokeDashoffset = (GAUGE_L * (1 - startFrac)).toFixed(2);

    function paint(nextSpec, animate) {
      curSpec = nextSpec;
      root.style.setProperty('--aw-a', resolveAccent(nextSpec, state.opts));
      titleNode.textContent = nextSpec.title ? String(nextSpec.title) : '';
      var raw = finiteNumber(nextSpec.value);
      var hasVal = raw !== null;
      svg.style.display = hasVal ? '' : 'none';
      mid.style.display = hasVal ? '' : 'none';
      hintNode.style.display = hasVal ? 'none' : '';
      if (!hasVal) {
        labelNode.style.display = 'none';
        targetFrac = 0;
        return;
      }
      labelNode.style.display = '';
      var range = gaugeRange(nextSpec);
      var v = Math.max(range.min, Math.min(range.max, raw));
      var unit = nextSpec.unit != null && nextSpec.unit !== '' ? String(nextSpec.unit) : '';
      valNode.textContent = fmtNum(v);
      unitNode.textContent = unit;
      unitNode.style.display = unit ? '' : 'none';
      labelNode.textContent = nextSpec.label != null && nextSpec.label !== '' ? String(nextSpec.label) : '';
      targetFrac = (v - range.min) / (range.max - range.min);
      if (animate) fg.style.strokeDashoffset = (GAUGE_L * (1 - targetFrac)).toFixed(2);
    }

    paint(spec, false);

    return {
      type: 'gauge',
      el: root,
      canUpdate: function () { return true; },
      reveal: function () {
        if (!first) return;
        first = false;
        raf(function () {
          if (!state.alive) return;
          fg.style.strokeDashoffset = (GAUGE_L * (1 - targetFrac)).toFixed(2);
        });
      },
      update: function (nextSpec) { paint(nextSpec, true); },
      destroy: function () {}
    };
  }

  function createHeatmap(spec, state, prev) {
    var root = el('div', 'aw aw-heatmap');
    root.dataset.type = 'heatmap';
    root.style.setProperty('--aw-a', resolveAccent(spec, state.opts));
    var titleNode = el('div', 'aw-title');
    root.appendChild(titleNode);
    var scroll = el('div', 'aw-hm-scroll');
    root.appendChild(scroll);
    var hintNode = el('div', 'aw-empty', HINT_NO_HEAT);
    root.appendChild(hintNode);
    var legend = el('div', 'aw-hm-legend');
    legend.appendChild(el('span', '', 'меньше'));
    for (var lv = 0; lv <= 4; lv += 1) {
      var key = el('i', 'aw-hm-key');
      key.setAttribute('data-level', String(lv));
      legend.appendChild(key);
    }
    legend.appendChild(el('span', '', 'больше'));
    root.appendChild(legend);

    var curSpec = spec;
    var pending = null;
    var MONTHS = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

    function paint(nextSpec, animate) {
      curSpec = nextSpec;
      pending = null;
      root.style.setProperty('--aw-a', resolveAccent(nextSpec, state.opts));
      titleNode.textContent = nextSpec.title ? String(nextSpec.title) : '';
      scroll.textContent = '';
      var hm = normalizeHeatmap(nextSpec);
      var inner = el('div', 'aw-hm-inner');
      var months = el('div', 'aw-hm-months');
      months.style.gridTemplateColumns = 'repeat(' + hm.weeks + ', 11px)';
      var grid = el('div', 'aw-hm-grid');
      var monthLabels = [];
      for (var c = 0; c < hm.weeks; c += 1) monthLabels.push('');
      var prevMonth = -1;
      for (var col = 0; col < hm.weeks; col += 1) {
        var monday = hm.cells[col * 7];
        if (!monday) continue;
        var dt = parseYmdLocal(monday.date);
        if (!dt) continue;
        var theMonth = dt.getMonth();
        if (theMonth !== prevMonth) {
          monthLabels[col] = MONTHS[theMonth] || '';
          prevMonth = theMonth;
        }
      }
      monthLabels.forEach(function (label) {
        months.appendChild(el('span', 'aw-hm-lab', label));
      });
      var hasData = false;
      hm.cells.forEach(function (cell, index) {
        if (cell.value > 0) hasData = true;
        var node = el('i', 'aw-hm-cell');
        node.setAttribute('data-level', String(cell.level));
        node.setAttribute('title', cell.date + ': ' + fmtNum(cell.value));
        // Small left-to-right stagger: one column after another.
        node.style.transitionDelay = Math.min(420, Math.floor(index / 7) * 22) + 'ms';
        grid.appendChild(node);
      });
      inner.appendChild(months);
      inner.appendChild(grid);
      scroll.appendChild(inner);
      hintNode.style.display = hasData ? 'none' : '';
      var reduced = prefersReduced();
      if (animate) {
        if (reduced) grid.classList.add('is-in');
        else raf(function () { if (state.alive) grid.classList.add('is-in'); });
      } else if (!reduced) {
        pending = function () { grid.classList.add('is-in'); };
      } else {
        grid.classList.add('is-in');
      }
    }

    paint(spec, false);

    return {
      type: 'heatmap',
      el: root,
      canUpdate: function () { return true; },
      reveal: function () {
        if (!pending) return;
        var fn = pending;
        pending = null;
        raf(fn);
      },
      update: function (nextSpec) { paint(nextSpec, true); },
      destroy: function () { pending = null; }
    };
  }

  function createClock(spec, state) {
    var root = el('div', 'aw aw-clock');
    root.dataset.type = 'clock';
    root.style.setProperty('--aw-a', resolveAccent(spec, state.opts));
    var titleNode = el('div', 'aw-title');
    root.appendChild(titleNode);
    var timeNode = el('div', 'aw-clock-time', '--:--');
    root.appendChild(timeNode);
    var dateNode = el('div', 'aw-clock-date');
    root.appendChild(dateNode);
    var labelNode = el('div', 'aw-clock-label');
    root.appendChild(labelNode);
    var zonesWrap = el('div', 'aw-clock-zones');
    root.appendChild(zonesWrap);

    var curSpec = spec;
    var zoneRows = [];
    var dateFmt = null;
    var withSeconds = true;
    var showDate = true;
    var timeoutId = null;
    var intervalId = null;

    function buildDateFmt() {
      try {
        if (typeof Intl !== 'undefined' && Intl.DateTimeFormat) {
          return new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
        }
      } catch (e) { /* ignore: date line is optional */ }
      return null;
    }

    function formatDateLine(date) {
      if (!dateFmt) return '';
      try { return dateFmt.format(date); } catch (e) { return ''; }
    }

    function buildZones(nextSpec) {
      zonesWrap.textContent = '';
      zoneRows = [];
      normalizeZones(nextSpec.zones).forEach(function (zone) {
        var row = el('div', 'aw-clock-zone');
        row.appendChild(el('span', 'aw-clock-zlab', zone.label));
        var tm = el('span', 'aw-clock-ztime', '—');
        row.appendChild(tm);
        zonesWrap.appendChild(row);
        zoneRows.push({ time: tm, fmt: makeZoneFormatter(zone.tz, withSeconds) });
      });
    }

    function tick() {
      var now = new Date();
      timeNode.textContent = pad2(now.getHours()) + ':' + pad2(now.getMinutes()) + (withSeconds ? ':' + pad2(now.getSeconds()) : '');
      dateNode.textContent = showDate ? formatDateLine(now) : '';
      for (var i = 0; i < zoneRows.length; i += 1) {
        zoneRows[i].time.textContent = formatZoneTime(zoneRows[i].fmt, now);
      }
    }

    function stopTimers() {
      if (timeoutId !== null) { clearTimeout(timeoutId); timeoutId = null; }
      if (intervalId !== null) { clearInterval(intervalId); intervalId = null; }
    }

    function paint(nextSpec) {
      curSpec = nextSpec;
      root.style.setProperty('--aw-a', resolveAccent(nextSpec, state.opts));
      titleNode.textContent = nextSpec.title ? String(nextSpec.title) : '';
      withSeconds = nextSpec.seconds !== false;
      showDate = nextSpec.date !== false;
      dateFmt = buildDateFmt();
      labelNode.textContent = nextSpec.label != null && nextSpec.label !== '' ? String(nextSpec.label) : '';
      buildZones(nextSpec);
      tick();
    }

    paint(spec);

    // Align the first tick to the wall-clock second, then tick every second.
    var delay = 1000 - (Date.now() % 1000);
    timeoutId = setTimeout(function () {
      timeoutId = null;
      if (!state.alive) return;
      tick();
      intervalId = setInterval(function () {
        if (!state.alive) { stopTimers(); return; }
        tick();
      }, 1000);
    }, delay + 8);

    return {
      type: 'clock',
      el: root,
      canUpdate: function () { return true; },
      update: function (nextSpec) { paint(nextSpec); },
      destroy: function () {
        state.alive = false;
        stopTimers();
      }
    };
  }

  function createTable(spec, state) {
    var root = el('div', 'aw aw-table');
    root.dataset.type = 'table';
    root.style.setProperty('--aw-a', resolveAccent(spec, state.opts));
    var titleNode = el('div', 'aw-title');
    root.appendChild(titleNode);
    var scroll = el('div', 'aw-table-scroll');
    root.appendChild(scroll);

    var curSpec = spec;

    function paint(nextSpec) {
      curSpec = nextSpec;
      root.style.setProperty('--aw-a', resolveAccent(nextSpec, state.opts));
      titleNode.textContent = nextSpec.title ? String(nextSpec.title) : '';
      scroll.textContent = '';
      var rows = Array.isArray(nextSpec.rows) ? nextSpec.rows : [];
      if (!rows.length) {
        scroll.appendChild(el('div', 'aw-empty', HINT_NO_ROWS));
        return;
      }
      var columns = Array.isArray(nextSpec.columns) && nextSpec.columns.length
        ? nextSpec.columns.map(function (c) { return String(c); })
        : null;
      if (!columns) {
        var firstRow = rows[0];
        if (firstRow && typeof firstRow === 'object' && !Array.isArray(firstRow)) columns = Object.keys(firstRow);
      }
      var tbl = el('table', 'aw-tbl');
      var headRow = null;
      if (columns && columns.length) {
        var thead = el('thead');
        headRow = el('tr');
        columns.forEach(function (colName) {
          headRow.appendChild(el('th', '', colName));
        });
        thead.appendChild(headRow);
        tbl.appendChild(thead);
      }
      var tbody = el('tbody');
      var colNumeric = [];
      rows.forEach(function (row) {
        var tr = el('tr');
        var cells;
        if (columns && columns.length) {
          if (Array.isArray(row)) cells = columns.map(function (_, j) { return row[j]; });
          else if (row && typeof row === 'object') cells = columns.map(function (c) { return row[c]; });
          else cells = [row];
        } else if (Array.isArray(row)) {
          cells = row;
        } else if (row && typeof row === 'object') {
          cells = Object.keys(row).map(function (k) { return row[k]; });
        } else {
          cells = [row];
        }
        cells.forEach(function (raw, j) {
          var td = el('td');
          var num = looksNumeric(raw);
          var text = cellText(raw);
          if (text !== '') {
            if (colNumeric[j] === undefined) colNumeric[j] = num;
            else colNumeric[j] = colNumeric[j] && num;
          }
          if (num) td.className = 'aw-num';
          td.textContent = text;
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      tbl.appendChild(tbody);
      if (headRow) {
        for (var h = 0; h < headRow.children.length; h += 1) {
          if (colNumeric[h]) headRow.children[h].className = 'aw-num';
        }
      }
      scroll.appendChild(tbl);
    }

    paint(spec);

    return {
      type: 'table',
      el: root,
      canUpdate: function () { return true; },
      update: function (nextSpec) { paint(nextSpec); },
      destroy: function () {}
    };
  }

  function createLinks(spec, state, prev) {
    var root = el('div', 'aw aw-links');
    root.dataset.type = 'links';
    root.style.setProperty('--aw-a', resolveAccent(spec, state.opts));
    var titleNode = el('div', 'aw-title');
    root.appendChild(titleNode);
    var list = el('div', 'aw-link-list');
    root.appendChild(list);

    var curSpec = spec;

    function paint(nextSpec) {
      curSpec = nextSpec;
      root.style.setProperty('--aw-a', resolveAccent(nextSpec, state.opts));
      titleNode.textContent = nextSpec.title ? String(nextSpec.title) : '';
      list.textContent = '';
      var links = normalizeLinks(nextSpec.items);
      if (!links.length) {
        list.appendChild(el('div', 'aw-empty', HINT_NO_LINKS));
        return;
      }
      links.forEach(function (item) {
        var link = el('a', 'aw-link');
        link.setAttribute('href', item.url);
        link.setAttribute('target', '_blank');
        link.setAttribute('rel', 'noopener noreferrer');
        var host = hostOfUrl(item.url);
        var ownLabel = item.label && item.label !== item.url;
        var top = el('span', 'aw-link-top');
        top.appendChild(el('span', 'aw-link-label', ownLabel ? item.label : (host || item.url)));
        var arrow = el('span', 'aw-link-arrow', '↗');
        arrow.setAttribute('aria-hidden', 'true');
        top.appendChild(arrow);
        link.appendChild(top);
        if (ownLabel && host) link.appendChild(el('span', 'aw-link-host', host));
        if (item.note) link.appendChild(el('span', 'aw-link-note', item.note));
        link.addEventListener('click', function (ev) {
          // Navigation still happens; only keep the click from reaching the enclosing block.
          if (ev && ev.stopPropagation) ev.stopPropagation();
        });
        list.appendChild(link);
      });
    }

    paint(spec);

    return {
      type: 'links',
      el: root,
      canUpdate: function () { return true; },
      update: function (nextSpec) { paint(nextSpec); },
      destroy: function () {}
    };
  }

  function createImage(spec, state, prev) {
    var root = el('div', 'aw aw-image');
    root.dataset.type = 'image';
    root.style.setProperty('--aw-a', resolveAccent(spec, state.opts));
    var titleNode = el('div', 'aw-title');
    root.appendChild(titleNode);
    var body = el('div', 'aw-image-body');
    root.appendChild(body);

    var curSpec = spec;

    function paint(nextSpec) {
      curSpec = nextSpec;
      root.style.setProperty('--aw-a', resolveAccent(nextSpec, state.opts));
      titleNode.textContent = nextSpec.title ? String(nextSpec.title) : '';
      body.textContent = '';
      var rawUrl = nextSpec.url != null ? nextSpec.url : nextSpec.src;
      var url = typeof rawUrl === 'string' ? rawUrl.trim() : '';
      var resolved = url ? resolveMedia(url, state.opts) : { url: '', state: 'bad' };
      if (/^data:/i.test(url) && !DATA_IMAGE_RE.test(url)) resolved = { url: '', state: 'bad' };
      if (resolved.state === 'companion') {
        body.appendChild(localOnlyNote(url));
        return;
      }
      if (!resolved.url) {
        body.appendChild(el('div', 'aw-empty', HINT_NO_IMAGE));
        return;
      }
      var wrap = el('div', 'aw-image-wrap');
      var err = el('div', 'aw-image-err');
      var img = el('img', 'aw-image-img');
      img.setAttribute('loading', 'lazy');
      img.setAttribute('decoding', 'async');
      img.setAttribute('alt', altFor(nextSpec));
      img.addEventListener('error', function () {
        if (!state.alive) return;
        wrap.classList.add('is-broken');
        img.style.display = 'none';
        err.textContent = 'Не удалось загрузить изображение';
      });
      img.setAttribute('src', resolved.url);
      var href = typeof nextSpec.href === 'string' ? nextSpec.href.trim() : '';
      if (/^https?:\/\//i.test(href)) {
        var link = el('a', 'aw-image-link');
        link.setAttribute('href', href);
        link.setAttribute('target', '_blank');
        link.setAttribute('rel', 'noopener noreferrer');
        link.appendChild(img);
        link.addEventListener('click', function (ev) {
          if (ev && ev.stopPropagation) ev.stopPropagation();
        });
        wrap.appendChild(link);
      } else {
        wrap.appendChild(img);
      }
      wrap.appendChild(err);
      wrap.appendChild(el('div', 'aw-image-cap', nextSpec.caption != null ? String(nextSpec.caption) : ''));
      body.appendChild(wrap);
    }

    paint(spec);

    return {
      type: 'image',
      el: root,
      canUpdate: function () { return true; },
      update: function (nextSpec) { paint(nextSpec); },
      destroy: function () {}
    };
  }

  function createVideo(spec, state, prev) {
    var root = el('div', 'aw aw-video');
    root.dataset.type = 'video';
    root.style.setProperty('--aw-a', resolveAccent(spec, state.opts));
    var titleNode = el('div', 'aw-title');
    root.appendChild(titleNode);
    var body = el('div', 'aw-video-body');
    root.appendChild(body);

    var curKey = '';
    var capNode = null;

    function stop(ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); }
    root.addEventListener('click', stop);

    function ratioOfSpec(nextSpec) {
      var raw = typeof nextSpec.ratio === 'string' ? nextSpec.ratio.trim() : '';
      var m = raw.match(/^(\d+(?:\.\d+)?)\s*[:\/]\s*(\d+(?:\.\d+)?)$/);
      if (!m) return '16 / 9';
      var w = Number(m[1]), h = Number(m[2]);
      if (!(w > 0) || !(h > 0) || w > 10 || h > 10) return '16 / 9';
      return w + ' / ' + h;
    }

    function posterOf(nextSpec) {
      var raw = nextSpec.poster != null ? nextSpec.poster : '';
      var s = typeof raw === 'string' ? raw.trim() : '';
      if (!s) return '';
      if (DATA_IMAGE_RE.test(s)) return s;
      var m = resolveMedia(s, state.opts);
      return m.state === 'ok' ? m.url : '';
    }

    function captionOf(nextSpec) {
      return nextSpec.caption != null ? String(nextSpec.caption) : '';
    }

    function paint(nextSpec) {
      root.style.setProperty('--aw-a', resolveAccent(nextSpec, state.opts));
      titleNode.textContent = nextSpec.title ? String(nextSpec.title) : '';
      var info = normalizeVideo(nextSpec);
      var resolved = info.mode === 'file' ? resolveMedia(info.src, state.opts) : { url: info.src, state: 'ok' };
      var ratio = ratioOfSpec(nextSpec);
      var key = [
        info.mode, info.src, resolved.url, resolved.state, String(info.start || 0), ratio, posterOf(nextSpec),
        nextSpec.loop === true ? 'l' : '', (nextSpec.muted === true || nextSpec.autoplay === true) ? 'm' : '',
        nextSpec.autoplay === true ? 'a' : ''
      ].join('\n');
      // Same media: leave the player alone so its playback is not restarted.
      if (key === curKey) {
        if (capNode) capNode.textContent = captionOf(nextSpec);
        return;
      }
      curKey = key;
      body.textContent = '';
      capNode = null;
      if (!info.mode) {
        body.appendChild(el('div', 'aw-empty', HINT_NO_VIDEO));
        return;
      }
      if (resolved.state === 'companion') {
        body.appendChild(localOnlyNote(info.src));
        return;
      }
      if (!resolved.url) {
        body.appendChild(el('div', 'aw-empty', HINT_NO_VIDEO));
        return;
      }
      var wrap = el('div', 'aw-video-wrap');
      wrap.style.aspectRatio = ratio;
      var errNode = el('div', 'aw-video-err');
      if (info.mode === 'embed') {
        var frame = el('iframe', 'aw-video-iframe');
        frame.setAttribute('src', resolved.url);
        frame.setAttribute('title', nextSpec.title ? String(nextSpec.title) : 'Видео');
        frame.setAttribute('loading', 'lazy');
        // "allow" already carries fullscreen; an extra allowfullscreen attribute only logs a warning.
        frame.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen');
        frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
        wrap.appendChild(frame);
      } else {
        var video = el('video', 'aw-video-el');
        video.setAttribute('controls', '');
        video.setAttribute('playsinline', '');
        video.setAttribute('preload', 'metadata');
        var poster = posterOf(nextSpec);
        if (poster) video.setAttribute('poster', poster);
        if (nextSpec.loop === true) video.setAttribute('loop', '');
        if (nextSpec.muted === true || nextSpec.autoplay === true) video.setAttribute('muted', '');
        if (nextSpec.autoplay === true) video.setAttribute('autoplay', '');
        if (info.start > 0) {
          video.addEventListener('loadedmetadata', function () {
            if (!state.alive) return;
            try {
              if (isFinite(video.duration) && info.start < video.duration) video.currentTime = info.start;
            } catch (e) { /* ignore */ }
          });
        }
        video.addEventListener('error', function () {
          if (!state.alive) return;
          wrap.classList.add('is-broken');
          errNode.textContent = 'Не удалось загрузить видео';
        });
        video.setAttribute('src', resolved.url);
        wrap.appendChild(video);
      }
      wrap.appendChild(errNode);
      body.appendChild(wrap);
      capNode = el('div', 'aw-video-cap', captionOf(nextSpec));
      body.appendChild(capNode);
    }

    paint(spec);

    return {
      type: 'video',
      el: root,
      canUpdate: function () { return true; },
      update: function (nextSpec) { paint(nextSpec); },
      destroy: function () {}
    };
  }

  function createAudio(spec, state, prev) {
    var root = el('div', 'aw aw-audio');
    root.dataset.type = 'audio';
    root.style.setProperty('--aw-a', resolveAccent(spec, state.opts));
    var titleNode = el('div', 'aw-title');
    root.appendChild(titleNode);
    var body = el('div', 'aw-audio-body');
    root.appendChild(body);

    var curSpec = spec;
    var curKey = '';
    var curTracks = [];
    var curIndex = 0;
    var curAudio = null;
    var curCover = null;
    var curNowTitle = null;
    var curNowArtist = null;
    var curList = null;
    var curErr = null;

    function stop(ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); }
    root.addEventListener('click', stop);

    function trackTitle(track, index) {
      return track.title || 'Трек ' + (index + 1);
    }

    function tryPlay(audio) {
      if (!audio) return;
      try {
        var p = audio.play();
        if (p && typeof p.then === 'function') p.then(function () {}, function () { /* blocked or broken src */ });
      } catch (e) { /* ignore */ }
    }

    function playIndex(index, shouldPlay) {
      if (!curAudio || !curTracks.length) return;
      if (index < 0 || index >= curTracks.length) return;
      curIndex = index;
      var track = curTracks[index];
      curAudio.setAttribute('src', track.src);
      if (curNowTitle) curNowTitle.textContent = trackTitle(track, index);
      if (curNowArtist) curNowArtist.textContent = track.artist || '';
      if (curCover) {
        if (track.cover) {
          curCover.setAttribute('src', track.cover);
          curCover.style.display = '';
        } else {
          curCover.removeAttribute('src');
          curCover.style.display = 'none';
        }
      }
      if (curList) {
        var rows = curList.querySelectorAll('.aw-audio-trk');
        for (var i = 0; i < rows.length; i += 1) {
          if (i === index) rows[i].classList.add('is-on');
          else rows[i].classList.remove('is-on');
          rows[i].setAttribute('aria-current', i === index ? 'true' : 'false');
        }
      }
      if (curErr) curErr.textContent = '';
      if (shouldPlay) tryPlay(curAudio);
    }

    function build(nextSpec, tracks) {
      body.textContent = '';
      curTracks = tracks;
      curIndex = 0;
      curAudio = null;
      curCover = null;
      curNowTitle = null;
      curNowArtist = null;
      curList = null;
      curErr = null;

      var card = el('div', 'aw-audio-card');
      var head = el('div', 'aw-audio-head');
      var cover = el('img', 'aw-audio-cover');
      cover.setAttribute('alt', '');
      cover.setAttribute('loading', 'lazy');
      cover.style.display = 'none';
      cover.addEventListener('error', function () { cover.style.display = 'none'; });
      curCover = cover;
      head.appendChild(cover);
      var meta = el('div', 'aw-audio-meta');
      var nowTitle = el('div', 'aw-audio-nowtitle');
      var nowArtist = el('div', 'aw-audio-nowartist');
      meta.appendChild(nowTitle);
      meta.appendChild(nowArtist);
      head.appendChild(meta);
      card.appendChild(head);
      curNowTitle = nowTitle;
      curNowArtist = nowArtist;

      var audio = el('audio', 'aw-audio-el');
      audio.setAttribute('controls', '');
      audio.setAttribute('preload', 'metadata');
      if (nextSpec.loop === true && tracks.length === 1) audio.setAttribute('loop', '');
      audio.addEventListener('error', function () {
        if (!state.alive || !curErr) return;
        curErr.textContent = 'Не удалось загрузить аудио';
      });
      audio.addEventListener('ended', function () {
        if (!state.alive || !curAudio) return;
        if (curTracks.length > 1) {
          var nextIndex = curIndex + 1;
          if (nextIndex >= curTracks.length) {
            if (curSpec.loop !== true) return;
            nextIndex = 0;
          }
          playIndex(nextIndex, true);
        } else if (curSpec.loop === true) {
          try { curAudio.currentTime = 0; } catch (e) { /* ignore */ }
          tryPlay(curAudio);
        }
      });
      curAudio = audio;
      card.appendChild(audio);

      if (tracks.length > 1) {
        var list = el('div', 'aw-audio-list');
        list.setAttribute('role', 'list');
        tracks.forEach(function (track, index) {
          var row = el('button', 'aw-audio-trk');
          row.type = 'button';
          row.setAttribute('aria-current', 'false');
          var num = el('span', 'aw-audio-num', String(index + 1));
          num.setAttribute('aria-hidden', 'true');
          row.appendChild(num);
          var txt = el('span', 'aw-audio-txt');
          txt.appendChild(el('span', 'aw-audio-tname', trackTitle(track, index)));
          if (track.artist) txt.appendChild(el('span', 'aw-audio-tartist', track.artist));
          row.appendChild(txt);
          row.addEventListener('click', function (ev) {
            if (ev && ev.stopPropagation) ev.stopPropagation();
            playIndex(index, true);
          });
          list.appendChild(row);
        });
        card.appendChild(list);
        curList = list;
      }

      var err = el('div', 'aw-audio-err');
      card.appendChild(err);
      curErr = err;
      body.appendChild(card);
      playIndex(0, false);
    }

    function tracksKey(nextSpec, tracks, lost) {
      var key = tracks.map(function (t) { return t.src + '\n' + (t.cover || ''); }).join('\n');
      return key + '\n' + (nextSpec.loop === true ? '1' : '0') + '\n' + (lost || '');
    }

    /** Normalised tracks with sources resolved for this host; "lost" is a path only the desktop window can open. */
    function resolveTracks(nextSpec) {
      var raw = normalizeAudio(nextSpec);
      var out = [];
      var lost = '';
      for (var i = 0; i < raw.length; i += 1) {
        var track = raw[i];
        var media = resolveMedia(track.src, state.opts);
        if (media.state === 'companion') { if (!lost) lost = track.src; continue; }
        if (!media.url) continue;
        var cover = track.cover ? resolveMedia(track.cover, state.opts) : { url: '' };
        out.push({ src: media.url, title: track.title, artist: track.artist, cover: cover.state === 'ok' ? cover.url : '' });
      }
      return { tracks: out, lost: lost };
    }

    function paint(nextSpec) {
      curSpec = nextSpec;
      root.style.setProperty('--aw-a', resolveAccent(nextSpec, state.opts));
      titleNode.textContent = nextSpec.title ? String(nextSpec.title) : '';
      var resolved = resolveTracks(nextSpec);
      var tracks = resolved.tracks;
      var key = tracksKey(nextSpec, tracks, resolved.lost);
      if (key === curKey) {
        // Same tracks: refresh the labels, but keep the <audio> element (and playback) running.
        curTracks = tracks;
        var current = curTracks[curIndex];
        if (current) {
          if (curNowTitle) curNowTitle.textContent = trackTitle(current, curIndex);
          if (curNowArtist) curNowArtist.textContent = current.artist || '';
        }
        if (curList) {
          var rows = curList.querySelectorAll('.aw-audio-trk');
          for (var i = 0; i < rows.length && i < tracks.length; i += 1) {
            var nameNode = rows[i].querySelector('.aw-audio-tname');
            if (nameNode) nameNode.textContent = trackTitle(tracks[i], i);
            var artistNode = rows[i].querySelector('.aw-audio-tartist');
            if (artistNode) artistNode.textContent = tracks[i].artist || '';
          }
        }
        return;
      }
      curKey = key;
      if (!tracks.length) {
        curTracks = [];
        curAudio = null;
        curList = null;
        curCover = null;
        curNowTitle = null;
        curNowArtist = null;
        curErr = null;
        body.textContent = '';
        if (resolved.lost) body.appendChild(localOnlyNote(resolved.lost));
        else body.appendChild(el('div', 'aw-empty', HINT_NO_AUDIO));
        return;
      }
      build(nextSpec, tracks);
    }

    paint(spec);

    return {
      type: 'audio',
      el: root,
      canUpdate: function () { return true; },
      update: function (nextSpec) { paint(nextSpec); },
      destroy: function () {
        if (curAudio) {
          try { curAudio.pause(); curAudio.removeAttribute('src'); curAudio.load(); } catch (e) { /* ignore */ }
        }
        curAudio = null;
      }
    };
  }

  // ---------------------------------------------------------------- document (Markdown → DOM)
  // Small ES5 Markdown renderer that builds DOM nodes directly (no innerHTML): text
  // stays escaped by construction. Mermaid fences and nested ```widget blocks become
  // placeholders drawn after the content is in the document.
  var DOC_INLINE_PATTERN = '`([^`\\n]+)`|!\\[([^\\]\\n]*)\\]\\((https?:\\/\\/[^)\\s]+|data:image\\/[^)\\s]+)\\)|\\*\\*([^*\\n]+)\\*\\*|__([^_\\n]+)__|~~([^~\\n]+)~~|\\*([^*\\n]+)\\*|_([^_\\n]+)_|\\[([^\\]\\n]+)\\]\\((https?:\\/\\/[^)\\s]+)\\)';

  function docInline(parent, text) {
    var source = String(text == null ? '' : text);
    var re = new RegExp(DOC_INLINE_PATTERN, 'g');
    var last = 0;
    var m;
    while ((m = re.exec(source)) !== null) {
      if (m.index > last) parent.appendChild(document.createTextNode(source.slice(last, m.index)));
      if (m[1] !== undefined) {
        parent.appendChild(el('code', '', m[1]));
      } else if (m[2] !== undefined) {
        var img = el('img', 'aw-doc-img');
        img.setAttribute('src', m[3]);
        img.setAttribute('alt', m[2]);
        img.setAttribute('loading', 'lazy');
        parent.appendChild(img);
      } else if (m[4] !== undefined) {
        var strong = el('strong');
        docInline(strong, m[4]);
        parent.appendChild(strong);
      } else if (m[5] !== undefined) {
        var strong2 = el('strong');
        docInline(strong2, m[5]);
        parent.appendChild(strong2);
      } else if (m[6] !== undefined) {
        var del = el('del');
        docInline(del, m[6]);
        parent.appendChild(del);
      } else if (m[7] !== undefined) {
        var em = el('em');
        docInline(em, m[7]);
        parent.appendChild(em);
      } else if (m[8] !== undefined) {
        var em2 = el('em');
        docInline(em2, m[8]);
        parent.appendChild(em2);
      } else if (m[9] !== undefined) {
        var link = el('a');
        link.setAttribute('href', m[10]);
        link.setAttribute('target', '_blank');
        link.setAttribute('rel', 'noopener noreferrer');
        docInline(link, m[9]);
        parent.appendChild(link);
      }
      last = re.lastIndex;
    }
    if (last < source.length) parent.appendChild(document.createTextNode(source.slice(last)));
  }

  function docSplitTableRow(line) {
    var trimmed = String(line).trim();
    if (trimmed.charAt(0) === '|') trimmed = trimmed.slice(1);
    if (trimmed.charAt(trimmed.length - 1) === '|') trimmed = trimmed.slice(0, -1);
    return trimmed.split('|').map(function (cell) { return cell.trim(); });
  }

  function docMermaidBlock(text) {
    var wrap = el('div', 'aw-doc-mermaid');
    var pre = el('pre', 'aw-doc-mermaid-src');
    var code = el('code');
    code.textContent = String(text == null ? '' : text);
    pre.appendChild(code);
    wrap.appendChild(pre);
    return wrap;
  }

  function docWidgetPlaceholder(codeLines) {
    var node = el('div', 'md-widget aw-doc-widget');
    node.setAttribute('data-src', '```widget\n' + codeLines.join('\n') + '\n```');
    return node;
  }

  /** Markdown source → array of DOM nodes (headings, lists, tables, code, mermaid, widgets). */
  function docRenderMarkdown(source) {
    var text = String(source || '').replace(/\r\n/g, '\n');
    var lines = text.split('\n');
    var out = [];
    var i = 0;
    var tableSeparator = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

    while (i < lines.length) {
      var trimmed = lines[i].trim();
      if (!trimmed) { i += 1; continue; }

      if (/^```/.test(trimmed)) {
        var lang = (trimmed.match(/^```\s*([\w+#.-]*)/) || [])[1] || '';
        var codeLines = [];
        i += 1;
        while (i < lines.length && !/^```/.test(lines[i].trim())) { codeLines.push(lines[i]); i += 1; }
        i += 1;
        var lower = lang.toLowerCase();
        if (lower === 'widget') {
          out.push(docWidgetPlaceholder(codeLines));
        } else if (lower === 'mermaid') {
          out.push(docMermaidBlock(codeLines.join('\n')));
        } else {
          var pre = el('pre', 'aw-doc-code');
          if (lang) pre.setAttribute('data-lang', lang);
          var code = el('code');
          code.textContent = codeLines.join('\n');
          pre.appendChild(code);
          out.push(pre);
        }
        continue;
      }

      if (/^([-*_])\s*(\1\s*){2,}$/.test(trimmed)) { out.push(el('hr', 'aw-doc-hr')); i += 1; continue; }

      var hm = trimmed.match(/^(#{1,4})\s+(.*)$/);
      if (hm) {
        var heading = el('h' + hm[1].length);
        docInline(heading, hm[2]);
        out.push(heading);
        i += 1;
        continue;
      }

      if (trimmed.indexOf('|') >= 0 && i + 1 < lines.length && tableSeparator.test(lines[i + 1])) {
        var head = docSplitTableRow(lines[i]);
        i += 2;
        var rows = [];
        while (i < lines.length && lines[i].trim() && lines[i].indexOf('|') >= 0) { rows.push(docSplitTableRow(lines[i])); i += 1; }
        var tw = el('div', 'aw-doc-table-wrap');
        var table = el('table');
        var thead = el('thead');
        var trh = el('tr');
        head.forEach(function (cell) {
          var th = el('th');
          docInline(th, cell);
          trh.appendChild(th);
        });
        thead.appendChild(trh);
        table.appendChild(thead);
        var tbody = el('tbody');
        rows.forEach(function (row) {
          var tr = el('tr');
          head.forEach(function (_cell, ci) {
            var td = el('td');
            docInline(td, row[ci] || '');
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        tw.appendChild(table);
        out.push(tw);
        continue;
      }

      if (/^>\s?/.test(trimmed)) {
        var quoteLines = [];
        while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
          i += 1;
        }
        var bq = el('blockquote');
        var inner = docRenderMarkdown(quoteLines.join('\n'));
        for (var qi = 0; qi < inner.length; qi += 1) bq.appendChild(inner[qi]);
        out.push(bq);
        continue;
      }

      if (/^[-*+]\s+/.test(trimmed)) {
        var items = [];
        while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
          i += 1;
        }
        var ul = el('ul');
        items.forEach(function (item) {
          var tm = item.match(/^\[([ xX])\]\s+(.*)$/);
          var li = el('li');
          if (tm) {
            var done = tm[1].toLowerCase() === 'x';
            li.className = 'aw-doc-task' + (done ? ' is-done' : '');
            li.appendChild(el('span', 'aw-doc-check', done ? '✓' : ''));
            var span = el('span');
            docInline(span, tm[2]);
            li.appendChild(span);
          } else {
            docInline(li, item);
          }
          ul.appendChild(li);
        });
        out.push(ul);
        continue;
      }

      if (/^\d+[.)]\s+/.test(trimmed)) {
        var ol = el('ol');
        while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
          var oli = el('li');
          docInline(oli, lines[i].trim().replace(/^\d+[.)]\s+/, ''));
          ol.appendChild(oli);
          i += 1;
        }
        out.push(ol);
        continue;
      }

      var para = [];
      while (i < lines.length) {
        var curTrim = lines[i].trim();
        if (!curTrim) break;
        if (/^```/.test(curTrim)) break;
        if (/^#{1,4}\s+/.test(curTrim)) break;
        if (/^>\s?/.test(curTrim)) break;
        if (/^[-*+]\s+/.test(curTrim)) break;
        if (/^\d+[.)]\s+/.test(curTrim)) break;
        if (/^([-*_])\s*(\1\s*){2,}$/.test(curTrim)) break;
        if (curTrim.indexOf('|') >= 0 && i + 1 < lines.length && tableSeparator.test(lines[i + 1])) break;
        para.push(curTrim);
        i += 1;
      }
      if (para.length) {
        var p = el('p');
        docInline(p, para.join(' '));
        out.push(p);
      } else {
        i += 1;
      }
    }
    return out;
  }

  function createDocument(spec, state, prev) {
    var root = el('div', 'aw aw-doc');
    root.dataset.type = 'document';
    root.style.setProperty('--aw-a', resolveAccent(spec, state.opts));
    var titleNode = el('div', 'aw-title');
    root.appendChild(titleNode);
    var body = el('div', 'aw-doc-body');
    root.appendChild(body);

    var curSpec = spec;
    var curKey = '';
    var gen = 0;
    var contentEl = null;
    var capNode = null;
    var scroll = null;
    var lastText = '';

    function stop(ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); }
    root.addEventListener('click', stop);

    function docKeyOf(doc, resolved) {
      return [doc.kind, doc.url, resolved ? resolved.url : '', resolved ? resolved.state : ''].join('\n');
    }

    function appendCaption() {
      if (!capNode) capNode = el('div', 'aw-doc-cap');
      if (capNode.parentNode !== body) body.appendChild(capNode);
      capNode.textContent = curSpec && curSpec.caption != null ? String(curSpec.caption) : '';
    }

    function paintChrome(nextSpec) {
      root.style.setProperty('--aw-a', resolveAccent(nextSpec, state.opts));
      titleNode.textContent = nextSpec.title ? String(nextSpec.title) : '';
      if (capNode) capNode.textContent = nextSpec.caption != null ? String(nextSpec.caption) : '';
      if (scroll) scroll.style.maxHeight = normalizeDocument(nextSpec).maxHeight + 'px';
    }

    function resetBody() {
      if (contentEl) { try { release(contentEl); } catch (e) { /* ignore */ } contentEl = null; }
      body.textContent = '';
      scroll = null;
    }

    function showNote(message) {
      resetBody();
      body.appendChild(el('div', 'aw-doc-note', message));
    }

    function renderError(message) {
      resetBody();
      var note = el('div', 'aw-doc-note aw-doc-error');
      note.appendChild(el('div', 'aw-doc-error-title', 'Не удалось открыть файл'));
      if (message) note.appendChild(el('div', 'aw-doc-error-msg', message));
      body.appendChild(note);
      appendCaption();
    }

    function renderLoading() {
      resetBody();
      body.appendChild(el('div', 'aw-doc-note aw-doc-loading', 'Загрузка…'));
      appendCaption();
    }

    function renderContent(text, doc, my) {
      resetBody();
      scroll = el('div', 'aw-doc-scroll');
      scroll.style.maxHeight = normalizeDocument(curSpec).maxHeight + 'px';
      contentEl = el('div', 'aw-doc-content aw-doc-kind-' + doc.kind);
      scroll.appendChild(contentEl);
      body.appendChild(scroll);
      if (doc.kind === 'code') {
        var pre = el('pre', 'aw-doc-code');
        var ext = documentExtension(doc.url);
        if (ext) pre.setAttribute('data-lang', ext);
        var code = el('code');
        code.textContent = text;
        pre.appendChild(code);
        contentEl.appendChild(pre);
      } else if (doc.kind === 'mermaid') {
        contentEl.appendChild(docMermaidBlock(text));
        renderMermaidBlocks(contentEl, state.opts);
      } else {
        var nodes = docRenderMarkdown(text);
        for (var i = 0; i < nodes.length; i += 1) contentEl.appendChild(nodes[i]);
        if (contentEl.querySelectorAll('.md-widget').length) hydrate(contentEl, nestedOpts(doc, my));
        renderMermaidBlocks(contentEl, state.opts);
      }
      appendCaption();
    }

    function nestedOpts(doc, my) {
      var base = state.opts || {};
      var isLocal = !!(doc.source && doc.source.kind === 'local');
      var canAct = base.interactive !== false && isLocal && typeof base.onDocumentAction === 'function';
      var opts = {
        accent: resolveAccent(curSpec, base),
        interactive: canAct,
        media: base.media,
        keyPrefix: (base.key || 'doc') + ':' + doc.url,
        mermaidSrc: base.mermaidSrc,
        readDocument: base.readDocument,
        onDocumentAction: base.onDocumentAction
      };
      if (canAct) {
        opts.onAction = function (action, blockIndex) {
          var result = base.onDocumentAction(doc.url, blockIndex, action);
          if (result && typeof result.then === 'function') {
            result.then(function (res) {
              if (!state.alive || gen !== my) return;
              if (res && res.ok && typeof res.body === 'string') {
                lastText = res.body;
                renderContent(lastText, doc, my);
              } else if (res && res.error) {
                renderError(String(res.error));
              }
            }, function () { /* keep the current view */ });
          }
        };
      }
      return opts;
    }

    function showImage(doc, resolved) {
      resetBody();
      var wrap = el('div', 'aw-doc-image');
      var errNode = el('div', 'aw-doc-note aw-doc-image-err', 'Не удалось загрузить изображение');
      errNode.style.display = 'none';
      var img = el('img', 'aw-doc-img');
      img.setAttribute('loading', 'lazy');
      img.setAttribute('decoding', 'async');
      img.setAttribute('alt', altFor(curSpec));
      img.addEventListener('error', function () {
        if (!state.alive) return;
        img.style.display = 'none';
        errNode.style.display = '';
      });
      img.setAttribute('src', resolved.url);
      wrap.appendChild(img);
      wrap.appendChild(errNode);
      body.appendChild(wrap);
      appendCaption();
    }

    function baseNameOf(raw) {
      var s = String(raw == null ? '' : raw).trim().replace(/[?#].*$/, '').replace(/^local:/i, '');
      var slash = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'));
      var base = slash >= 0 ? s.slice(slash + 1) : s;
      return decodePart(base) || 'Файл';
    }

    function showFileCard(doc, resolved) {
      resetBody();
      var isPdf = doc.kind === 'pdf';
      var card = el('div', 'aw-doc-file');
      var meta = el('div', 'aw-doc-file-meta');
      meta.appendChild(el('div', 'aw-doc-file-name', baseNameOf(doc.url)));
      var ext = documentExtension(doc.url);
      meta.appendChild(el('div', 'aw-doc-file-kind', isPdf ? 'PDF' : (ext ? ext.toUpperCase() + ' · файл' : 'Файл')));
      card.appendChild(meta);
      var link = el('a', 'aw-doc-dl');
      link.setAttribute('href', resolved.url);
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
      link.textContent = isPdf ? 'Открыть PDF' : 'Скачать';
      link.addEventListener('click', function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); });
      card.appendChild(link);
      body.appendChild(card);
      appendCaption();
    }

    function loadDocumentText(doc, resolved) {
      var info = doc.source || {};
      var base = state.opts || {};
      if (info.kind === 'local' && typeof base.readDocument === 'function') {
        // Desktop window: CSP has no fetch(file://), main reads the media file over IPC.
        return Promise.resolve(base.readDocument(doc.url)).then(function (res) {
          if (res && typeof res === 'object') {
            if (res.ok === false) throw new Error(String(res.error || 'Файл не прочитан'));
            return String(res.text != null ? res.text : res.body != null ? res.body : '');
          }
          return String(res == null ? '' : res);
        });
      }
      if (typeof global.fetch !== 'function') return Promise.reject(new Error('Нет доступа к файлу'));
      return global.fetch(resolved.url).then(function (r) {
        if (!r) throw new Error('Нет ответа');
        if (!r.ok) throw new Error('HTTP ' + r.status);
        var len = NaN;
        try { if (r.headers && typeof r.headers.get === 'function') len = Number(r.headers.get('content-length')); } catch (e) { /* ignore */ }
        if (isFinite(len) && len > DOC_TEXT_MAX) throw new Error('Файл больше 2 МБ');
        return r.text();
      });
    }

    function paint(nextSpec) {
      curSpec = nextSpec;
      paintChrome(nextSpec);
      var doc = normalizeDocument(nextSpec);
      var resolved = doc.url ? resolveMedia(doc.url, state.opts) : { url: '', state: 'bad' };
      if (/^data:/i.test(doc.url) && doc.kind !== 'image') resolved = { url: '', state: 'bad' };
      var key = docKeyOf(doc, resolved);
      if (key === curKey) return;
      curKey = key;
      gen += 1;
      var my = gen;
      capNode = el('div', 'aw-doc-cap');
      lastText = '';
      if (!doc.url || resolved.state === 'bad') {
        showNote(HINT_NO_DOCUMENT);
        appendCaption();
        return;
      }
      if (resolved.state === 'companion') {
        body.textContent = '';
        body.appendChild(localOnlyNote(doc.url));
        appendCaption();
        return;
      }
      if (doc.kind === 'image') { showImage(doc, resolved); return; }
      if (doc.kind === 'pdf' || doc.kind === 'file') { showFileCard(doc, resolved); return; }
      renderLoading();
      loadDocumentText(doc, resolved).then(function (text) {
        if (!state.alive || gen !== my) return;
        var value = String(text == null ? '' : text);
        if (value.length > DOC_TEXT_MAX) { renderError('Файл больше 2 МБ'); return; }
        lastText = value;
        renderContent(lastText, doc, my);
      }, function (err) {
        if (!state.alive || gen !== my) return;
        renderError(String((err && err.message) || err || ''));
      });
    }

    paint(spec);

    return {
      type: 'document',
      el: root,
      canUpdate: function () { return true; },
      update: function (nextSpec) { paint(nextSpec); },
      destroy: function () {
        gen += 1;
        if (contentEl) { try { release(contentEl); } catch (e) { /* ignore */ } }
        contentEl = null;
      }
    };
  }

  var STAR_PATH = 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z';

  function createRating(spec, state, prev) {
    var root = el('div', 'aw aw-rating');
    root.dataset.type = 'rating';
    root.style.setProperty('--aw-a', resolveAccent(spec, state.opts));
    var titleNode = el('div', 'aw-title');
    root.appendChild(titleNode);
    var row = el('div', 'aw-rating-row');
    var starsWrap = el('div', 'aw-rating-stars');
    starsWrap.setAttribute('role', 'group');
    var numNode = el('span', 'aw-rating-num');
    row.appendChild(starsWrap);
    row.appendChild(numNode);
    root.appendChild(row);
    var labelNode = el('div', 'aw-rating-label');
    root.appendChild(labelNode);

    var curSpec = spec;
    var stars = [];

    function buildStars(count) {
      starsWrap.textContent = '';
      stars = [];
      for (var i = 0; i < count; i += 1) {
        var btn = el('button', 'aw-star');
        btn.type = 'button';
        var svg = svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' });
        svg.appendChild(svgEl('path', { d: STAR_PATH }));
        btn.appendChild(svg);
        (function (index) {
          btn.addEventListener('click', function (ev) {
            // Keep the click from bubbling to the live-field block (it would open the JSON editor).
            if (ev && ev.stopPropagation) ev.stopPropagation();
            var opts = state.opts || {};
            if (opts.interactive === false) return;
            if (typeof opts.onAction === 'function') opts.onAction({ type: 'set', value: index + 1 });
          });
        })(i);
        starsWrap.appendChild(btn);
        stars.push(btn);
      }
    }

    function paint(nextSpec) {
      curSpec = nextSpec;
      root.style.setProperty('--aw-a', resolveAccent(nextSpec, state.opts));
      titleNode.textContent = nextSpec.title ? String(nextSpec.title) : '';
      var maxRaw = finiteNumber(nextSpec.max);
      var maxStars = maxRaw !== null && maxRaw >= 1 ? Math.min(10, Math.max(1, Math.round(maxRaw))) : 5;
      var value = finiteNumber(nextSpec.value);
      if (value === null) value = 0;
      var filled = Math.max(0, Math.min(maxStars, Math.round(value)));
      if (stars.length !== maxStars) buildStars(maxStars);
      var disabled = (state.opts || {}).interactive === false;
      for (var i = 0; i < stars.length; i += 1) {
        var on = i < filled;
        if (on) stars[i].classList.add('is-on');
        else stars[i].classList.remove('is-on');
        stars[i].setAttribute('aria-label', (i + 1) + ' из ' + maxStars);
        stars[i].disabled = disabled;
      }
      starsWrap.setAttribute('aria-label', 'Оценка ' + filled + ' из ' + maxStars);
      numNode.textContent = fmtNum(filled) + ' / ' + fmtNum(maxStars);
      labelNode.textContent = nextSpec.label != null && nextSpec.label !== '' ? String(nextSpec.label) : '';
    }

    paint(spec);

    return {
      type: 'rating',
      el: root,
      canUpdate: function () { return true; },
      update: function (nextSpec) { paint(nextSpec); },
      destroy: function () {}
    };
  }

  function createSteps(spec, state, prev) {
    var root = el('div', 'aw aw-steps');
    root.dataset.type = 'steps';
    root.style.setProperty('--aw-a', resolveAccent(spec, state.opts));
    var titleNode = el('div', 'aw-title');
    root.appendChild(titleNode);
    var list = el('div', 'aw-steps-list');
    root.appendChild(list);

    var curSpec = spec;
    var pending = null;

    function paint(nextSpec, animate) {
      curSpec = nextSpec;
      pending = null;
      root.style.setProperty('--aw-a', resolveAccent(nextSpec, state.opts));
      titleNode.textContent = nextSpec.title ? String(nextSpec.title) : '';
      list.classList.remove('is-in');
      list.textContent = '';
      var steps = normalizeSteps(nextSpec);
      if (!steps.length) {
        list.appendChild(el('div', 'aw-empty', HINT_NO_STEPS));
        return;
      }
      steps.forEach(function (step) {
        var row = el('div', 'aw-step is-' + step.status);
        var mark = el('div', 'aw-step-mark');
        mark.setAttribute('aria-hidden', 'true');
        if (step.status === 'done') mark.textContent = '✓';
        if (step.status === 'active') row.setAttribute('aria-current', 'step');
        row.appendChild(mark);
        row.appendChild(el('div', 'aw-step-text', step.text || '—'));
        list.appendChild(row);
      });
      var finish = function () { if (state.alive) list.classList.add('is-in'); };
      if (animate) {
        if (prefersReduced()) finish();
        else raf(finish);
      } else {
        pending = finish;
      }
    }

    paint(spec, false);

    return {
      type: 'steps',
      el: root,
      canUpdate: function () { return true; },
      reveal: function () {
        if (!pending) return;
        var fn = pending;
        pending = null;
        raf(fn);
      },
      update: function (nextSpec) { paint(nextSpec, true); },
      destroy: function () { pending = null; }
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
    line: createLine,
    pie: createPie,
    gauge: createGauge,
    heatmap: createHeatmap,
    clock: createClock,
    table: createTable,
    links: createLinks,
    image: createImage,
    video: createVideo,
    audio: createAudio,
    rating: createRating,
    steps: createSteps,
    document: createDocument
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

    if (parsed.spec && view.el) applyBlockStyle(view.el, parsed.spec, state.opts);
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
        applyBlockStyle(st.view.el, parsed.spec, st.opts);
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
    normalizePie: normalizePie,
    normalizeLinks: normalizeLinks,
    normalizeHeatmap: normalizeHeatmap,
    normalizeSteps: normalizeSteps,
    normalizeVideo: normalizeVideo,
    normalizeAudio: normalizeAudio,
    normalizeDocument: normalizeDocument,
    documentKindOf: documentKindOf,
    documentExtension: documentExtension,
    localMediaName: localMediaName,
    classifyMediaSrc: classifyMediaSrc,
    toFileUrl: toFileUrl,
    resolveMedia: resolveMedia,
    resolveAccent: resolveAccent,
    THEMES: THEMES,
    themeOf: themeOf,
    normalizeBlockStyle: normalizeBlockStyle,
    applyBlockStyle: applyBlockStyle,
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
