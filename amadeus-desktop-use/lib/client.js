window.__ModuleLoader__.load({
  id: "amadeus-desktop-use",
  factory: function (require) {
    var module = { exports: {} };
    var exports = module.exports;
    var React = require("react");
    var inject = ["slots"];
    var SETTINGS_PATH = "/amadeus-desktop-use/settings";
    var STATE_PATH = "/amadeus-desktop-use/state";
    var CURSOR_PATH = "/amadeus-desktop-use/cursor";
    var UPLOAD_PATH = "/amadeus-desktop-use/cursor-upload";
    var REMOVE_PATH = "/amadeus-desktop-use/cursor-remove";
    var SECTION = "amadeus-desktop-use-settings";
    var CSS_ID = "amadeus-desktop-use-settings-style";
    var DEFAULTS = { mode: "mouse", showInChat: true, cursorSize: 42 };
    var h = React.createElement;

    function url(path) {
      try { return new URL(String(path).replace(/^\/+/, ""), document.baseURI).pathname; }
      catch (_) { return path; }
    }

    function installStyles() {
      if (document.getElementById(CSS_ID)) return;
      var style = document.createElement("style");
      style.id = CSS_ID;
      style.textContent = [
        ".adu-page{display:flex;flex-direction:column;gap:20px;max-width:760px;color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.5}",
        ".adu-head{display:flex;flex-direction:column;gap:4px}.adu-head h2{margin:0;font-size:18px;line-height:26px;font-weight:600}.adu-head p{margin:0;color:var(--dsw-alias-label-secondary)}",
        ".adu-card{display:flex;flex-direction:column;gap:14px;padding:16px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}",
        ".adu-card h3{margin:0;font-size:14px;line-height:20px;font-weight:600}.adu-note{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}",
        ".adu-modes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.adu-mode{position:relative;display:flex;align-items:flex-start;gap:10px;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base);cursor:pointer;transition:border-color .15s,background-color .15s}.adu-mode:hover{background:var(--dsw-alias-interactive-bg-hover)}.adu-mode:has(input:checked){border-color:var(--dsw-alias-state-business-primary);box-shadow:inset 0 0 0 1px var(--dsw-alias-state-business-primary)}.adu-mode input{margin:3px 0 0;accent-color:var(--dsw-alias-state-business-primary)}.adu-mode-copy{display:flex;flex-direction:column;gap:3px}.adu-mode-copy strong{font-size:13px;font-weight:600}.adu-mode-copy span{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:17px}",
        ".adu-preview-row{display:grid;grid-template-columns:150px minmax(0,1fr);gap:14px;align-items:center}.adu-preview{position:relative;height:112px;overflow:hidden;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background-color:var(--dsw-alias-bg-base);background-image:linear-gradient(45deg,var(--dsw-alias-bg-layer-2) 25%,transparent 25%),linear-gradient(-45deg,var(--dsw-alias-bg-layer-2) 25%,transparent 25%),linear-gradient(45deg,transparent 75%,var(--dsw-alias-bg-layer-2) 75%),linear-gradient(-45deg,transparent 75%,var(--dsw-alias-bg-layer-2) 75%);background-size:16px 16px;background-position:0 0,0 8px,8px -8px,-8px 0}.adu-preview-cursor{position:absolute;left:44%;top:43%;transform:translate(-2px,-2px);object-fit:contain}.adu-preview-caption{position:absolute;left:calc(44% + 38px);top:43%;max-width:calc(56% - 42px);padding:6px 9px;border:0;border-radius:7px;background:#2d2d31;color:#f5f5f7;font-size:10px;font-weight:500;line-height:14px;box-shadow:0 2px 8px #0008;overflow-wrap:anywhere}.adu-preview-copy{display:flex;flex-direction:column;gap:5px;min-width:0}.adu-preview-copy strong{font-weight:600}.adu-preview-copy span{color:var(--dsw-alias-label-secondary);font-size:12px}",
        ".adu-row{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}.adu-row-label{display:flex;flex-direction:column;gap:2px;min-width:0}.adu-row-label strong{font-weight:500}.adu-row-label span{font-size:12px;color:var(--dsw-alias-label-secondary)}.adu-control{display:flex;align-items:center;gap:10px}.adu-control input[type=color]{width:34px;height:30px;padding:2px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:var(--dsw-alias-bg-base);cursor:pointer}.adu-range{width:150px;accent-color:var(--dsw-alias-state-business-primary)}.adu-value{width:36px;text-align:right;font-size:12px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}",
        ".adu-button{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer;transition:background-color .15s,border-color .15s}.adu-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.adu-button:focus-visible,.adu-mode:has(input:focus-visible){outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}.adu-button:disabled{opacity:.55;cursor:wait}.adu-button-primary{border-color:var(--dsw-alias-state-business-primary);background:var(--dsw-alias-state-business-primary);color:#fff}.adu-button-primary:hover:not(:disabled){filter:brightness(1.06)}.adu-upload-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.adu-status{min-height:18px;color:var(--dsw-alias-label-secondary);font-size:12px}.adu-status[data-tone='error']{color:var(--dsw-alias-state-error-primary)}.adu-status[data-tone='success']{color:var(--dsw-alias-state-success-primary)}",
        "@media(max-width:560px){.adu-modes{grid-template-columns:1fr}.adu-preview-row{grid-template-columns:1fr}.adu-preview{max-width:220px;width:100%}.adu-range{width:min(150px,42vw)}}",
        "@media(prefers-reduced-motion:reduce){.adu-mode,.adu-button{transition:none}}",
        ".adu-chat-pill{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 9px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;font-weight:500;cursor:pointer;white-space:nowrap;transition:background-color .12s ease,opacity .12s ease}.adu-chat-pill:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.adu-chat-pill:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}.adu-chat-pill:disabled{opacity:.55;cursor:wait}.adu-chat-pill-dot{width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-label-tertiary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-label-tertiary) 16%,transparent)}.adu-chat-pill[data-state='on']{color:var(--dsw-alias-label-primary)}.adu-chat-pill[data-state='on'] .adu-chat-pill-dot{background:var(--dsw-alias-state-success-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-state-success-primary) 18%,transparent)}.adu-chat-pill[data-state='error'] .adu-chat-pill-dot{background:var(--dsw-alias-state-error-primary)}",
      ].join("");
      style.textContent += [
        ".adu-page{max-width:920px;gap:24px;padding-top:8px;font-size:14px}",
        ".adu-head{gap:6px}.adu-head h2{font-size:22px;line-height:30px;letter-spacing:-.02em}.adu-head p{max-width:68ch;line-height:20px}",
        ".adu-card{gap:16px;padding:20px 22px;border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#a88dff) 16%,var(--dsw-alias-border-l1));border-radius:16px;background:linear-gradient(145deg,color-mix(in srgb,var(--dsw-alias-state-business-primary,#a88dff) 4%,var(--dsw-alias-bg-layer-1)),var(--dsw-alias-bg-layer-1))}",
        ".adu-card h3{font-size:15px;line-height:22px}.adu-mode{padding:14px;border-radius:12px;transition:transform .16s ease,border-color .16s ease,background-color .16s ease}.adu-mode:hover{transform:translateY(-1px)}.adu-mode:has(input:checked){background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#a88dff) 8%,var(--dsw-alias-bg-base))}",
        ".adu-preview-row{grid-template-columns:180px minmax(0,1fr);gap:18px}.adu-preview{height:132px;border-radius:14px}.adu-preview-caption{border-radius:9px}.adu-button{min-height:36px;padding:0 14px;border-radius:10px;font-size:13px}.adu-button-primary{box-shadow:0 5px 16px color-mix(in srgb,var(--dsw-alias-state-business-primary,#a88dff) 24%,transparent)}",
        ".adu-control input:focus-visible,.adu-range:focus-visible,.adu-control input[type=color]:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#a88dff);outline-offset:3px}.adu-status{padding:4px 0}.adu-page ::selection{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#a88dff) 35%,transparent);color:var(--dsw-alias-label-primary)}",
        "@media(max-width:560px){.adu-card{padding:16px}.adu-preview-row{grid-template-columns:1fr}.adu-preview{max-width:none;width:100%}}",
      ].join("");
      document.head.appendChild(style);
    }

    function DesktopUsePill() {
      var pair = React.useState({ phase: "loading", enabled: false, showInChat: true, busy: false, error: "" });
      var view = pair[0], setView = pair[1];
      var load = React.useCallback(function () {
        fetch(url(STATE_PATH), { cache: "no-store", headers: { accept: "application/json" } })
          .then(function (response) { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
          .then(function (body) {
            if (!body || !body.ok) throw new Error(body && body.error || "Не удалось прочитать режим Desktop Use.");
            setView({ phase: "ready", enabled: body.enabled === true, showInChat: body.showInChat !== false, busy: false, error: "" });
          })
          .catch(function (error) { setView(function (previous) { return Object.assign({}, previous, { phase: "error", busy: false, error: String(error.message || error) }); }); });
      }, []);
      React.useEffect(function () {
        load();
        var timer = window.setInterval(load, 4000);
        window.addEventListener("focus", load);
        return function () { window.clearInterval(timer); window.removeEventListener("focus", load); };
      }, [load]);
      var toggle = function () {
        if (view.phase !== "ready" || view.busy) return;
        var next = !view.enabled;
        setView(function (previous) { return Object.assign({}, previous, { busy: true, error: "" }); });
        fetch(url(STATE_PATH), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled: next }) })
          .then(function (response) { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
          .then(function (body) {
            if (!body || !body.ok) throw new Error(body && body.error || "Не удалось переключить Desktop Use.");
            setView({ phase: "ready", enabled: body.enabled === true, showInChat: body.showInChat !== false, busy: false, error: "" });
          })
          .catch(function (error) { setView(function (previous) { return Object.assign({}, previous, { busy: false, error: String(error.message || error) }); }); });
      };
      if (view.phase === "ready" && !view.showInChat) return null;
      var title = view.phase === "error" ? "Desktop Use: " + view.error : view.enabled ? "Desktop Use включён — инструменты рабочего стола доступны" : "Desktop Use выключен — инструменты рабочего стола скрыты";
      return h("button", {
        type: "button", className: "adu-chat-pill", "data-state": view.phase === "error" ? "error" : view.enabled ? "on" : "off",
        role: "switch", "aria-checked": view.enabled === true, "aria-label": "Desktop Use", title: title,
        onClick: toggle, disabled: view.phase !== "ready" || view.busy,
      }, h("span", { className: "adu-chat-pill-dot", "aria-hidden": "true" }), h("span", null, "Desktop Use"));
    }

    function SettingsPage() {
      var viewPair = React.useState({ phase: "loading", settings: DEFAULTS, enabled: false, hasCustomCursor: false, cursorVersion: 0 });
      var view = viewPair[0], setView = viewPair[1];
      var draftPair = React.useState(DEFAULTS);
      var draft = draftPair[0], setDraft = draftPair[1];
      var statusPair = React.useState({ text: "", tone: "" });
      var status = statusPair[0], setStatus = statusPair[1];
      var uploadPair = React.useState(false);
      var uploading = uploadPair[0], setUploading = uploadPair[1];
      var busyPair = React.useState(false);
      var busy = busyPair[0], setBusy = busyPair[1];
      var draftRef = React.useRef(draft);
      var saveTimer = React.useRef(null);
      draftRef.current = draft;

      var load = React.useCallback(function () {
        fetch(url(SETTINGS_PATH), { cache: "no-store", headers: { accept: "application/json" } })
          .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
          .then(function (body) {
            if (!body || !body.ok) throw new Error(body && body.error || "Не удалось загрузить параметры.");
            var next = Object.assign({}, DEFAULTS, body.settings || {});
            setView({ phase: "ready", settings: next, enabled: body.enabled === true, hasCustomCursor: body.hasCustomCursor === true, cursorVersion: Number(body.cursorVersion) || 0 });
            setDraft(next);
            setStatus({ text: "", tone: "" });
          })
          .catch(function (error) { setView({ phase: "error", settings: DEFAULTS, hasCustomCursor: false, cursorVersion: 0 }); setStatus({ text: "Не удалось подключиться к DSH: " + String(error.message || error), tone: "error" }); });
      }, []);

      var save = React.useCallback(function (next) {
        setBusy(true);
        return fetch(url(SETTINGS_PATH), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(next) })
          .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
          .then(function (body) {
            if (!body || !body.ok) throw new Error(body && body.error || "Не удалось сохранить настройки.");
            setView(function (previous) { return Object.assign({}, previous, { phase: "ready", settings: Object.assign({}, DEFAULTS, body.settings || next), enabled: body.enabled === true, hasCustomCursor: body.hasCustomCursor === true, cursorVersion: Number(body.cursorVersion) || 0 }); });
            setStatus({ text: "Сохранено", tone: "success" });
            return body;
          })
          .catch(function (error) { setStatus({ text: "Не сохранено: " + String(error.message || error), tone: "error" }); throw error; })
          .finally(function () { setBusy(false); });
      }, []);

      React.useEffect(function () { load(); return function () { if (saveTimer.current) clearTimeout(saveTimer.current); }; }, [load]);
      React.useEffect(function () {
        if (view.phase !== "ready" || JSON.stringify(draft) === JSON.stringify(view.settings)) return undefined;
        if (saveTimer.current) clearTimeout(saveTimer.current);
        var next = draft;
        saveTimer.current = setTimeout(function () { save(next).catch(function () {}); }, 450);
        return function () { if (saveTimer.current) clearTimeout(saveTimer.current); };
      }, [draft, view.phase, view.settings, save]);

      var patch = function (key, value) {
        setDraft(function (previous) { return Object.assign({}, previous, { [key]: value }); });
        setStatus({ text: "Изменения сохраняются…", tone: "" });
      };
      var changeEnabled = function (enabled) {
        setStatus({ text: "Обновляю доступ Desktop Use…", tone: "" });
        fetch(url(STATE_PATH), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled: enabled }) })
          .then(function (response) { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
          .then(function (body) {
            if (!body || !body.ok) throw new Error(body && body.error || "Не удалось переключить Desktop Use.");
            setView(function (previous) { return Object.assign({}, previous, { enabled: body.enabled === true }); });
            setStatus({ text: body.enabled ? "Desktop Use включён" : "Desktop Use выключен", tone: "success" });
          })
          .catch(function (error) { setStatus({ text: "Не удалось изменить доступ: " + String(error.message || error), tone: "error" }); });
      };
      var cursorSrc = view.hasCustomCursor ? url(CURSOR_PATH) + "?v=" + view.cursorVersion : "";
      var upload = function (event) {
        var file = event.target.files && event.target.files[0];
        event.target.value = "";
        if (!file) return;
        if (file.type !== "image/png" || file.size > 512 * 1024) { setStatus({ text: "Нужен PNG до 512 КБ.", tone: "error" }); return; }
        setUploading(true); setStatus({ text: "Загружаю курсор…", tone: "" });
        fetch(url(UPLOAD_PATH), { method: "POST", headers: { "content-type": "image/png" }, body: file })
          .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
          .then(function (body) {
            if (!body || !body.ok) throw new Error(body && body.error || "Загрузка не удалась.");
            setView(function (previous) { return Object.assign({}, previous, { hasCustomCursor: true, cursorVersion: Number(body.cursorVersion) || Date.now() }); });
            setStatus({ text: "Курсор загружен", tone: "success" });
          })
          .catch(function (error) { setStatus({ text: "Не удалось загрузить: " + String(error.message || error), tone: "error" }); })
          .finally(function () { setUploading(false); });
      };
      var removeCursor = function () {
        setUploading(true);
        fetch(url(REMOVE_PATH), { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })
          .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
          .then(function (body) { if (!body || !body.ok) throw new Error(body && body.error || "Не удалось удалить курсор."); setView(function (previous) { return Object.assign({}, previous, { hasCustomCursor: false, cursorVersion: Date.now() }); }); setStatus({ text: "Используется курсор по умолчанию", tone: "success" }); })
          .catch(function (error) { setStatus({ text: "Не удалось удалить: " + String(error.message || error), tone: "error" }); })
          .finally(function () { setUploading(false); });
      };

      if (view.phase === "loading") return h("div", { className: "adu-page" }, h("div", { className: "adu-head" }, h("h2", null, "Desktop Use"), h("p", null, "Загружаю параметры указателя…")));
      if (view.phase === "error") return h("div", { className: "adu-page" }, h("div", { className: "adu-head" }, h("h2", null, "Desktop Use"), h("p", null, "Параметры указателя")), h("p", { className: "adu-status", "data-tone": "error" }, status.text), h("button", { className: "adu-button", type: "button", onClick: load }, "Повторить"));

      var modeGroup = h("fieldset", { className: "adu-card", style: { border: 0, padding: 0, margin: 0 } },
        h("legend", { style: { padding: 0, marginBottom: 10, fontWeight: 600 } }, "Режим управления"),
        h("div", { className: "adu-modes" },
          h("label", { className: "adu-mode" }, h("input", { type: "radio", name: "adu-mode", value: "mouse", checked: draft.mode === "mouse", onChange: function () { patch("mode", "mouse"); } }), h("span", { className: "adu-mode-copy" }, h("strong", null, "Курсор мыши"), h("span", null, "Обычные клики и перемещение. Курсор Windows также двигается."))),
          h("label", { className: "adu-mode" }, h("input", { type: "radio", name: "adu-mode", value: "stylus", checked: draft.mode === "stylus", onChange: function () { patch("mode", "stylus"); } }), h("span", { className: "adu-mode-copy" }, h("strong", null, "Стилус"), h("span", null, "Движение и нажатия идут как Windows Pen; колесо остаётся мышиным вводом.")))));

      var accessCard = h("section", { className: "adu-card" }, h("h3", null, "Доступ к компьютеру"),
        h("label", { className: "adu-row" }, h("span", { className: "adu-row-label" }, h("strong", null, "Разрешить Desktop Use"), h("span", null, "Включает инструменты для агента. Можно управлять этой настройкой кнопкой в чате.")), h("input", { type: "checkbox", checked: view.enabled === true, onChange: function (e) { changeEnabled(e.target.checked); } })),
        h("label", { className: "adu-row" }, h("span", { className: "adu-row-label" }, h("strong", null, "Показывать кнопку в чате"), h("span", null, draft.showInChat ? "Кнопка Desktop Use будет рядом с полем ввода." : "Кнопка скрыта; режим включается переключателем выше.")), h("input", { type: "checkbox", checked: draft.showInChat !== false, onChange: function (e) { patch("showInChat", e.target.checked); } })));

      var preview = h("div", { className: "adu-preview-row" },
        h("div", { className: "adu-preview", "aria-label": "Предпросмотр курсора" },
          view.hasCustomCursor ? h("img", { className: "adu-preview-cursor", src: cursorSrc, alt: "Загруженный курсор", style: { width: draft.cursorSize, height: draft.cursorSize } }) : h("svg", { className: "adu-preview-cursor", width: draft.cursorSize, height: draft.cursorSize, viewBox: "0 0 34 42", "aria-hidden": "true" }, h("path", { d: "M3 2 3 32 11 24 17 38 23 35 17 21 29 20Z", fill: "#dedee2", stroke: "#202024", strokeWidth: "2", strokeLinejoin: "round" })),
          h("span", { className: "adu-preview-caption" }, "Нажимаю: Сохранить")),
        h("div", { className: "adu-preview-copy" }, h("strong", null, view.hasCustomCursor ? "Загруженный курсор" : "Курсор агента"), h("span", null, draft.mode === "stylus" ? "Режим стилуса" : "Режим мыши")));

      var cursorCard = h("section", { className: "adu-card" }, h("h3", null, "Вид курсора"), preview,
        h("div", { className: "adu-upload-actions" },
          h("label", { className: "adu-button adu-button-primary" }, "Загрузить PNG", h("input", { type: "file", accept: "image/png,.png", onChange: upload, disabled: uploading, style: { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" } })),
          view.hasCustomCursor ? h("button", { className: "adu-button", type: "button", onClick: removeCursor, disabled: uploading }, "Сбросить") : null,
          h("span", { className: "adu-note" }, "PNG с прозрачностью, до 128 × 128 px и 512 КБ.")),
        h("div", { className: "adu-row" }, h("label", { className: "adu-row-label", htmlFor: "adu-size" }, h("strong", null, "Размер"), h("span", null, "Размер изображения курсора на экране")), h("div", { className: "adu-control" }, h("input", { id: "adu-size", className: "adu-range", type: "range", min: 24, max: 80, step: 2, value: draft.cursorSize, onChange: function (e) { patch("cursorSize", Number(e.target.value)); } }), h("output", { className: "adu-value" }, draft.cursorSize + "px"))));

      return h("main", { className: "adu-page" },
        h("header", { className: "adu-head" }, h("h2", null, "Desktop Use"), h("p", null, "Курсор агента и режим ввода.")),
        accessCard,
        modeGroup,
        cursorCard,
        h("p", { className: "adu-note" }, "Кнопка в чате и переключатель выше управляют доступом Desktop Use. В режиме стилуса Windows передаёт события PT_PEN; некоторые приложения принимают только мышь."),
        h("div", { className: "adu-status", role: "status", "aria-live": "polite", "data-tone": status.tone }, status.text));
    }

    function registerPage(ctx) {
      ctx.slots.inject("settings.section", function () {
        return ctx.slots.register({ name: "settings.section", id: SECTION, order: 63, label: function () { return "Desktop Use"; } }, SettingsPage);
      });
    }

    function registerComposerPill(ctx) {
      ctx.slots.inject("conversation.input.left", function () {
        return ctx.slots.register({
          name: "conversation.input.left",
          id: "amadeus-desktop-use-computer-use",
          order: 25,
          label: function () { return "Desktop Use"; },
          inject: function (sessionId) { return { sessionId: sessionId }; },
        }, DesktopUsePill);
      });
    }

    function apply(ctx) {
      installStyles();
      try { registerPage(ctx); } catch (error) { console.error("[amadeus-desktop-use] settings page registration failed:", error); }
      try { registerComposerPill(ctx); } catch (error) { console.error("[amadeus-desktop-use] composer button registration failed:", error); }
    }

    exports.apply = apply;
    exports.inject = inject;
  },
});
