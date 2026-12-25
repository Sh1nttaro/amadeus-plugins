// Desktop widget renderer: draws one pinned widget card or task, reports its height
// to the main process and asks for unpin / always-on-top changes.
(function () {
  'use strict';

  var root = document.getElementById('root');
  var api = window.amadeusNotes || {};
  var Md = window.AmadeusMd || { render: function (s) { return String(s || ''); }, hydrateMermaid: function () { return Promise.resolve(false); }, esc: function (s) { return String(s == null ? '' : s); } };
  var esc = Md.esc;

  var WIDGET_COLORS = { violet: '#8b5cf6', blue: '#3b82f6', cyan: '#06b6d4', green: '#22c55e', amber: '#f59e0b', rose: '#f43f5e' };
  var TYPE = { task: ['Задача', 'task'], story: ['История', 'story'], bug: ['Баг', 'bug'] };
  var PRIO = { lowest: ['⤓ Самый низкий', 'low'], low: ['↓ Низкий', 'low'], medium: ['= Средний', 'med'], high: ['↑ Высокий', 'high'], highest: ['⤒ Критический', 'high'] };
  var STATUS = { todo: ['К выполнению', 'todo'], in_progress: ['В работе', 'prog'], review: ['На проверке', 'review'], done: ['Готово', 'done'] };
  var STATUS_COLOR = { todo: '#8f93a0', in_progress: '#4d6bfe', review: '#f59e0b', done: '#22c55e' };
  var DEFAULT_ACCENT = '#4d6bfe';
  // Widget styling (same lists as src/constants.js and widgetbox.js THEMES).
  var THEME_FONT = { minimal: '', glass: '', terminal: 'mono', neon: '' };
  var FONT_STACKS = { mono: 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace', serif: "Georgia,'Times New Roman',serif" };

  function widgetScale(value) {
    var n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return 1;
    return Math.round(Math.min(1.5, Math.max(0.85, n)) * 100) / 100;
  }

  var svg = function (body, size, stroke) {
    return '<svg viewBox="0 0 16 16" width="' + (size || 14) + '" height="' + (size || 14) + '" fill="none" stroke="currentColor" stroke-width="' + (stroke || 1.4) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  };
  var ICON_TOP = svg('<path d="M6 2h4l-.6 3.4 2.1 2.1H4.5l2.1-2.1L6 2z"/><path d="M8 7.5V14"/>');
  var ICON_CLOSE = svg('<path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/>');
  var ICON_WIDGET = svg('<path d="M3 2.5h10v8L9.5 14H3z"/><path d="M9.5 14v-3.2a.3.3 0 0 1 .3-.3h3.2"/><path d="M5.2 5.4h5.6M5.2 8h3.6"/>', 15);
  var ICON_TASK = svg('<rect x="2.5" y="2.5" width="11" height="11" rx="3.2"/><path d="M5.3 8.2l1.9 1.9 3.5-3.8"/>', 15);
  var ICON_CLOCK = svg('<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3.2l2 1.3"/>', 12);

  var MIN_W = 240;
  var MAX_W = 900;
  var MANUAL_MIN_H = 120;
  var MAX_H = 900;
  var fixedH = false; // height picked by the user (autoH:false): content no longer resizes the window

  var heightTimer = null;
  function reportHeight() {
    if (fixedH) return;
    if (heightTimer) clearTimeout(heightTimer);
    heightTimer = setTimeout(function () {
      heightTimer = null;
      if (fixedH) return;
      var h = Math.ceil(document.body.scrollHeight);
      if (h > 0 && api.height) api.height(h);
    }, 30);
  }

  /** Manual-height mode: the card fills the window and the body scrolls (see .is-fixed in widget.css). */
  function setFixed(on) {
    fixedH = !!on;
    var rootEl = document.documentElement;
    if (!rootEl || !rootEl.classList) return;
    if (fixedH) rootEl.classList.add('is-fixed');
    else rootEl.classList.remove('is-fixed');
  }

  function clampSize(n, min, max) {
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  /** Drag-resize grips: right edge (width), bottom edge (height), corner (both). */
  function startResize(e, grip, modes) {
    if (!api.resize) return;
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    var east = modes.indexOf('e') >= 0;
    var south = modes.indexOf('s') >= 0;
    var startX = e.screenX;
    var startY = e.screenY;
    var startW = window.innerWidth;
    var startH = window.innerHeight;
    var lastW = startW;
    var lastH = startH;
    var pointerId = e.pointerId;
    var pending = null;
    var frame = null;

    function flush() {
      frame = null;
      if (!pending) return;
      var size = pending;
      pending = null;
      api.resize(size);
    }
    function schedule(size) {
      pending = size;
      if (frame == null) frame = window.requestAnimationFrame ? window.requestAnimationFrame(flush) : setTimeout(flush, 16);
    }
    function onMove(ev) {
      if (pointerId != null && ev.pointerId != null && ev.pointerId !== pointerId) return;
      var w = east ? clampSize(startW + (ev.screenX - startX), MIN_W, MAX_W) : startW;
      var h = south ? clampSize(startH + (ev.screenY - startY), MANUAL_MIN_H, MAX_H) : startH;
      if (w === lastW && h === lastH) return;
      lastW = w;
      lastH = h;
      // A height drag makes the height manual right away (so content auto-fit stops fighting it).
      if (south && !fixedH) setFixed(true);
      schedule(south ? { w: w, h: h } : { w: w });
    }
    function onEnd(ev) {
      if (pointerId != null && ev && ev.pointerId != null && ev.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onEnd, true);
      window.removeEventListener('pointercancel', onEnd, true);
      try { if (grip.releasePointerCapture && pointerId != null) grip.releasePointerCapture(pointerId); } catch (err) { /* ignore */ }
      if (frame != null && window.cancelAnimationFrame) { try { window.cancelAnimationFrame(frame); } catch (err2) { /* ignore */ } }
      frame = null;
      pending = null;
      if (south) api.resize({ w: lastW, h: lastH });
      else if (lastW !== startW) api.resize({ w: lastW });
    }
    try { if (grip.setPointerCapture && pointerId != null) grip.setPointerCapture(pointerId); } catch (err) { /* ignore */ }
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onEnd, true);
    window.addEventListener('pointercancel', onEnd, true);
  }

  function makeGrip(className, label, modes) {
    var g = document.createElement('div');
    g.className = 'w-grip ' + className;
    g.setAttribute('role', 'separator');
    g.setAttribute('aria-label', label);
    g.title = modes === 'se'
      ? 'Потяните, чтобы изменить размер окна (двойной клик — высота по содержимому)'
      : 'Потяните, чтобы изменить размер окна';
    g.addEventListener('pointerdown', function (e) { startResize(e, g, modes); });
    if (modes === 'se') {
      g.addEventListener('dblclick', function () { if (api.resize) api.resize({ autoH: true }); });
    }
    return g;
  }

  function createGrips() {
    if (!api.resize || !document.body) return;
    document.body.appendChild(makeGrip('w-grip-e', 'Изменить ширину окна', 'e'));
    document.body.appendChild(makeGrip('w-grip-s', 'Изменить высоту окна', 's'));
    document.body.appendChild(makeGrip('w-grip-se', 'Изменить размер окна', 'se'));
  }

  function todayStr() {
    var d = new Date();
    var m = String(d.getMonth() + 1); if (m.length < 2) m = '0' + m;
    var day = String(d.getDate()); if (day.length < 2) day = '0' + day;
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function fmtDate(iso) {
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
    } catch (e) { return ''; }
  }

  function headHtml(icon, title, subHtml, pin) {
    var top = pin.top !== false;
    return '<header class="w-head">' +
      '<span class="w-badge" aria-hidden="true">' + icon + '</span>' +
      '<div class="w-drag"><div class="w-title">' + esc(title) + '</div>' +
      (subHtml ? '<div class="w-sub">' + subHtml + '</div>' : '') +
      '</div>' +
      '<div class="w-actions">' +
      '<button type="button" class="w-btn w-top' + (top ? ' w-btn-on' : '') + '" title="' + (top ? 'Поверх окон — нажмите, чтобы убрать' : 'Не поверх окон — нажмите, чтобы закрепить сверху') + '" aria-label="Поверх окон">' + ICON_TOP + '</button>' +
      '<button type="button" class="w-btn w-btn-close w-close" title="Убрать с рабочего стола" aria-label="Убрать с рабочего стола">' + ICON_CLOSE + '</button>' +
      '</div></header>';
  }

  function bind(pin) {
    var topBtn = root.querySelector('.w-top');
    if (topBtn) topBtn.addEventListener('click', function () { if (api.setTop) api.setTop(pin.top === false); });
    var closeBtn = root.querySelector('.w-close');
    if (closeBtn) closeBtn.addEventListener('click', function () { if (api.remove) api.remove(); });
  }

  function watchImages() {
    var images = root.querySelectorAll('img');
    Array.prototype.forEach.call(images, function (img) {
      if (!img.complete) img.addEventListener('load', reportHeight);
      img.addEventListener('error', reportHeight);
    });
  }

  /** Read-only access to text media files for "document" widgets (CSP blocks fetch file://). */
  function docRead(url) {
    return api.readMedia ? api.readMedia(url) : { ok: false, error: 'Документ только для чтения' };
  }

  /** Click inside a Markdown document: main rewrites the ```widget block in the file. */
  function docAction(url, blockIndex, action) {
    if (!api.documentAction) return Promise.resolve({ ok: false, error: 'Документ только для чтения' });
    return api.documentAction({ url: url, blockIndex: blockIndex, action: action });
  }

  function renderWidget(card, pin, media) {
    var accent = WIDGET_COLORS[card.color] || DEFAULT_ACCENT;
    var sub = [];
    if (card.pinned) sub.push('<span class="w-star" title="Закреплено">★</span>');
    (card.tags || []).slice(0, 4).forEach(function (tag) { sub.push('<span class="w-tag">' + esc(tag) + '</span>'); });
    var date = fmtDate(card.updated);
    if (date) sub.push('<span>' + esc(date) + '</span>');
    var hasBody = !!(card.body && card.body.trim());
    // Widget styling: theme preset -> card defaults, font + text scale -> the whole Markdown body.
    var wTheme = card.theme || '';
    var wFont = card.font || THEME_FONT[wTheme] || '';
    var wScale = widgetScale(card.scale);
    var mdStyle = '';
    if (wScale !== 1) mdStyle += 'zoom:' + wScale + ';';
    if (FONT_STACKS[wFont]) mdStyle += 'font-family:' + FONT_STACKS[wFont] + ';';
    var mdAttr = (wTheme ? ' data-theme="' + esc(wTheme) + '"' : '') + (mdStyle ? ' style="' + mdStyle + '"' : '');
    // A widget body with ```widget blocks shows only those cards on the desktop; otherwise
    // the whole Markdown body is rendered as before.
    var widgetsOnly = hasBody && !!(Md.hasWidgets && Md.hasWidgets(card.body));
    var body;
    if (!hasBody) body = '<div class="w-empty">Пустой виджет</div>';
    else if (widgetsOnly) body = '<div class="w-md w-widgets"' + mdAttr + '>' + Md.renderWidgets(card.body) + '</div>';
    else body = '<div class="w-md"' + mdAttr + '>' + Md.render(card.body) + '</div>';
    root.innerHTML = '<div class="w-card" data-kind="widget"' + (wTheme ? ' data-theme="' + esc(wTheme) + '"' : '') + ' style="--w-a:' + accent + '">' +
      '<div class="w-stripe"></div>' +
      headHtml(ICON_WIDGET, card.title || 'Без названия', sub.join(''), pin) +
      '<div class="w-body">' + body + '</div></div>';
    bind(pin);
    var changed = Promise.resolve(false);
    if (hasBody && Md.hydrateWidgets) {
      Md.hydrateWidgets(root, {
        keyPrefix: 'widget:' + card.id,
        accent: accent,
        theme: wTheme || undefined,
        font: wFont || undefined,
        media: media,
        readDocument: docRead,
        onDocumentAction: docAction,
        onAction: function (action, blockIndex) {
          if (api.action) api.action({ blockIndex: blockIndex, action: action });
        }
      });
    }
    if (hasBody && !widgetsOnly) changed = Md.hydrateMermaid(root);
    watchImages();
    reportHeight();
    if (changed && changed.then) changed.then(function (drawn) { if (drawn) reportHeight(); });
  }

  function renderTask(task, pin, media) {
    var typeInfo = TYPE[task.type] || TYPE.task;
    var prioInfo = PRIO[task.priority] || PRIO.medium;
    var statusInfo = STATUS[task.status] || STATUS.todo;
    var accent = STATUS_COLOR[task.status] || DEFAULT_ACCENT;
    var headSub = '<span class="w-tag w-tag-' + typeInfo[1] + '">' + esc(typeInfo[0]) + '</span>' +
      '<span class="w-tag w-tag-' + prioInfo[1] + '">' + esc(prioInfo[0]) + '</span>';
    var row = '<div class="t-row">' +
      '<span class="w-tag w-tag-' + statusInfo[1] + '"><i class="w-dot"></i>' + esc(statusInfo[0]) + '</span>' +
      (task.key ? '<span class="w-key">' + esc(task.key) + '</span>' : '') +
      '</div>';

    var meta = [];
    if (task.due) {
      var overdue = task.status !== 'done' && task.due < todayStr();
      meta.push('<span class="t-meta-item' + (overdue ? ' t-overdue' : '') + '" title="Срок">' + ICON_CLOCK + esc(task.due) + '</span>');
    }
    if (task.assignee) meta.push('<span class="t-meta-item" title="Исполнитель">' + esc(task.assignee) + '</span>');
    (task.labels || []).slice(0, 4).forEach(function (label) { meta.push('<span class="w-tag">' + esc(label) + '</span>'); });

    var check = Array.isArray(task.checklist) ? task.checklist : [];
    var checkDone = 0;
    check.forEach(function (item) { if (item && item.done) checkDone += 1; });
    var checkHtml = '';
    if (check.length) {
      checkHtml = '<div class="t-check">' +
        '<div class="t-check-head"><span>Чек-лист</span><span class="t-check-count">' + checkDone + '/' + check.length + '</span></div>' +
        check.map(function (item) {
          var done = !!(item && item.done);
          return '<div class="t-check-item' + (done ? ' t-check-done' : '') + '">' +
            '<span class="t-check-box' + (done ? ' t-check-box-done' : '') + '">' + (done ? '✓' : '') + '</span>' +
            '<span>' + esc(item && item.text ? item.text : '') + '</span></div>';
        }).join('') +
        '</div>';
    }

    var desc = task.description && task.description.trim()
      ? '<div class="w-md t-desc">' + Md.render(task.description) + '</div>'
      : '';

    root.innerHTML = '<div class="w-card" data-kind="task" style="--w-a:' + accent + '">' +
      '<div class="w-stripe"></div>' +
      headHtml(ICON_TASK, task.title || task.key || 'Задача', headSub, pin) +
      '<div class="w-body">' +
        row +
        (meta.length ? '<div class="t-meta">' + meta.join('') + '</div>' : '') +
        checkHtml +
        desc +
      '</div></div>';
    bind(pin);
    if (desc && Md.hasWidgets && Md.hasWidgets(task.description) && Md.hydrateWidgets) {
      Md.hydrateWidgets(root, { keyPrefix: 'task:' + task.id, accent: accent, interactive: false, media: media, readDocument: docRead });
    }
    var changed = Md.hydrateMermaid(root);
    watchImages();
    reportHeight();
    if (changed && changed.then) changed.then(function (drawn) { if (drawn) reportHeight(); });
  }

  function render(state) {
    if (!state || !state.item) { root.innerHTML = ''; reportHeight(); return; }
    var widget = state.widget || {};
    // autoH:false (drag-resize or the desktop drawer) switches the card to the fixed-height layout.
    setFixed(widget.autoH === false);
    if (state.kind === 'task' || widget.kind === 'task') renderTask(state.item, widget, state.media);
    else renderWidget(state.item, widget, state.media);
  }

  // A width change (grip drag or the drawer) reflows the card: refit an auto-height window.
  window.addEventListener('resize', reportHeight);
  // Document widgets load their text (and Mermaid drawings) asynchronously: grow the window then.
  if (typeof MutationObserver === 'function') {
    try { new MutationObserver(reportHeight).observe(root, { childList: true, subtree: true }); } catch (e) { /* ignore */ }
  }
  createGrips();
  if (api.onState) api.onState(render);
  if (api.refresh) api.refresh();
  if (document.fonts && document.fonts.ready && document.fonts.ready.then) document.fonts.ready.then(reportHeight);
  window.addEventListener('resize', reportHeight);
})();
