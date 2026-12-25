// Standalone Markdown -> HTML renderer for the desktop widget window.
// Mirrors the subset rendered inside DSH (headings, lists, task lists, quotes,
// tables, fenced code, images) and turns ```mermaid fences into diagrams via the
// vendored mermaid.min.js. ```widget fences become placeholders that
// widgetbox.js fills with interactive visual cards. All text is HTML-escaped;
// links are http(s) only.
(function (global) {
  'use strict';

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // A fresh regex per call: inline() recurses, and a shared /g regex would have its
  // lastIndex reset by the nested call, which turns the outer loop into an endless one.
  var INLINE_PATTERN = '`([^`\\n]+)`|!\\[([^\\]\\n]*)\\]\\((https?:\\/\\/[^)\\s]+)\\)|\\*\\*([^*\\n]+)\\*\\*|__([^_\\n]+)__|~~([^~\\n]+)~~|\\*([^*\\n]+)\\*|_([^_\\n]+)_|\\[([^\\]\\n]+)\\]\\((https?:\\/\\/[^)\\s]+)\\)';

  function inline(text) {
    var source = String(text || '');
    var out = '';
    var last = 0;
    var m;
    var re = new RegExp(INLINE_PATTERN, 'g');
    while ((m = re.exec(source)) !== null) {
      if (m.index > last) out += esc(source.slice(last, m.index));
      if (m[1] !== undefined) out += '<code>' + esc(m[1]) + '</code>';
      else if (m[2] !== undefined) out += '<img alt="' + esc(m[2]) + '" src="' + esc(m[3]) + '" loading="lazy">';
      else if (m[4] !== undefined) out += '<strong>' + inline(m[4]) + '</strong>';
      else if (m[5] !== undefined) out += '<strong>' + inline(m[5]) + '</strong>';
      else if (m[6] !== undefined) out += '<del>' + inline(m[6]) + '</del>';
      else if (m[7] !== undefined) out += '<em>' + inline(m[7]) + '</em>';
      else if (m[8] !== undefined) out += '<em>' + inline(m[8]) + '</em>';
      else if (m[9] !== undefined) out += '<a href="' + esc(m[10]) + '" target="_blank" rel="noreferrer noopener">' + inline(m[9]) + '</a>';
      last = re.lastIndex;
    }
    if (last < source.length) out += esc(source.slice(last));
    return out;
  }

  function splitTableRow(line) {
    var trimmed = String(line).trim();
    if (trimmed.charAt(0) === '|') trimmed = trimmed.slice(1);
    if (trimmed.charAt(trimmed.length - 1) === '|') trimmed = trimmed.slice(0, -1);
    return trimmed.split('|').map(function (cell) { return cell.trim(); });
  }

  var TABLE_SEPARATOR = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

  function renderMarkdown(source) {
    var text = String(source || '').replace(/\r\n/g, '\n');
    var lines = text.split('\n');
    var out = [];
    var i = 0;

    while (i < lines.length) {
      var trimmed = lines[i].trim();
      if (!trimmed) { i += 1; continue; }

      // fenced code
      if (/^```/.test(trimmed)) {
        var lang = (trimmed.match(/^```\s*([\w+#.-]*)/) || [])[1] || '';
        var codeLines = [];
        i += 1;
        while (i < lines.length && !/^```/.test(lines[i].trim())) { codeLines.push(lines[i]); i += 1; }
        i += 1;
        var code = esc(codeLines.join('\n'));
        if (lang.toLowerCase() === 'widget') {
          out.push('<div class="md-widget" data-src="' + esc(widgetSource(codeLines)) + '"></div>');
        } else if (lang.toLowerCase() === 'mermaid') {
          out.push('<div class="md-mermaid"><pre class="md-mermaid-src"><code>' + code + '</code></pre></div>');
        } else {
          out.push('<pre class="md-code"' + (lang ? ' data-lang="' + esc(lang) + '"' : '') + '><code>' + code + '</code></pre>');
        }
        continue;
      }

      // horizontal rule
      if (/^([-*_])\s*(\1\s*){2,}$/.test(trimmed)) { out.push('<hr>'); i += 1; continue; }

      // heading
      var hm = trimmed.match(/^(#{1,4})\s+(.*)$/);
      if (hm) {
        var tag = 'h' + hm[1].length;
        out.push('<' + tag + '>' + inline(hm[2]) + '</' + tag + '>');
        i += 1;
        continue;
      }

      // table
      if (trimmed.indexOf('|') >= 0 && i + 1 < lines.length && TABLE_SEPARATOR.test(lines[i + 1])) {
        var head = splitTableRow(lines[i]);
        i += 2;
        var rows = [];
        while (i < lines.length && lines[i].trim() && lines[i].indexOf('|') >= 0) { rows.push(splitTableRow(lines[i])); i += 1; }
        var html = '<div class="md-table-wrap"><table><thead><tr>';
        head.forEach(function (cell) { html += '<th>' + inline(cell) + '</th>'; });
        html += '</tr></thead><tbody>';
        rows.forEach(function (row) {
          html += '<tr>';
          head.forEach(function (_cell, ci) { html += '<td>' + inline(row[ci] || '') + '</td>'; });
          html += '</tr>';
        });
        html += '</tbody></table></div>';
        out.push(html);
        continue;
      }

      // blockquote
      if (/^>\s?/.test(trimmed)) {
        var quoteLines = [];
        while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
          i += 1;
        }
        out.push('<blockquote>' + renderMarkdown(quoteLines.join('\n')) + '</blockquote>');
        continue;
      }

      // bullet / task list
      if (/^[-*+]\s+/.test(trimmed)) {
        var items = [];
        while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
          i += 1;
        }
        var ul = '<ul class="md-list">';
        items.forEach(function (item) {
          var tm = item.match(/^\[([ xX])\]\s+(.*)$/);
          if (tm) {
            var done = tm[1].toLowerCase() === 'x';
            ul += '<li class="md-task' + (done ? ' md-task-done' : '') + '"><span class="md-check' + (done ? ' md-check-done' : '') + '">' + (done ? '✓' : '') + '</span><span>' + inline(tm[2]) + '</span></li>';
          } else {
            ul += '<li>' + inline(item) + '</li>';
          }
        });
        out.push(ul + '</ul>');
        continue;
      }

      // ordered list
      if (/^\d+[.)]\s+/.test(trimmed)) {
        var ol = '<ol>';
        while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
          ol += '<li>' + inline(lines[i].trim().replace(/^\d+[.)]\s+/, '')) + '</li>';
          i += 1;
        }
        out.push(ol + '</ol>');
        continue;
      }

      // paragraph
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
        if (curTrim.indexOf('|') >= 0 && i + 1 < lines.length && TABLE_SEPARATOR.test(lines[i + 1])) break;
        para.push(curTrim);
        i += 1;
      }
      if (para.length) {
        out.push('<p>' + inline(para.join(' ')) + '</p>');
      } else {
        i += 1;
      }
    }

    return out.join('\n');
  }

  // ---------------------------------------------------------------- widgets
  /** Raw ```widget fence text for a block of JSON lines (what widgetbox parses). */
  function widgetSource(codeLines) {
    var body = Array.isArray(codeLines) ? codeLines.join('\n') : String(codeLines == null ? '' : codeLines);
    return '```widget\n' + body + '\n```';
  }

  /** True when the widget body contains at least one ```widget fence. */
  function hasWidgets(source) {
    return /^```\s*widget\b/im.test(String(source || ''));
  }

  /** Only the ```widget blocks of a body, as placeholders for widgetbox.hydrate. */
  function renderWidgets(source) {
    var lines = String(source || '').replace(/\r\n/g, '\n').split('\n');
    var out = [];
    var i = 0;
    while (i < lines.length) {
      if (/^```/.test(lines[i].trim())) {
        var lang = (lines[i].trim().match(/^```\s*([\w+#.-]*)/) || [])[1] || '';
        var codeLines = [];
        i += 1;
        while (i < lines.length && !/^```/.test(lines[i].trim())) { codeLines.push(lines[i]); i += 1; }
        if (i < lines.length) i += 1;
        if (lang.toLowerCase() === 'widget') {
          out.push('<div class="md-widget" data-src="' + esc(widgetSource(codeLines)) + '"></div>');
        }
        continue;
      }
      i += 1;
    }
    return out.join('\n');
  }

  /** Turns every .md-widget placeholder under `root` into an interactive widget. */
  function hydrateWidgets(root, opts) {
    if (!root || !global.AmadeusWidgets || typeof global.AmadeusWidgets.hydrate !== 'function') return false;
    global.AmadeusWidgets.hydrate(root, opts || {});
    return true;
  }

  // ---------------------------------------------------------------- mermaid
  var mermaidSeq = 0;
  var mermaidInited = false;

  function prefersDark() {
    try { return !!(global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) { return false; }
  }

  function initMermaid() {
    if (mermaidInited || !global.mermaid) return;
    var dark = prefersDark();
    try {
      global.mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: dark ? 'dark' : 'default',
        fontFamily: 'Segoe UI, system-ui, sans-serif',
        themeVariables: { background: 'transparent' },
      });
      mermaidInited = true;
    } catch (e) { /* retry next time */ }
  }

  function removeStray(id) {
    try {
      for (var k = 0; k < 2; k++) {
        var el = global.document.getElementById((k ? 'd' : '') + id);
        if (el && el.parentNode) el.parentNode.removeChild(el);
      }
    } catch (e) { /* ignore */ }
  }

  /** Draws every .md-mermaid block under `root` that has not been drawn yet. */
  function hydrateMermaid(root) {
    if (!root) return Promise.resolve(false);
    var nodes = root.querySelectorAll('.md-mermaid:not([data-done])');
    if (!nodes.length) return Promise.resolve(false);
    return new Promise(function (resolve) {
      var tries = 0;
      (function wait() {
        if (!global.mermaid) {
          if (tries++ > 50) { resolve(false); return; }
          setTimeout(wait, 100);
          return;
        }
        initMermaid();
        var list = Array.prototype.slice.call(nodes);
        var chain = Promise.resolve();
        list.forEach(function (node) {
          chain = chain.then(function () {
            if (node.getAttribute('data-done')) return;
            node.setAttribute('data-done', '1');
            var srcNode = node.querySelector('.md-mermaid-src');
            var src = (srcNode ? srcNode.textContent : '').trim();
            if (!src) return;
            var id = 'amadeus-mmd-' + (++mermaidSeq) + '-' + Date.now();
            return global.mermaid.render(id, src).then(function (res) {
              var svg = res && res.svg ? res.svg : '';
              if (!svg) throw new Error('пустая диаграмма');
              node.innerHTML = svg;
            }).catch(function (e) {
              removeStray(id);
              node.classList.add('md-mermaid-error');
              var msg = String((e && e.message) || e).split('\n')[0];
              var note = global.document.createElement('div');
              note.className = 'md-mermaid-msg';
              note.textContent = 'Mermaid: ' + msg;
              node.appendChild(note);
            });
          });
        });
        chain.then(function () { resolve(true); }, function () { resolve(true); });
      })();
    });
  }

  global.AmadeusMd = {
    esc: esc,
    inline: inline,
    render: renderMarkdown,
    renderWidgets: renderWidgets,
    hasWidgets: hasWidgets,
    hydrateWidgets: hydrateWidgets,
    hydrateMermaid: hydrateMermaid,
  };
})(window);
