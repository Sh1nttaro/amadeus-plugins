window.__ModuleLoader__.load({
  id: "amadeus-notes",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
    var react = require("react");
    var h = react.createElement;
    var useState = react.useState;
    var useEffect = react.useEffect;
    var useMemo = react.useMemo;
    var useRef = react.useRef;

    // Shared DSH UI kit (seed module of the client shell). Guarded so the plugin
    // still loads with native fallbacks if a future client drops the seed.
    var prim = (function () {
      try { return require("@deepseek-ai/dsh-client-ui-primitives") || {}; } catch (e) { return {}; }
    })();

    // ------------------------------------------------------------------ constants
    var STATUSES = ["todo", "in_progress", "review", "done"];
    var STATUS_LABELS = { todo: "К выполнению", in_progress: "В работе", review: "На проверке", done: "Готово" };
    var STATUS_COLORS = { todo: "#8b93a7", in_progress: "#3b82f6", review: "#a855f7", done: "#22c55e" };
    var TYPES = ["task", "story", "bug"];
    var TYPE_LABELS = { task: "Задача", story: "История", bug: "Баг" };
    var TYPE_COLORS = { task: "#3b82f6", story: "#22c55e", bug: "#ef4444" };
    var TYPE_ICONS = { task: "▣", story: "◆", bug: "✕" };
    var PRIORITIES = ["lowest", "low", "medium", "high", "highest"];
    var PRIORITY_LABELS = { lowest: "Самый низкий", low: "Низкий", medium: "Средний", high: "Высокий", highest: "Критический" };
    var PRIORITY_COLORS = { lowest: "#64748b", low: "#0ea5e9", medium: "#f59e0b", high: "#f97316", highest: "#ef4444" };
    var PRIORITY_SIGNS = { lowest: "⤓", low: "↓", medium: "=", high: "↑", highest: "⤒" };
    var WIDGET_COLORS = ["violet", "blue", "cyan", "green", "amber", "rose"];
    var WIDGET_COLOR_VALUES = { violet: "#8b5cf6", blue: "#3b82f6", cyan: "#06b6d4", green: "#22c55e", amber: "#f59e0b", rose: "#f43f5e" };

    var API_TASKS = "/amadeus-notes/tasks";
    var API_WIDGETS = "/amadeus-notes/widgets";
    var API_STATE = "/amadeus-notes/state";
    var API_DESKTOP = "/amadeus-notes/desktop";
    var MERMAID_SRC = "/amadeus-notes/assets/mermaid.min.js";
    var WIDGETBOX_SRC = "/amadeus-notes/assets/widgetbox.js";
    var API_WIDGET_EXAMPLES = "/amadeus-notes/widget-examples";
    var API_MEDIA = "/amadeus-notes/media";

    var PANEL_ID = "amadeus-notes";

    // ------------------------------------------------------------------ ui kit
    // Thin wrappers over @deepseek-ai/dsh-client-ui-primitives with native
    // fallbacks, so every control looks exactly like the rest of the shell.
    function Btn(props) {
      if (prim.Button) return h(prim.Button, props);
      var rest = {};
      Object.keys(props).forEach(function (key) {
        if (key !== "variant" && key !== "size" && key !== "icon") rest[key] = props[key];
      });
      rest.type = props.type || "button";
      rest.className = "an-btn" + (props.variant === "primary" ? " an-btn-primary" : "") + (props.className ? " " + props.className : "");
      return h("button", rest, props.icon || null, props.children);
    }

    function Tag(props) {
      if (prim.Tag) return h(prim.Tag, { tone: props.tone, className: props.className }, props.children);
      return h("span", { className: "an-tag an-tag-" + (props.tone || "neutral") + (props.className ? " " + props.className : "") }, props.children);
    }

    function Tip(props) {
      if (prim.Tooltip) {
        return h(prim.Tooltip, { label: props.label, delayMs: props.delayMs || 350, side: props.side || "bottom" }, props.children);
      }
      return props.children;
    }

    function Ic(props) {
      var Comp = prim[props.name];
      if (!Comp) return null;
      return h(Comp, { size: props.size || 16, className: props.className });
    }

    /** Monitor glyph for "pin to desktop" buttons (the kit has no desktop icon). */
    function DeskIcon(props) {
      var size = props.size || 15;
      return h("svg", {
        width: size,
        height: size,
        viewBox: "0 0 16 16",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 1.3,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true"
      },
        h("rect", { x: "1.6", y: "2.6", width: "12.8", height: "8.6", rx: "1.6" }),
        h("path", { d: "M5.4 13.6h5.2M8 11.2v2.4" })
      );
    }

    /** Small icons for the desktop drawer list (widget / task / visibility). */
    function DrawerWidgetIcon(props) {
      var size = props.size || 15;
      return h("svg", { width: size, height: size, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.3, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
        h("path", { d: "M3.2 2.4h9.6v7.4L9.4 13.6H3.2z" }),
        h("path", { d: "M9.4 13.6v-3.2a.3.3 0 0 1 .3-.3h3.1" }),
        h("path", { d: "M5.2 5.2h5.4M5.2 7.6h3.4" })
      );
    }

    function DrawerTaskIcon(props) {
      var size = props.size || 15;
      return h("svg", { width: size, height: size, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.3, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
        h("rect", { x: "2.6", y: "2.6", width: "10.8", height: "10.8", rx: "3.1" }),
        h("path", { d: "M5.4 8.2l1.8 1.8 3.4-3.6" })
      );
    }

    function EyeIcon(props) {
      var size = props.size || 15;
      return h("svg", { width: size, height: size, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.3, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
        h("path", { d: "M1.6 8c1.5-2.7 3.8-4.1 6.4-4.1S12.9 5.3 14.4 8c-1.5 2.7-3.8 4.1-6.4 4.1S3.1 10.7 1.6 8z" }),
        h("circle", { cx: "8", cy: "8", r: "2" }),
        props.off ? h("path", { d: "M2.6 13.4L13.4 2.6" }) : null
      );
    }

    function SearchBox(props) {
      if (prim.Input) {
        return h(prim.Input, {
          icon: props.icon === null ? null : h(Ic, { name: "IconSearchOutlineRegular", size: 14 }),
          placeholder: props.placeholder,
          value: props.value,
          onChange: props.onChange,
          onKeyDown: props.onKeyDown,
          className: "an-searchbox" + (props.className ? " " + props.className : "")
        });
      }
      return h("input", {
        className: "an-search" + (props.className ? " " + props.className : ""),
        placeholder: props.placeholder,
        value: props.value,
        onChange: props.onChange,
        onKeyDown: props.onKeyDown
      });
    }

    function ViewSwitch(props) {
      if (prim.SegmentedControl) {
        return h(prim.SegmentedControl, {
          id: props.id,
          value: props.value,
          options: props.options,
          onChange: props.onChange,
          label: props.label
        });
      }
      return h("div", { className: "an-seg", role: "tablist", "aria-label": props.label },
        props.options.map(function (option) {
          return h("button", {
            key: option.value,
            type: "button",
            role: "tab",
            "aria-selected": option.value === props.value,
            className: "an-seg-btn" + (option.value === props.value ? " an-seg-btn-active" : ""),
            onClick: function () { props.onChange(option.value); }
          }, option.label);
        })
      );
    }

    function PageTabs(props) {
      if (prim.SegmentedTabs) {
        return h(prim.SegmentedTabs, {
          items: props.items,
          value: props.value,
          onChange: props.onChange,
          label: props.label,
          className: "an-tabs"
        });
      }
      return h("div", { className: "an-tabs an-fallback-tabs", role: "tablist", "aria-label": props.label },
        props.items.map(function (item) {
          return h("button", {
            key: item.value,
            type: "button",
            role: "tab",
            "aria-selected": item.value === props.value,
            className: "an-fallback-tab" + (item.value === props.value ? " an-fallback-tab-active" : ""),
            onClick: function () { props.onChange(item.value); }
          }, item.label);
        })
      );
    }

    // Mermaid is loaded lazily from the plugin's own route (it is ~3.5 MB), only
    // when the document actually contains a ```mermaid block.
    var mermaidLoading = null;
    var mermaidSeq = 0;

    function pageIsDark() {
      try {
        var bg = String(getComputedStyle(document.body).backgroundColor || "");
        var m = bg.match(/rgba?\(([^)]+)\)/);
        if (!m) return false;
        var parts = m[1].split(",").map(function (v) { return parseFloat(v); });
        if (parts.length >= 3 && parts[3] !== 0) return (parts[0] * 0.299 + parts[1] * 0.587 + parts[2] * 0.114) < 128;
      } catch (e) {}
      return false;
    }

    function ensureMermaid() {
      if (typeof window !== "undefined" && window.mermaid && typeof window.mermaid.render === "function") return Promise.resolve(window.mermaid);
      if (mermaidLoading) return mermaidLoading;
      mermaidLoading = new Promise(function (resolve, reject) {
        if (typeof document === "undefined") { reject(new Error("no document")); return; }
        var script = document.createElement("script");
        script.src = MERMAID_SRC;
        script.async = true;
        script.dataset.pluginAsset = "amadeus-notes-mermaid";
        script.onload = function () {
          try {
            if (!window.mermaid) throw new Error("mermaid не загрузился");
            window.mermaid.initialize({
              startOnLoad: false,
              securityLevel: "strict",
              theme: pageIsDark() ? "dark" : "default",
              fontFamily: "inherit",
              themeVariables: { background: "transparent" }
            });
            resolve(window.mermaid);
          } catch (e) { mermaidLoading = null; reject(e); }
        };
        script.onerror = function () { mermaidLoading = null; reject(new Error("Не удалось загрузить mermaid")); };
        document.head.appendChild(script);
      });
      return mermaidLoading;
    }

    function MermaidDiagram(props) {
      var source = String(props.source || "").trim();
      var svgState = useState("");
      var svg = svgState[0];
      var setSvg = svgState[1];
      var errState = useState("");
      var err = errState[0];
      var setErr = errState[1];

      useEffect(function () {
        var alive = true;
        if (!source) return undefined;
        setErr("");
        ensureMermaid().then(function (mermaid) {
          var id = "an-mermaid-" + (++mermaidSeq) + "-" + Date.now();
          return mermaid.render(id, source).then(function (res) {
            if (!alive) return;
            if (res && res.svg) setSvg(res.svg);
            else setErr("Пустая диаграмма");
          }, function (e) {
            if (alive) setErr(String((e && e.message) || e).split("\n")[0]);
          });
        }).catch(function (e) {
          if (alive) setErr(String((e && e.message) || e));
        });
        return function () { alive = false; };
      }, [source]);

      if (err) {
        return h("div", { className: "an-mermaid an-mermaid-error" },
          h("pre", null, h("code", null, source)),
          h("div", { className: "an-mermaid-msg" }, "Mermaid: " + err)
        );
      }
      if (!svg) {
        return h("div", { className: "an-mermaid an-mermaid-loading" },
          h("pre", null, h("code", null, source))
        );
      }
      return h("div", { className: "an-mermaid", dangerouslySetInnerHTML: { __html: svg } });
    }

    // Widget cards (```widget blocks) are drawn by the same script the desktop
    // companion uses — companion/renderer/widgetbox.js — served same-origin here.
    // It is tiny and loaded lazily on the first widget in the page.
    var widgetboxLoading = null;

    function ensureWidgetbox() {
      if (typeof window !== "undefined" && window.AmadeusWidgets && typeof window.AmadeusWidgets.update === "function") {
        return Promise.resolve(window.AmadeusWidgets);
      }
      if (widgetboxLoading) return widgetboxLoading;
      widgetboxLoading = new Promise(function (resolve, reject) {
        if (typeof document === "undefined") { reject(new Error("no document")); return; }
        var script = document.createElement("script");
        script.src = WIDGETBOX_SRC;
        script.async = true;
        script.dataset.pluginAsset = "amadeus-notes-widgetbox";
        script.onload = function () {
          try {
            if (!window.AmadeusWidgets || typeof window.AmadeusWidgets.update !== "function") throw new Error("widgetbox.js не загрузился");
            resolve(window.AmadeusWidgets);
          } catch (e) { widgetboxLoading = null; reject(e); }
        };
        script.onerror = function () { widgetboxLoading = null; reject(new Error("Не удалось загрузить виджет")); };
        document.head.appendChild(script);
      });
      return widgetboxLoading;
    }

    var widgetExamplesCache = null;

    function loadWidgetExamples() {
      if (widgetExamplesCache) return Promise.resolve(widgetExamplesCache);
      return fetch(API_WIDGET_EXAMPLES).then(function (r) { return r.json(); }).then(function (d) {
        if (!d || d.ok === false) throw new Error((d && d.error) || "Не удалось получить примеры виджетов");
        widgetExamplesCache = d.examples || [];
        return widgetExamplesCache;
      });
    }

    /** One ```widget block: draws the card, sends clicks back through onAction. */
    function WidgetCard(props) {
      var hostRef = useRef(null);
      var sourceRef = useRef(props.source || "");
      sourceRef.current = props.source || "";
      var actionRef = useRef(props.onAction);
      actionRef.current = props.onAction;
      var interactiveRef = useRef(props.interactive !== false);
      interactiveRef.current = props.interactive !== false;
      var accentRef = useRef(props.accent);
      accentRef.current = props.accent;
      var errState = useState("");
      var err = errState[0];
      var setErr = errState[1];

      function options() {
        return {
          accent: accentRef.current || undefined,
          interactive: interactiveRef.current,
          // local:<name> media is served by the plugin route; raw file paths stay desktop-only.
          media: { base: API_MEDIA + "/", files: false },
          onAction: function (action) { if (actionRef.current) actionRef.current(action); }
        };
      }

      useEffect(function () {
        var alive = true;
        var host = hostRef.current;
        if (!host) return undefined;
        ensureWidgetbox().then(function (W) {
          if (!alive || !host) return;
          try { W.update(host, sourceRef.current, options()); }
          catch (e) { setErr(String((e && e.message) || e)); }
        }, function (e) { if (alive) setErr(String((e && e.message) || e)); });
        return function () { alive = false; };
      }, []);

      useEffect(function () {
        var W = typeof window !== "undefined" ? window.AmadeusWidgets : null;
        var host = hostRef.current;
        if (!W || !host || typeof W.update !== "function") return;
        try { W.update(host, props.source || "", options()); }
        catch (e) { setErr(String((e && e.message) || e)); }
      }, [props.source, props.accent]);

      useEffect(function () {
        return function () {
          var host = hostRef.current;
          var W = typeof window !== "undefined" ? window.AmadeusWidgets : null;
          if (host && W && typeof W.unmount === "function") { try { W.unmount(host); } catch (e) {} }
        };
      }, []);

      if (err) {
        return h("div", { className: "an-widget an-widget-error" },
          h("div", { className: "an-widget-msg" }, "Виджет: " + err),
          h("pre", null, h("code", null, String(props.source || "")))
        );
      }
      return h("div", { ref: hostRef, className: "an-widget" });
    }

    function MdView(props) {
      var className = "an-md an-md-fallback" + (props.className ? " " + props.className : "");
      return h("div", { className: className }, renderMarkdown(props.text));
    }

    function ModalShell(props) {
      if (prim.Modal) {
        return h(prim.Modal, {
          open: true,
          onClose: props.onClose,
          title: props.title,
          closeLabel: "Закрыть",
          className: "an-modal",
          footer: props.footer
        }, h("div", { className: "an-modal-scroll" }, props.children));
      }
      return h("div", { className: "an-overlay", onMouseDown: function (e) { if (e.target === e.currentTarget) props.onClose(); } },
        h("div", { className: "an-modal an-modal-fallback", role: "dialog", "aria-label": props.title },
          h("div", { className: "an-modal-head" },
            h("div", { className: "an-modal-title" }, props.title),
            h("button", { type: "button", className: "an-icon-btn", "aria-label": "Закрыть", onClick: props.onClose }, h("span", { "aria-hidden": "true" }, "✕"))
          ),
          h("div", { className: "an-modal-scroll" }, props.children),
          props.footer ? h("div", { className: "an-modal-foot" }, props.footer) : null
        )
      );
    }

    // ------------------------------------------------------------------ css
    var CSS = [
      // layout
      ".an-main{box-sizing:border-box;flex:1 1 auto;min-height:0;height:100%;width:100%;overflow-y:auto;padding:20px 36px 56px}",
      ".an-page{display:flex;flex-direction:column;gap:18px;width:100%;max-width:1160px;color:var(--dsw-alias-label-primary,#ededf0);font-size:14px;padding-bottom:24px}",
      // hero
      ".an-hero{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:16px 20px;border-radius:20px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:linear-gradient(115deg,color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 10%,var(--dsw-alias-bg-module-platform,#26272b)),var(--dsw-alias-bg-module-platform,#26272b) 68%)}",
      ".an-hero-icon{flex:none;display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:14px;color:var(--dsw-alias-state-business-primary,#5b7bff);background:linear-gradient(140deg,color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 24%,transparent),color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 9%,transparent));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 26%,transparent)}",
      ".an-hero-text{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1 1 240px}",
      ".an-hero-title{font-size:20px;font-weight:600;line-height:28px;letter-spacing:-.01em}",
      ".an-hero-sub{font-size:13px;line-height:19px;color:var(--dsw-alias-label-caption,#9a98a3);max-width:640px}",
      ".an-hero-tabs{flex:none;display:flex;align-items:center}",
      ".an-hero-right{flex:none;display:flex;align-items:center;gap:10px;flex-wrap:wrap}",
      // desktop drawer ("шторка") trigger + panel
      ".an-desk-toggle{display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 12px;border-radius:11px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:var(--dsw-alias-bg-layer-1,#18191d);color:var(--dsw-alias-label-secondary,#61666b);font:inherit;font-size:13px;font-weight:500;cursor:pointer;white-space:nowrap;transition:border-color .14s,background .14s,color .14s}",
      ".an-desk-toggle:hover{color:var(--dsw-alias-label-primary,#ededf0);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 45%,var(--dsw-alias-border-l3,#ffffff1f))}",
      ".an-desk-toggle-on,.an-desk-toggle-on:hover{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 55%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 12%,var(--dsw-alias-bg-layer-1,#18191d));color:var(--dsw-alias-label-primary,#ededf0)}",
      ".an-desk-toggle-ic{display:inline-flex;align-items:center}",
      ".an-desk-toggle-count{min-width:19px;height:19px;padding:0 5px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:600;font-variant-numeric:tabular-nums;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 20%,transparent);color:var(--dsw-alias-state-business-primary,#4d6bfe)}",
      ".an-desk-toggle-muted .an-desk-toggle-count{background:var(--dsw-alias-interactive-bg-hover,#ffffff0d);color:var(--dsw-alias-label-caption,#8a8f9d)}",
      ".an-drawer-layer{position:fixed;inset:0;z-index:60;display:flex;justify-content:flex-end}",
      ".an-drawer-scrim{position:absolute;inset:0;background:var(--dsw-alias-bg-mask-1,#0000003d);animation:an-fade .16s ease-out}",
      ".an-drawer{position:relative;display:flex;flex-direction:column;width:min(384px,100vw);height:100%;background:var(--dsw-alias-bg-layer-1,#fff);border-left:.5px solid var(--dsw-alias-border-l3,#ffffff1f);box-shadow:-18px 0 48px rgba(0,0,0,.22);animation:an-slide-in .2s cubic-bezier(.2,.8,.2,1)}",
      "@keyframes an-fade{from{opacity:0}to{opacity:1}}",
      "@keyframes an-slide-in{from{transform:translateX(30px);opacity:.35}to{transform:translateX(0);opacity:1}}",
      ".an-drawer-head{display:flex;align-items:center;gap:10px;padding:18px 16px 12px}",
      ".an-drawer-title{flex:1;display:flex;align-items:center;gap:10px;font-size:16px;font-weight:650;letter-spacing:-.01em;color:var(--dsw-alias-label-primary,#ededf0)}",
      ".an-drawer-title-ic{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:10px;color:var(--dsw-alias-state-business-primary,#4d6bfe);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 13%,transparent)}",
      ".an-drawer-close{flex:none;width:30px;height:30px;border:none;border-radius:9px;background:transparent;color:var(--dsw-alias-label-secondary,#61666b);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;font-size:14px;line-height:1;font-family:inherit;transition:background .12s,color .12s}",
      ".an-drawer-close:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff0d);color:var(--dsw-alias-label-primary,#ededf0)}",
      ".an-drawer-master{display:flex;align-items:center;gap:12px;margin:2px 14px 10px;padding:13px 14px;border-radius:15px;border:.5px solid color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 32%,var(--dsw-alias-border-l3,#ffffff1f));background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 7%,var(--dsw-alias-bg-layer-1,#fff));transition:border-color .15s,background .15s}",
      ".an-drawer-master-off{border-color:var(--dsw-alias-border-l3,#ffffff1f);background:var(--dsw-alias-bg-module-platform,#f5f6f7)}",
      ".an-drawer-master-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}",
      ".an-drawer-master-title{font-size:13.5px;font-weight:600;line-height:18px;color:var(--dsw-alias-label-primary,#ededf0)}",
      ".an-drawer-master-sub{font-size:11.5px;line-height:16px;color:var(--dsw-alias-label-secondary,#61666b)}",
      ".an-switch{position:relative;flex:none;width:42px;height:24px;padding:0;border:none;border-radius:999px;background:var(--dsw-alias-border-l4,#00000029);cursor:pointer;transition:background .16s}",
      ".an-switch-on{background:var(--dsw-alias-state-business-primary,#4d6bfe)}",
      ".an-switch-knob{position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.28);transition:transform .16s}",
      ".an-switch-on .an-switch-knob{transform:translateX(18px)}",
      ".an-switch:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 55%,transparent);outline-offset:2px}",
      ".an-drawer-error{margin:0 14px 8px}",
      ".an-drawer-body{flex:1 1 auto;min-height:0;overflow-y:auto;padding:4px 10px 14px;display:flex;flex-direction:column;gap:4px}",
      ".an-drawer-empty{margin:8px 4px;padding:22px 14px;border:.5px dashed var(--dsw-alias-border-l4,#ffffff26);border-radius:14px;text-align:center;font-size:12.5px;line-height:18px;color:var(--dsw-alias-label-secondary,#61666b)}",
      ".an-drawer-item{display:flex;align-items:center;gap:10px;padding:9px 6px 9px 10px;border-radius:12px;border:.5px solid transparent;transition:background .12s,border-color .12s,opacity .12s}",
      ".an-drawer-item:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff0d);border-color:var(--dsw-alias-border-l3,#ffffff1f)}",
      ".an-drawer-item-off{opacity:.55}",
      ".an-drawer-item-ic{flex:none;display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 12%,transparent);color:var(--dsw-alias-state-business-primary,#4d6bfe)}",
      ".an-drawer-item-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}",
      ".an-drawer-item-title{font-size:13px;font-weight:550;line-height:18px;color:var(--dsw-alias-label-primary,#ededf0);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".an-drawer-item-sub{font-size:11px;line-height:15px;color:var(--dsw-alias-label-secondary,#61666b);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".an-drawer-item-btn{flex:none;width:28px;height:28px;border:none;border-radius:8px;background:transparent;color:var(--dsw-alias-label-caption,#8a8f9d);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;font-family:inherit;font-size:12px;transition:background .12s,color .12s}",
      ".an-drawer-item-btn:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff0d);color:var(--dsw-alias-label-primary,#ededf0)}",
      ".an-drawer-item-btn-on{color:var(--dsw-alias-state-business-primary,#4d6bfe)}",
      ".an-drawer-item-btn-danger:hover{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#ef4444) 14%,transparent);color:var(--dsw-alias-state-error-primary,#ef4444)}",
      ".an-drawer-foot{padding:10px 18px 16px;border-top:.5px solid var(--dsw-alias-border-l3,#ffffff1f);font-size:11.5px;line-height:16px;color:var(--dsw-alias-label-secondary,#61666b)}",
      ".an-tabs{width:300px;max-width:100%}",
      ".an-fallback-tabs{display:inline-flex;gap:2px;padding:4px;border-radius:var(--dsw-radius-lg,12px);background:var(--dsw-alias-bg-module-platform,#26272b)}",
      ".an-fallback-tab{height:34px;padding:0 16px;border:none;border-radius:var(--dsw-radius-md,9px);background:transparent;color:var(--dsw-alias-label-secondary,#b9b8c2);font:inherit;font-size:13px;font-weight:500;cursor:pointer}",
      ".an-fallback-tab-active{background:var(--dsw-alias-bg-layer-3,#333);color:var(--dsw-alias-label-primary,#ededf0)}",
      // toolbar
      ".an-toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}",
      ".an-searchbox{flex:1 1 200px;min-width:160px;max-width:300px;box-sizing:border-box}",
      ".an-search{flex:1 1 200px;min-width:160px;max-width:300px;height:32px;padding:0 10px;border-radius:var(--dsw-radius-md,9px);border:.5px solid var(--dsw-alias-border-l4,#ffffff26);background:var(--dsw-alias-bg-layer-1,#1b1c20);color:var(--dsw-alias-label-primary,#ededf0);font:inherit;font-size:13px;box-sizing:border-box}",
      ".an-search:focus{outline:none;border-color:var(--dsw-alias-state-business-primary,#4d6bfe)}",
      ".an-select{-webkit-appearance:none;appearance:none;height:32px;padding:0 26px 0 10px;border-radius:var(--dsw-radius-md,9px);border:.5px solid var(--dsw-alias-border-l4,#ffffff26);background:var(--dsw-alias-bg-layer-1,#1b1c20) url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%239a98a3' stroke-width='2' stroke-linecap='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E\") no-repeat right 8px center;color:var(--dsw-alias-label-primary,#ededf0);font:inherit;font-size:13px;cursor:pointer;max-width:190px;box-sizing:border-box}",
      ".an-select:focus{outline:none;border-color:var(--dsw-alias-state-business-primary,#4d6bfe)}",
      ".an-seg{display:inline-flex;gap:2px;padding:4px;border-radius:var(--dsw-radius-md,9px);background:var(--dsw-alias-interactive-bg-hover,#ffffff0d)}",
      ".an-seg-btn{height:28px;padding:0 14px;border:none;border-radius:var(--dsw-radius-sm,7px);background:transparent;color:var(--dsw-alias-label-secondary,#b9b8c2);font:inherit;font-size:13px;font-weight:500;cursor:pointer}",
      ".an-seg-btn:hover{color:var(--dsw-alias-label-primary,#ededf0)}",
      ".an-seg-btn-active,.an-seg-btn-active:hover{background:var(--dsw-alias-bg-layer-1,#1b1c20);color:var(--dsw-alias-label-primary,#ededf0);box-shadow:var(--dsw-elevation-soft,0 1px 3px rgba(0,0,0,.2))}",
      ".an-btn{height:32px;padding:0 14px;border-radius:var(--dsw-radius-md,9px);border:.5px solid var(--dsw-alias-border-l4,#ffffff26);background:transparent;color:var(--dsw-alias-label-primary,#ededf0);font:inherit;font-size:13px;cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:6px}",
      ".an-btn:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff0d)}",
      ".an-btn-primary{border-color:transparent;background:var(--dsw-alias-button-primary-fill,#0f1115);color:var(--dsw-alias-label-primary-foreground,#fff)}",
      ".an-btn-primary:hover{background:var(--dsw-alias-button-primary-hover,#2a2d33)}",
      ".an-btn:disabled{opacity:.45;cursor:not-allowed}",
      ".an-icon-btn{flex:none;width:28px;height:28px;border-radius:var(--dsw-radius-sm,8px);border:none;background:transparent;color:var(--dsw-alias-label-secondary,#b9b8c2);cursor:pointer;display:inline-flex;align-items:center;justify-content:center}",
      ".an-icon-btn:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff0d);color:var(--dsw-alias-label-primary,#ededf0)}",
      ".an-flex{flex:1 1 auto}",
      ".an-muted{color:var(--dsw-alias-label-caption,#9a98a3)}",
      ".an-overdue{color:var(--dsw-alias-state-error-primary,#ef4444)!important}",
      ".an-danger-text{color:var(--dsw-alias-state-error-primary,#ef4444)!important}",
      ".an-empty{padding:32px 16px;border:.5px dashed var(--dsw-alias-border-l4,#ffffff26);border-radius:16px;text-align:center;color:var(--dsw-alias-label-secondary,#b9b8c2);font-size:13px;background:color-mix(in srgb,var(--dsw-alias-bg-module-platform,#26272b) 45%,transparent)}",
      ".an-error{font-size:12.5px;color:var(--dsw-alias-state-error-primary,#f38f9c)}",
      ".an-tag{display:inline-flex;align-items:center;border-radius:999px;padding:1px 8px;font-size:11px;line-height:17px;font-weight:500;white-space:nowrap;border:.5px solid var(--dsw-alias-border-l4,#ffffff26);color:var(--dsw-alias-label-tertiary,#9a98a3)}",
      // board
      ".an-board{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;align-items:start}",
      ".an-col{display:flex;flex-direction:column;gap:10px;padding:12px;border-radius:18px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:color-mix(in srgb,var(--dsw-alias-bg-module-platform,#26272b) 72%,var(--dsw-alias-bg-layer-1,#18191d));min-height:156px;transition:border-color .15s,background .15s}",
      ".an-col-over{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 60%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 6%,var(--dsw-alias-bg-layer-1,#18191d))}",
      ".an-col-head{display:flex;align-items:center;gap:8px;padding:2px 2px 2px 6px}",
      ".an-col-dot{flex:none;width:8px;height:8px;border-radius:50%}",
      ".an-dot-todo{background:var(--dsw-alias-label-tertiary,#8f93a0)}",
      ".an-dot-in_progress{background:var(--dsw-alias-state-business-primary,#4d6bfe)}",
      ".an-dot-review{background:var(--dsw-alias-state-warn-primary,#f59e0b)}",
      ".an-dot-done{background:var(--dsw-alias-state-success-primary,#22c55e)}",
      ".an-col-title{flex:1;font-size:13px;font-weight:600;letter-spacing:.01em}",
      ".an-col-count{min-width:22px;height:20px;padding:0 6px;border-radius:999px;font-size:11px;font-weight:500;display:inline-flex;align-items:center;justify-content:center;background:var(--dsw-alias-interactive-bg-hover,#ffffff0d);color:var(--dsw-alias-label-caption,#9a98a3)}",
      ".an-col-add{padding:0!important;width:28px;min-width:28px}",
      ".an-col-list{display:flex;flex-direction:column;gap:8px}",
      ".an-col-empty{padding:8px 4px;font-size:12px;color:var(--dsw-alias-label-dimmed,#6f7280)}",
      ".an-quick-add{width:100%;box-sizing:border-box;height:32px;padding:0 10px;border-radius:10px;border:.5px dashed var(--dsw-alias-border-l4,#ffffff26);background:transparent;color:var(--dsw-alias-label-primary,#ededf0);font:inherit;font-size:12.5px;transition:border-color .15s,background .15s}",
      ".an-quick-add::placeholder{color:var(--dsw-alias-label-dimmed,#6f7280)}",
      ".an-quick-add:focus{outline:none;border-style:solid;border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 70%,transparent);background:var(--dsw-alias-bg-layer-2,#1f2025)}",
      ".an-card{position:relative;display:flex;flex-direction:column;gap:7px;padding:11px 12px;border-radius:13px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:var(--dsw-alias-bg-layer-1,#1b1c20);box-shadow:var(--dsw-elevation-soft,0 1px 2px rgba(0,0,0,.08));cursor:pointer;transition:transform .14s,border-color .14s,box-shadow .14s}",
      ".an-card:hover{transform:translateY(-1px);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 45%,var(--dsw-alias-border-l3,#ffffff1f));box-shadow:0 6px 18px color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 14%,rgba(0,0,0,.10))}",
      ".an-card:active{cursor:grabbing}",
      ".an-card-top{display:flex;align-items:center;gap:6px;flex-wrap:wrap}",
      ".an-key{font-size:11.5px;font-weight:600;letter-spacing:.02em;color:var(--dsw-alias-label-caption,#9a98a3);font-variant-numeric:tabular-nums}",
      ".an-card-title{font-size:13.5px;line-height:19px;font-weight:500;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}",
      ".an-card-meta{display:flex;flex-wrap:wrap;align-items:center;gap:5px}",
      ".an-due{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;color:var(--dsw-alias-label-caption,#9a98a3);font-variant-numeric:tabular-nums}",
      ".an-avatar{flex:none;width:22px;height:22px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:600;color:#fff;background:linear-gradient(135deg,#4d6bfe,#7c5cfc);margin-left:auto}",
      // table
      ".an-table-wrap{overflow-x:auto;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);border-radius:14px;background:var(--dsw-alias-bg-layer-1,#18191d)}",
      ".an-table{width:100%;border-collapse:collapse;font-size:13px}",
      ".an-table th{text-align:left;font-size:11.5px;letter-spacing:.04em;text-transform:uppercase;color:var(--dsw-alias-label-caption,#9a98a3);padding:10px 14px;border-bottom:.5px solid var(--dsw-alias-border-l3,#ffffff1f);white-space:nowrap;font-weight:600}",
      ".an-table td{padding:10px 14px;border-bottom:.5px solid var(--dsw-alias-border-l3,#ffffff1f);vertical-align:middle}",
      ".an-table tbody tr:last-child td{border-bottom:none}",
      ".an-table tbody tr{cursor:pointer;transition:background .12s}",
      ".an-table tbody tr:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff0d)}",
      ".an-table-title{max-width:360px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}",
      ".an-chips{display:inline-flex;gap:4px;flex-wrap:wrap}",
      // modal
      ".an-overlay{position:fixed;inset:0;z-index:1000;display:flex;align-items:flex-start;justify-content:center;padding:40px 16px;background:var(--dsw-alias-bg-mask-1,rgba(0,0,0,.55));overflow-y:auto}",
      ".an-modal{width:min(760px,100%);max-height:calc(100vh - 56px)}",
      ".an-modal-fallback{width:min(760px,100%);margin:auto;display:flex;flex-direction:column;border-radius:var(--dsw-radius-panel,16px);background:var(--dsw-alias-bg-layer-2,#1f2025);box-shadow:var(--dsw-elevation-prominent,0 24px 60px rgba(0,0,0,.45));color:var(--dsw-alias-label-primary,#ededf0);overflow:hidden}",
      ".an-modal-head{display:flex;align-items:center;gap:10px;padding:18px 16px 10px 22px}",
      ".an-modal-title{flex:1;min-width:0;font-size:16px;font-weight:500}",
      ".an-modal-foot{display:flex;align-items:center;gap:8px;padding:14px 22px 18px}",
      ".an-modal-fallback .an-modal-scroll{padding:0 22px 4px}",
      ".an-modal-scroll{display:flex;flex-direction:column;gap:12px;max-height:min(62vh,calc(100vh - 280px));overflow-y:auto;padding:2px 4px 2px 0}",
      ".an-field{display:flex;flex-direction:column;gap:6px;min-width:0}",
      ".an-field-label{font-size:11.5px;font-weight:600;letter-spacing:.03em;text-transform:uppercase;color:var(--dsw-alias-label-caption,#9a98a3)}",
      ".an-field-row{display:flex;align-items:center;justify-content:space-between;gap:8px}",
      ".an-input,.an-textarea{width:100%;box-sizing:border-box;padding:8px 11px;border-radius:var(--dsw-radius-md,9px);border:.5px solid var(--dsw-alias-border-l4,#ffffff26);background:var(--dsw-alias-bg-layer-1,#17181c);color:var(--dsw-alias-label-primary,#ededf0);font:inherit;font-size:13.5px;transition:border-color .12s}",
      ".an-input{height:36px}",
      ".an-input:focus,.an-textarea:focus{outline:none;border-color:var(--dsw-alias-state-business-primary,#4d6bfe)}",
      ".an-input::placeholder,.an-textarea::placeholder{color:var(--dsw-alias-label-dimmed,#6f7280)}",
      ".an-title-input{font-size:16px;font-weight:600;height:42px}",
      ".an-row{display:flex;gap:10px;flex-wrap:wrap}",
      ".an-row>.an-field{flex:1 1 150px}",
      ".an-textarea{min-height:150px;resize:vertical;line-height:1.55;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px}",
      ".an-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}",
      ".an-activity{display:flex;flex-direction:column;gap:8px;max-height:200px;overflow-y:auto;padding-right:4px}",
      ".an-event{display:flex;gap:10px;font-size:12.5px;line-height:18px;color:var(--dsw-alias-label-caption,#9a98a3)}",
      ".an-event-time{flex:none;color:var(--dsw-alias-label-caption,#9a98a3);opacity:.85;font-size:11.5px;min-width:78px;font-variant-numeric:tabular-nums}",
      ".an-comment{padding:9px 11px;border-radius:10px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:var(--dsw-alias-bg-layer-1,#17181c);font-size:13px;line-height:19px;white-space:pre-wrap}",
      ".an-comment-meta{font-size:11.5px;color:var(--dsw-alias-label-caption,#9a98a3);margin-bottom:3px}",
      ".an-comment-bar{display:flex;gap:8px;align-items:center;margin-top:2px}",
      ".an-comment-bar .an-searchbox,.an-comment-bar .an-search{flex:1 1 auto;max-width:none}",
      // widgets
      ".an-widgets{display:grid;grid-template-columns:288px minmax(0,1fr);gap:16px;align-items:start}",
      ".an-side{display:flex;flex-direction:column;gap:12px;padding:12px;border-radius:18px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:var(--dsw-alias-bg-layer-1,#18191d);box-shadow:var(--dsw-elevation-soft,0 1px 2px rgba(0,0,0,.06))}",
      ".an-side-head{display:flex;gap:8px;align-items:center}",
      ".an-side-head .an-searchbox,.an-side-head .an-search{flex:1 1 auto;max-width:none;min-width:0}",
      ".an-side-list{display:flex;flex-direction:column;gap:4px;max-height:620px;overflow-y:auto;padding-right:2px}",
      ".an-widget-item{position:relative;display:flex;flex-direction:column;gap:4px;padding:10px 12px 10px 15px;border-radius:12px;border:.5px solid transparent;background:transparent;cursor:pointer;text-align:left;font:inherit;color:inherit;overflow:hidden;transition:background .12s,border-color .12s}",
      ".an-widget-item:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff0d)}",
      ".an-widget-item-active,.an-widget-item-active:hover{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 11%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 32%,transparent)}",
      ".an-widget-stripe{position:absolute;left:0;top:0;bottom:0;width:3px;border-radius:0 3px 3px 0;background:var(--dsw-alias-state-business-primary,#4d6bfe)}",
      ".an-widget-item-title{display:flex;align-items:center;gap:6px;font-size:13.5px;font-weight:550;line-height:18px;min-width:0}",
      ".an-widget-item-title>span:not([class]){overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}",
      ".an-widget-item-preview{font-size:12px;line-height:16px;color:var(--dsw-alias-label-caption,#9a98a3);overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}",
      ".an-widget-item-meta{font-size:11px;color:var(--dsw-alias-label-caption,#9a98a3);display:flex;gap:6px;align-items:center;flex-wrap:wrap}",
      ".an-pin{display:inline-flex;align-items:center;color:var(--dsw-alias-state-warn-primary,#f59e0b);flex:none}",
      ".an-editor{display:flex;flex-direction:column;gap:12px;padding:16px 18px;border-radius:18px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:var(--dsw-alias-bg-layer-1,#18191d);box-shadow:var(--dsw-elevation-soft,0 1px 2px rgba(0,0,0,.06));min-width:0}",
      ".an-editor-head{display:flex;flex-direction:column;gap:10px}",
      ".an-editor-title{width:100%;box-sizing:border-box;padding:2px 2px 12px;border:none;border-bottom:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:transparent;color:var(--dsw-alias-label-primary,#ededf0);font:inherit;font-size:21px;font-weight:650;letter-spacing:-.01em;line-height:28px}",
      ".an-editor-title:focus{outline:none;border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 60%,transparent)}",
      ".an-editor-title::placeholder{color:var(--dsw-alias-label-dimmed,#6f7280)}",
      ".an-editor-meta{display:flex;flex-wrap:wrap;align-items:center;gap:8px}",
      ".an-editor-actions{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-height:28px}",
      ".an-tags-input{flex:1 1 120px;min-width:90px;height:30px;padding:0 11px;border-radius:var(--dsw-radius-md,9px);border:.5px solid var(--dsw-alias-border-l4,#ffffff26);background:color-mix(in srgb,var(--dsw-alias-bg-module-platform,#26272b) 70%,transparent);color:var(--dsw-alias-label-primary,#ededf0);font:inherit;font-size:12.5px;box-sizing:border-box}",
      ".an-tags-input:focus{outline:none;border-color:var(--dsw-alias-state-business-primary,#4d6bfe)}",
      ".an-tags-input::placeholder{color:var(--dsw-alias-label-caption,#8a8f9d)}",
      ".an-color-dots{display:inline-flex;gap:6px;align-items:center}",
      ".an-color-dot{width:19px;height:19px;border-radius:50%;border:2px solid transparent;padding:0;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18);transition:transform .12s}",
      ".an-color-dot:hover{transform:scale(1.12)}",
      ".an-color-dot-active{border-color:var(--dsw-alias-label-primary,#ededf0)}",
      ".an-save-state{display:inline-flex;align-items:center;gap:6px;margin-left:auto;font-size:11.5px;line-height:16px;color:var(--dsw-alias-label-secondary,#b9b8c2);padding:4px 10px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover,#ffffff0d)}",
      ".an-save-state:empty{display:none}",
      ".an-save-state::before{content:\"\";width:6px;height:6px;border-radius:50%;background:currentColor;opacity:.7}",
      ".an-save-saving{color:var(--dsw-alias-state-warn-primary,#d97706)}",
      ".an-save-saved{color:var(--dsw-alias-state-success-primary,#22a35a)}",
      ".an-save-error{color:var(--dsw-alias-state-error-primary,#ef4444)}",
      ".an-format-bar{position:sticky;top:0;z-index:3;display:flex;flex-wrap:wrap;align-items:center;gap:1px;padding:4px 5px;border-radius:12px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:var(--dsw-alias-bg-module-platform,#26272b)}",
      ".an-fmt{min-width:30px!important;height:28px!important;padding:0 8px!important;border-radius:8px!important;color:var(--dsw-alias-label-secondary,#b9b8c2)!important;font-size:12.5px!important;font-weight:500!important;line-height:1!important}",
      ".an-fmt:hover{color:var(--dsw-alias-label-primary,#ededf0)!important;background:var(--dsw-alias-bg-layer-1,#18191d)!important;box-shadow:0 1px 2px rgba(0,0,0,.10)!important}",
      ".an-fmt-sep{width:1px;height:18px;margin:0 4px;background:var(--dsw-alias-border-l4,#ffffff26)}",
      ".an-live-field{display:flex;flex-direction:column;gap:8px;min-width:0;font-size:14px;line-height:1.65}",
      ".an-live-surface{min-height:400px;max-height:660px;overflow-y:auto;padding:8px 6px 18px;border-radius:14px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:linear-gradient(180deg,color-mix(in srgb,var(--dsw-alias-bg-module-platform,#26272b) 55%,var(--dsw-alias-bg-layer-1,#17181c)),var(--dsw-alias-bg-layer-1,#17181c) 140px);overflow-wrap:anywhere}",
      ".an-live-block{position:relative;padding:6px 14px;margin:2px 0;border-radius:10px;cursor:text;transition:background .12s,box-shadow .12s}",
      ".an-live-block:hover{background:color-mix(in srgb,var(--dsw-alias-bg-layer-1,#17181c) 70%,transparent);box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l3,#ffffff1f)}",
      ".an-live-block::after{content:\"✎\";position:absolute;right:9px;top:5px;font-size:12px;line-height:1;color:var(--dsw-alias-label-caption,#8a8f9d);opacity:0;transition:opacity .12s;pointer-events:none}",
      ".an-live-block:hover::after{opacity:.85}",
      ".an-live-field .an-live-editing::after{display:none}",
      ".an-live-hint{font-size:11.5px;line-height:16px;color:var(--dsw-alias-label-caption,#8a8f9d);padding:0 2px}",
      ".an-live-field .an-live-block>:first-child{margin-top:0}",
      ".an-live-field .an-live-block>:last-child{margin-bottom:0}",
      ".an-live-field .an-live-block p,.an-live-field .an-live-block h1,.an-live-field .an-live-block h2,.an-live-field .an-live-block h3,.an-live-field .an-live-block h4,.an-live-field .an-live-block ul,.an-live-field .an-live-block ol,.an-live-field .an-live-block blockquote,.an-live-field .an-live-block pre,.an-live-field .an-live-block table,.an-live-field .an-live-block .an-mermaid{margin:0}",
      ".an-live-field .an-live-editing{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 7%,var(--dsw-alias-bg-layer-1,#17181c));box-shadow:inset 2px 0 0 var(--dsw-alias-state-business-primary,#4d6bfe),0 0 0 .5px color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 40%,transparent)}",
      ".an-live-edit{display:block;width:100%;box-sizing:border-box;padding:3px 0;border:none;background:transparent;color:var(--dsw-alias-label-primary,#ededf0);font:inherit;font-size:13px;line-height:1.65;resize:none;overflow:hidden;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;caret-color:var(--dsw-alias-state-business-primary,#4d6bfe)}",
      ".an-live-edit:focus{outline:none}",
      ".an-live-edit::placeholder{color:var(--dsw-alias-label-caption,#8a8f9d)}",
      ".an-live-empty{margin:6px;padding:20px 14px;border:.5px dashed var(--dsw-alias-border-l4,#ffffff26);border-radius:12px;color:var(--dsw-alias-label-secondary,#b9b8c2);font-size:13.5px;cursor:text;text-align:center;transition:border-color .12s,background .12s}",
      ".an-live-empty:hover{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 55%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 5%,transparent)}",
      ".an-desk-mark{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:6px;color:var(--dsw-alias-state-business-primary,#4d6bfe);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 13%,transparent);flex:none;margin-left:2px}",
      ".an-desk-btn-on{color:var(--dsw-alias-state-business-primary,#4d6bfe)!important;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 12%,transparent)!important}",
      ".an-desk-btn-on:hover{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 18%,transparent)!important}",
      ".an-desk-error{margin:0;display:flex;align-items:center;gap:8px;padding:10px 14px;border-radius:12px;border:.5px solid color-mix(in srgb,var(--dsw-alias-state-error-primary,#ef4444) 40%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#ef4444) 10%,transparent);font-size:12.5px;color:var(--dsw-alias-state-error-primary,#ef4444)}",
      ".an-md{min-height:160px;padding:14px 16px;border-radius:12px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:var(--dsw-alias-bg-layer-1,#17181c);overflow-y:auto;overflow-wrap:anywhere}",
      ".an-md-modal{min-height:150px;max-height:300px}",
      ".an-md-empty{color:var(--dsw-alias-label-caption,#9a98a3);font-size:13px}",
      ".an-md-fallback{font-size:14px;line-height:1.65}",
      ".an-md-fallback h1,.an-md-fallback h2,.an-md-fallback h3,.an-md-fallback h4{margin:14px 0 8px;font-weight:650;line-height:1.3;color:var(--dsw-alias-label-primary,#f3f3f6)}",
      ".an-md-fallback h1:first-child,.an-md-fallback h2:first-child,.an-md-fallback h3:first-child,.an-md-fallback h4:first-child,.an-md-fallback p:first-child{margin-top:0}",
      ".an-md-fallback h1{font-size:22px;border-bottom:1px solid var(--dsw-alias-border-l3,#ffffff1f);padding-bottom:6px}",
      ".an-md-fallback h2{font-size:18px}",
      ".an-md-fallback h3{font-size:15.5px}",
      ".an-md-fallback h4{font-size:14px}",
      ".an-md-fallback p{margin:0 0 10px}",
      ".an-md-fallback ul,.an-md-fallback ol{margin:0 0 10px;padding-left:22px}",
      ".an-md-fallback li{margin:3px 0}",
      ".an-md-fallback li.an-task{list-style:none;margin-left:-20px;display:flex;gap:8px;align-items:flex-start}",
      ".an-md-fallback .an-check{flex:none;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;margin-top:3px;border-radius:4px;border:1.5px solid var(--dsw-alias-state-business-primary,#4d6bfe);font-size:11px;line-height:1;color:#fff;cursor:pointer}",
      ".an-md-fallback img.an-md-img{max-width:100%;border-radius:8px;display:block;margin:8px 0}",
      ".an-mermaid{display:flex;justify-content:center;margin:0 0 10px;padding:12px;border-radius:12px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:var(--dsw-alias-bg-module-platform,#26272b);overflow-x:auto}",
      ".an-mermaid svg{max-width:100%;height:auto}",
      ".an-mermaid-loading,.an-mermaid-error{display:block;background:transparent;border-style:dashed;text-align:left}",
      ".an-mermaid pre{margin:0;padding:0;border:none;background:transparent}",
      ".an-mermaid-msg{margin-top:6px;font-size:12px;color:var(--dsw-alias-state-danger-primary,#ef4444)}",
      // widget cards (widgetbox.js reads the --aw-* palette from this container)
      ".an-widget{--aw-panel:var(--dsw-alias-bg-layer-1,#1b1c21);--aw-ink:var(--dsw-alias-label-primary,#ededf0);--aw-ink2:var(--dsw-alias-label-secondary,#b9b8c2);--aw-muted:var(--dsw-alias-label-caption,#8a8f9d);--aw-line:var(--dsw-alias-border-l3,#ffffff1f);--aw-chip:var(--dsw-alias-interactive-bg-hover,#ffffff0d);--aw-chip2:color-mix(in srgb,var(--dsw-alias-label-primary,#fff) 14%,transparent);border-radius:16px}",
      ".an-widget-error{padding:11px 13px;border-radius:12px;border:.5px dashed color-mix(in srgb,var(--dsw-alias-state-error-primary,#ef4444) 45%,transparent);font-size:12px;color:var(--dsw-alias-state-error-primary,#ef4444)}",
      ".an-widget-msg{font-weight:600;margin-bottom:6px}",
      ".an-widget-error pre{margin:0;padding:8px 10px;border-radius:9px;background:color-mix(in srgb,#000 18%,transparent);color:var(--dsw-alias-label-secondary,#b9b8c2);overflow:auto;font-size:11.5px}",
      ".an-widget-error pre code{padding:0;background:transparent}",
      ".an-fmt-wrap{position:relative;display:inline-flex}",
      ".an-fmt-on{color:var(--dsw-alias-label-primary,#ededf0)!important;background:var(--dsw-alias-bg-layer-1,#18191d)!important}",
      ".an-wmenu{position:absolute;top:calc(100% + 6px);left:0;z-index:30;display:flex;flex-direction:column;gap:1px;min-width:236px;padding:5px;border-radius:12px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:var(--dsw-alias-bg-module-platform,#26272b);box-shadow:0 12px 32px rgba(0,0,0,.32);text-align:left}",
      ".an-wmenu-item{display:flex;flex-direction:column;gap:1px;padding:7px 9px;border:none;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary,#ededf0);font:inherit;font-size:12.5px;font-weight:550;line-height:16px;cursor:pointer;text-align:left}",
      ".an-wmenu-item:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff0d)}",
      ".an-wmenu-item small{font-size:11px;font-weight:400;line-height:15px;color:var(--dsw-alias-label-caption,#8a8f9d)}",
      ".an-wmenu-error{padding:8px 9px;font-size:12px;color:var(--dsw-alias-state-error-primary,#ef4444)}",
      ".an-md-fallback .an-check-done{background:var(--dsw-alias-state-business-primary,#4d6bfe)}",
      ".an-md-fallback li.an-task-done{color:var(--dsw-alias-label-caption,#9a98a3);text-decoration:line-through}",
      ".an-md-fallback blockquote{margin:0 0 10px;padding:6px 12px;border-left:3px solid var(--dsw-alias-state-business-primary,#4d6bfe);border-radius:0 8px 8px 0;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 9%,transparent);color:var(--dsw-alias-label-secondary,#c4c3cd)}",
      ".an-md-fallback blockquote p:last-child{margin-bottom:0}",
      ".an-md-fallback code{padding:1px 5px;border-radius:5px;background:color-mix(in srgb,#ffffff 8%,transparent);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.9em}",
      ".an-md-fallback pre{margin:0 0 10px;padding:11px 13px;border-radius:10px;background:color-mix(in srgb,#000 22%,transparent);border:1px solid var(--dsw-alias-border-l3,#ffffff1f);overflow-x:auto}",
      ".an-md-fallback pre code{padding:0;background:transparent;font-size:12.5px;line-height:1.55}",
      ".an-md-fallback hr{border:none;border-top:1px solid var(--dsw-alias-border-l3,#ffffff1f);margin:14px 0}",
      ".an-md-fallback a{color:var(--dsw-alias-link,#8fa8ff);text-decoration:underline;text-underline-offset:2px}",
      ".an-md-fallback strong{font-weight:700;color:var(--dsw-alias-label-primary,#f3f3f6)}",
      ".an-md-fallback table{width:100%;border-collapse:collapse;margin:0 0 10px;font-size:13px}",
      ".an-md-fallback th,.an-md-fallback td{padding:6px 10px;border:1px solid var(--dsw-alias-border-l3,#ffffff1f);text-align:left}",
      ".an-md-fallback th{background:color-mix(in srgb,#ffffff 5%,transparent);font-weight:600}",
      ".an-placeholder{padding:36px 16px;border:.5px dashed var(--dsw-alias-border-l4,#ffffff26);border-radius:16px;text-align:center;color:var(--dsw-alias-label-caption,#9a98a3);font-size:13px}",
      // task upgrades: selection, checklist progress, relations, menu, filters, bulk bar
      ".an-card-selected{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 55%,transparent);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 35%,transparent)}",
      ".an-card-drop-before{box-shadow:0 -2px 0 0 var(--dsw-alias-state-business-primary,#4d6bfe)}",
      ".an-card-drop-after{box-shadow:0 2px 0 0 var(--dsw-alias-state-business-primary,#4d6bfe)}",
      ".an-check{flex:none;width:14px;height:14px;margin:0;accent-color:var(--dsw-alias-state-business-primary,#4d6bfe);cursor:pointer}",
      ".an-checkline{display:flex;align-items:center;gap:6px}",
      ".an-checkbar{flex:1 1 auto;height:4px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover,#ffffff14);overflow:hidden}",
      ".an-checkbar-fill{display:block;height:100%;border-radius:999px;background:var(--dsw-alias-state-business-primary,#4d6bfe)}",
      ".an-checktext{flex:none;font-size:11px;color:var(--dsw-alias-label-caption,#9a98a3);font-variant-numeric:tabular-nums}",
      ".an-card-rel{display:flex;flex-wrap:wrap;gap:4px}",
      ".an-rel{display:inline-flex;align-items:center;gap:3px;padding:0 6px;border-radius:999px;font-size:10.5px;line-height:17px;border:.5px solid var(--dsw-alias-border-l4,#ffffff26);color:var(--dsw-alias-label-secondary,#b9b8c2);white-space:nowrap}",
      ".an-rel-parent{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 35%,transparent)}",
      ".an-rel-blocked{color:var(--dsw-alias-state-error-primary,#ef4444);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#ef4444) 35%,transparent)}",
      ".an-rel-blocks{color:var(--dsw-alias-state-warn-primary,#f59e0b)}",
      ".an-menu-wrap{position:relative;display:inline-flex}",
      ".an-menu-btn{width:24px;height:24px;font-size:15px;line-height:1}",
      ".an-menu{display:flex;flex-direction:column;gap:1px;min-width:210px;padding:5px;border-radius:12px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:var(--dsw-alias-bg-module-platform,#26272b);box-shadow:0 12px 32px rgba(0,0,0,.32)}",
      ".an-menu-floating{position:fixed;z-index:120}",
      ".an-menu-scrim{position:fixed;inset:0;z-index:110;background:transparent}",
      ".an-menu-item{display:flex;align-items:center;gap:6px;padding:7px 9px;border:none;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary,#ededf0);font:inherit;font-size:12.5px;font-weight:500;line-height:16px;cursor:pointer;text-align:left;white-space:nowrap}",
      ".an-menu-item:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff0d)}",
      ".an-menu-item-danger{color:var(--dsw-alias-state-error-primary,#ef4444)}",
      ".an-menu-sep{height:1px;margin:4px 6px;background:var(--dsw-alias-border-l3,#ffffff1f)}",
      ".an-toolbar-sub{gap:8px}",
      ".an-filter-chip{height:28px;padding:0 11px;border-radius:999px;border:.5px solid var(--dsw-alias-border-l4,#ffffff26);background:transparent;color:var(--dsw-alias-label-secondary,#b9b8c2);font:inherit;font-size:12.5px;cursor:pointer;transition:border-color .12s,background .12s,color .12s;white-space:nowrap}",
      ".an-filter-chip:hover{color:var(--dsw-alias-label-primary,#ededf0)}",
      ".an-filter-chip-active,.an-filter-chip-active:hover{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 55%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 13%,transparent);color:var(--dsw-alias-label-primary,#ededf0)}",
      ".an-stats{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap}",
      ".an-stat{display:inline-flex;align-items:center;height:24px;padding:0 9px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover,#ffffff0d);font-size:11.5px;color:var(--dsw-alias-label-secondary,#b9b8c2);font-variant-numeric:tabular-nums;white-space:nowrap}",
      ".an-stat-info{color:var(--dsw-alias-state-business-primary,#4d6bfe)}",
      ".an-stat-danger{color:var(--dsw-alias-state-error-primary,#ef4444);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#ef4444) 12%,transparent)}",
      ".an-archive-btn{height:28px;padding:0 11px;border-radius:999px;border:.5px solid var(--dsw-alias-border-l4,#ffffff26);background:transparent;color:var(--dsw-alias-label-secondary,#b9b8c2);font:inherit;font-size:12.5px;cursor:pointer;white-space:nowrap}",
      ".an-archive-btn:hover{color:var(--dsw-alias-label-primary,#ededf0)}",
      ".an-archive-btn-active,.an-archive-btn-active:hover{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 55%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 13%,transparent);color:var(--dsw-alias-label-primary,#ededf0)}",
      ".an-bulk{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 12px;border-radius:14px;border:.5px solid color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 35%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 7%,var(--dsw-alias-bg-layer-1,#18191d))}",
      ".an-bulk-count{font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-primary,#ededf0);white-space:nowrap}",
      ".an-bulk .an-searchbox,.an-bulk .an-search{flex:0 1 220px;min-width:130px;max-width:220px}",
      ".an-bulk .an-select{max-width:170px}",
      ".an-notice{display:flex;align-items:center;gap:8px;padding:9px 12px;border-radius:12px;border:.5px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 11%,transparent);font-size:12.5px;line-height:18px;color:var(--dsw-alias-state-warn-primary,#f59e0b)}",
      ".an-notice-close{margin-left:auto;border:none;background:transparent;color:inherit;cursor:pointer;font:inherit;font-size:12px;padding:0 4px}",
      ".an-table-title-cell{max-width:320px}",
      ".an-table-title-cell .an-table-title{max-width:320px}",
      ".an-checkline-sm{max-width:150px;margin-top:3px}",
      ".an-inline-select{height:26px;padding:0 22px 0 8px;border-radius:8px;border:.5px solid var(--dsw-alias-border-l4,#ffffff26);background:var(--dsw-alias-bg-layer-1,#17181c);color:var(--dsw-alias-label-primary,#ededf0);font:inherit;font-size:12px;cursor:pointer;max-width:150px;box-sizing:border-box}",
      ".an-th-sort{padding:0!important}",
      ".an-sort-btn{display:inline-flex;align-items:center;gap:3px;padding:10px 14px;border:none;background:transparent;color:inherit;font:inherit;font-size:11.5px;letter-spacing:.04em;text-transform:uppercase;font-weight:600;cursor:pointer;white-space:nowrap}",
      ".an-sort-btn:hover{color:var(--dsw-alias-label-primary,#ededf0)}",
      ".an-row-selected td{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 8%,transparent)}",
      ".an-td-check{width:34px}",
      ".an-td-actions{width:40px;text-align:right}",
      ".an-checklist{display:flex;flex-direction:column;gap:6px}",
      ".an-checklist-row{display:flex;align-items:center;gap:8px}",
      ".an-checklist-text{flex:1 1 auto;height:32px}",
      ".an-checklist-done{text-decoration:line-through;color:var(--dsw-alias-label-caption,#9a98a3)}",
      ".an-rel-chip{display:inline-flex;align-items:center;gap:4px;padding:1px 4px 1px 8px;border-radius:999px;border:.5px solid var(--dsw-alias-border-l4,#ffffff26);font-size:11.5px;color:var(--dsw-alias-label-secondary,#b9b8c2)}",
      ".an-rel-chip-x{border:none;background:transparent;color:inherit;cursor:pointer;font:inherit;font-size:10px;line-height:1;padding:2px 4px;border-radius:999px}",
      ".an-rel-chip-x:hover{color:var(--dsw-alias-state-error-primary,#ef4444)}",
      ".an-rel-blocks-line{font-size:12px;color:var(--dsw-alias-label-caption,#9a98a3)}",
      ".an-block-warn{padding:8px 10px;border-radius:10px;border:.5px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 10%,transparent);font-size:12px;line-height:17px;color:var(--dsw-alias-state-warn-primary,#f59e0b)}",
      "@media (max-width:1020px){.an-board{display:flex;overflow-x:auto;padding:2px 2px 10px;margin:0 -2px}.an-col{flex:0 0 244px}}",
      "@media (max-width:900px){.an-widgets{grid-template-columns:minmax(0,1fr)}.an-side-list{max-height:240px}}"
    ].join("");

    // ------------------------------------------------------------------ helpers
    function post(url, body) {
      return fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body || {})
      }).then(function (r) { return r.json(); }).then(function (d) {
        if (!d || d.ok === false) throw new Error((d && d.error) || "Ошибка запроса");
        return d;
      });
    }

    function pad2(n) { return n < 10 ? "0" + n : String(n); }

    function todayStr() {
      var d = new Date();
      return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
    }

    function fmtDate(iso) {
      if (!iso) return "";
      var d = new Date(iso);
      if (isNaN(d.getTime())) return String(iso);
      return pad2(d.getDate()) + "." + pad2(d.getMonth() + 1) + "." + d.getFullYear();
    }

    function fmtDateTime(iso) {
      if (!iso) return "";
      var d = new Date(iso);
      if (isNaN(d.getTime())) return String(iso);
      return pad2(d.getDate()) + "." + pad2(d.getMonth() + 1) + "." + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
    }

    function fmtShortDate(iso) {
      if (!iso) return "";
      var d = new Date(iso);
      if (isNaN(d.getTime())) return String(iso);
      return pad2(d.getDate()) + " " + ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"][d.getMonth()];
    }

    function initials(name) {
      var parts = String(name || "").trim().split(/\s+/).filter(Boolean);
      if (!parts.length) return "";
      return (parts[0].charAt(0) + (parts[1] ? parts[1].charAt(0) : "")).toUpperCase();
    }

    function formatFieldValue(field, value, tasks) {
      if (field === "status") return STATUS_LABELS[value] || value;
      if (field === "type") return TYPE_LABELS[value] || value;
      if (field === "priority") return PRIORITY_LABELS[value] || value;
      if (field === "labels") return (value || []).join(", ") || "—";
      if (field === "description") return "изменено";
      if (field === "due") return value || "—";
      if (field === "archived") return value ? "да" : "нет";
      if (field === "checklist") return value || "—";
      if (field === "parent") return value ? (taskKeyOf(tasks, value) || "—") : "—";
      if (field === "dependsOn") return (value || []).length ? taskRefsText(tasks, value) : "—";
      return value || "—";
    }

    function sortWidgets(widgets) {
      return widgets.slice().sort(function (a, b) {
        if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
        return String(b.updated || "").localeCompare(String(a.updated || ""));
      });
    }

    function colorOf(widget) {
      return WIDGET_COLOR_VALUES[widget.color] || "#8b7cf6";
    }

    function hasWidgetBlock(body) {
      return /^```\s*widget\b/im.test(String(body || ""));
    }

    function pluralWidgets(count) {
      var n = Math.abs(count) % 100;
      var last = n % 10;
      if (n > 10 && n < 20) return count + " виджетов";
      if (last === 1) return count + " виджет";
      if (last >= 2 && last <= 4) return count + " виджета";
      return count + " виджетов";
    }

    /** One-line preview for the widgets list: code blocks are dropped, ```widget blocks are counted. */
    function widgetPreview(body) {
      var source = String(body || "");
      var blocks = source.match(/^```\s*widget\b[^\n]*$/gim);
      var text = source
        .replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm, " ")
        .replace(/[#>*`_~|\-]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (blocks && blocks.length) {
        var label = pluralWidgets(blocks.length);
        return text ? label + " · " + text : label;
      }
      return text;
    }

    // ------------------------------------------------------------------ markdown
    function renderInline(text) {
      var out = [];
      var source = String(text || "");
      var re = /`([^`\n]+)`|!\[([^\]\n]*)\]\((https?:\/\/[^)\s]+)\)|\*\*([^*\n]+)\*\*|__([^_\n]+)__|~~([^~\n]+)~~|\*([^*\n]+)\*|_([^_\n]+)_|\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g;
      var last = 0;
      var m;
      var n = 0;
      while ((m = re.exec(source)) !== null) {
        if (m.index > last) out.push(source.slice(last, m.index));
        n += 1;
        if (m[1] !== undefined) out.push(h("code", { key: "i" + n }, m[1]));
        else if (m[2] !== undefined) out.push(h("img", { key: "i" + n, className: "an-md-img", src: m[3], alt: m[2], loading: "lazy" }));
        else if (m[4] !== undefined) out.push(h("strong", { key: "i" + n }, renderInline(m[4])));
        else if (m[5] !== undefined) out.push(h("strong", { key: "i" + n }, renderInline(m[5])));
        else if (m[6] !== undefined) out.push(h("del", { key: "i" + n }, renderInline(m[6])));
        else if (m[7] !== undefined) out.push(h("em", { key: "i" + n }, renderInline(m[7])));
        else if (m[8] !== undefined) out.push(h("em", { key: "i" + n }, renderInline(m[8])));
        else if (m[9] !== undefined) out.push(h("a", { key: "i" + n, href: m[10], target: "_blank", rel: "noreferrer noopener" }, m[9]));
        last = re.lastIndex;
      }
      if (last < source.length) out.push(source.slice(last));
      return out.length ? out : [""];
    }

    function splitTableRow(line) {
      var trimmed = String(line).trim();
      if (trimmed.charAt(0) === "|") trimmed = trimmed.slice(1);
      if (trimmed.charAt(trimmed.length - 1) === "|") trimmed = trimmed.slice(0, -1);
      return trimmed.split("|").map(function (cell) { return cell.trim(); });
    }

    function renderMarkdown(source, opts) {
      var text = String(source || "").replace(/\r\n/g, "\n");
      var lines = text.split("\n");
      var blocks = [];
      var i = 0;
      var k = 0;
      var widgetOrdinal = 0;
      var tableSeparator = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

      while (i < lines.length) {
        var line = lines[i];
        var trimmed = line.trim();

        if (!trimmed) { i += 1; continue; }

        // fenced code (```mermaid becomes a diagram)
        if (/^```/.test(trimmed)) {
          var fenceInfo = (trimmed.match(/^```\s*([\w+#.-]*)/) || [])[1] || "";
          var codeLines = [];
          i += 1;
          while (i < lines.length && !/^```/.test(lines[i].trim())) { codeLines.push(lines[i]); i += 1; }
          i += 1;
          k += 1;
          if (fenceInfo.toLowerCase() === "mermaid") {
            blocks.push(h(MermaidDiagram, { key: "b" + k, source: codeLines.join("\n") }));
          } else if (fenceInfo.toLowerCase() === "widget") {
            var wIndex = widgetOrdinal;
            widgetOrdinal += 1;
            blocks.push(h(WidgetCard, {
              key: "b" + k,
              source: "```widget\n" + codeLines.join("\n") + "\n```",
              accent: opts && opts.accent ? opts.accent : undefined,
              interactive: !!(opts && opts.onWidgetAction),
              onAction: opts && opts.onWidgetAction
                ? function (action) { opts.onWidgetAction(wIndex, action); }
                : null
            }));
          } else {
            blocks.push(h("pre", { key: "b" + k, "data-lang": fenceInfo || undefined }, h("code", null, codeLines.join("\n"))));
          }
          continue;
        }

        // horizontal rule
        if (/^([-*_])\s*(\1\s*){2,}$/.test(trimmed)) {
          k += 1;
          blocks.push(h("hr", { key: "b" + k }));
          i += 1;
          continue;
        }

        // heading
        var hm = trimmed.match(/^(#{1,4})\s+(.*)$/);
        if (hm) {
          k += 1;
          blocks.push(h("h" + hm[1].length, { key: "b" + k }, renderInline(hm[2])));
          i += 1;
          continue;
        }

        // table: current line and a separator line after it
        if (trimmed.indexOf("|") >= 0 && i + 1 < lines.length && tableSeparator.test(lines[i + 1])) {
          var head = splitTableRow(lines[i]);
          i += 2;
          var rows = [];
          while (i < lines.length && lines[i].trim() && lines[i].indexOf("|") >= 0) {
            rows.push(splitTableRow(lines[i]));
            i += 1;
          }
          k += 1;
          blocks.push(h("table", { key: "b" + k },
            h("thead", null, h("tr", null, head.map(function (cell, index) { return h("th", { key: index }, renderInline(cell)); }))),
            h("tbody", null, rows.map(function (row, ri) {
              return h("tr", { key: ri }, head.map(function (_cell, ci) { return h("td", { key: ci }, renderInline(row[ci] || "")); }));
            }))
          ));
          continue;
        }

        // blockquote
        if (/^>\s?/.test(trimmed)) {
          var quoteLines = [];
          while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
            quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
            i += 1;
          }
          k += 1;
          blocks.push(h("blockquote", { key: "b" + k }, renderMarkdown(quoteLines.join("\n"), opts)));
          continue;
        }

        // task list or bullet list
        if (/^[-*+]\s+/.test(trimmed)) {
          var items = [];
          while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
            items.push(lines[i].trim().replace(/^[-*+]\s+/, ""));
            i += 1;
          }
          k += 1;
          var taskOrdinal = -1;
          blocks.push(h("ul", { key: "b" + k }, items.map(function (item, index) {
            var tm = item.match(/^\[([ xX])\]\s+(.*)$/);
            if (tm) {
              taskOrdinal += 1;
              var done = tm[1].toLowerCase() === "x";
              return h("li", { key: index, "data-task": String(taskOrdinal), className: "an-task" + (done ? " an-task-done" : "") },
                h("span", { className: "an-check" + (done ? " an-check-done" : "") }, done ? "✓" : ""),
                h("span", null, renderInline(tm[2])));
            }
            return h("li", { key: index }, renderInline(item));
          })));
          continue;
        }

        // ordered list
        if (/^\d+[.)]\s+/.test(trimmed)) {
          var ordered = [];
          while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
            ordered.push(lines[i].trim().replace(/^\d+[.)]\s+/, ""));
            i += 1;
          }
          k += 1;
          blocks.push(h("ol", { key: "b" + k }, ordered.map(function (item, index) { return h("li", { key: index }, renderInline(item)); })));
          continue;
        }

        // paragraph: collect until blank or the start of another block
        var para = [];
        while (i < lines.length) {
          var cur = lines[i];
          var curTrim = cur.trim();
          if (!curTrim) break;
          if (/^```/.test(curTrim)) break;
          if (/^#{1,4}\s+/.test(curTrim)) break;
          if (/^>\s?/.test(curTrim)) break;
          if (/^[-*+]\s+/.test(curTrim)) break;
          if (/^\d+[.)]\s+/.test(curTrim)) break;
          if (/^([-*_])\s*(\1\s*){2,}$/.test(curTrim)) break;
          if (curTrim.indexOf("|") >= 0 && i + 1 < lines.length && tableSeparator.test(lines[i + 1])) break;
          para.push(curTrim);
          i += 1;
        }
        if (para.length) {
          k += 1;
          blocks.push(h("p", { key: "b" + k }, renderInline(para.join(" "))));
        } else {
          i += 1;
        }
      }
      return blocks;
    }

    // ------------------------------------------------------------------ tasks
    function TypeTag(props) {
      var type = props.type || "task";
      var tone = type === "bug" ? "danger" : type === "story" ? "success" : "info";
      return h(Tag, { tone: tone }, (TYPE_ICONS[type] || TYPE_ICONS.task) + " " + (TYPE_LABELS[type] || type));
    }

    function PriorityTag(props) {
      var priority = props.priority || "medium";
      var tone = priority === "highest" || priority === "high" ? "danger" : priority === "medium" ? "warning" : "quiet";
      return h(Tag, { tone: tone }, (PRIORITY_SIGNS[priority] || "=") + " " + (PRIORITY_LABELS[priority] || priority));
    }

    function StatusTag(props) {
      var status = props.status || "todo";
      var tone = status === "done" ? "success" : status === "review" ? "warning" : status === "in_progress" ? "info" : "neutral";
      return h(Tag, { tone: tone }, STATUS_LABELS[status] || status);
    }

    var PRIORITY_RANK = { highest: 5, high: 4, medium: 3, low: 2, lowest: 1 };
    var STATUS_RANK = { todo: 0, in_progress: 1, review: 2, done: 3 };
    var TYPE_RANK = { bug: 0, story: 1, task: 2 };

    function stopEvent(e) { if (e && e.stopPropagation) e.stopPropagation(); }

    function addDaysStr(dateStr, days) {
      var parts = String(dateStr).split("-");
      var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      d.setDate(d.getDate() + days);
      return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
    }

    function taskChecklist(task) {
      return task && Array.isArray(task.checklist) ? task.checklist : [];
    }

    function checklistCounts(task) {
      var list = taskChecklist(task);
      var done = 0;
      list.forEach(function (item) { if (item && item.done) done += 1; });
      return { done: done, total: list.length, list: list };
    }

    function taskKeyOf(tasks, id) {
      if (!id) return "";
      var list = tasks || [];
      for (var i = 0; i < list.length; i += 1) {
        if (list[i].id === id) return list[i].key || list[i].id;
      }
      return String(id).slice(0, 8);
    }

    function taskRefsText(tasks, ids) {
      return (ids || []).map(function (id) { return taskKeyOf(tasks, id); }).join(", ");
    }

    function taskRelationInfo(task, tasks) {
      var list = tasks || [];
      var byId = {};
      list.forEach(function (t) { byId[t.id] = t; });
      var parent = task && task.parent && byId[task.parent] ? (byId[task.parent].key || byId[task.parent].id) : "";
      var deps = (task && task.dependsOn || []).map(function (id) {
        var t = byId[id];
        return { id: id, key: t ? (t.key || t.id) : String(id).slice(0, 8), done: !!t && t.status === "done" };
      });
      var blocks = [];
      if (task) {
        list.forEach(function (t) {
          if (t.id !== task.id && (t.dependsOn || []).indexOf(task.id) >= 0) blocks.push(t.key || t.id);
        });
      }
      return { parent: parent, deps: deps, blocks: blocks, blocked: deps.some(function (d) { return !d.done; }) };
    }

    function draftBlockers(draft, tasks) {
      var byId = {};
      (tasks || []).forEach(function (t) { byId[t.id] = t; });
      return (draft.dependsOn || []).map(function (id) { return byId[id]; })
        .filter(function (t) { return t && t.status !== "done"; })
        .map(function (t) { return t.key || t.id; });
    }

    function manualColumnCompare(a, b) {
      var byOrder = (a.order || 0) - (b.order || 0);
      return byOrder !== 0 ? byOrder : String(a.created || "").localeCompare(String(b.created || ""));
    }

    function sortColumnTasks(list, mode) {
      var copy = list.slice();
      if (mode === "priority") {
        copy.sort(function (a, b) {
          var diff = (PRIORITY_RANK[b.priority] || 3) - (PRIORITY_RANK[a.priority] || 3);
          return diff !== 0 ? diff : manualColumnCompare(a, b);
        });
      } else if (mode === "due") {
        copy.sort(function (a, b) {
          if (a.due && b.due && a.due !== b.due) return a.due < b.due ? -1 : 1;
          if (a.due && !b.due) return -1;
          if (!a.due && b.due) return 1;
          return manualColumnCompare(a, b);
        });
      } else {
        copy.sort(manualColumnCompare);
      }
      return copy;
    }

    function listSortValue(task, key) {
      if (key === "key") {
        var m = String(task.key || "").match(/(\d+)/);
        return m ? Number(m[1]) : 0;
      }
      if (key === "type") return TYPE_RANK[task.type] === undefined ? 9 : TYPE_RANK[task.type];
      if (key === "title") return String(task.title || "").toLowerCase();
      if (key === "status") return STATUS_RANK[task.status] === undefined ? 9 : STATUS_RANK[task.status];
      if (key === "priority") return PRIORITY_RANK[task.priority] || 0;
      if (key === "due") return task.due || "9999-12-31";
      if (key === "assignee") return String(task.assignee || "").toLowerCase();
      if (key === "labels") return (task.labels || []).join(", ").toLowerCase();
      if (key === "updated") return String(task.updated || "");
      if (key === "created") return String(task.created || "");
      return task.order || 0;
    }

    function sortListTasks(list, sort) {
      var key = (sort && sort.key) || "order";
      var dir = sort && sort.dir === "desc" ? -1 : 1;
      return list.slice().sort(function (a, b) {
        var va = listSortValue(a, key);
        var vb = listSortValue(b, key);
        var diff = 0;
        if (typeof va === "number" && typeof vb === "number") diff = va - vb;
        else diff = String(va).localeCompare(String(vb), "ru");
        if (diff !== 0) return diff * dir;
        return manualColumnCompare(a, b);
      });
    }

    function ChecklistLine(props) {
      var check = checklistCounts(props.task);
      if (!check.total) return null;
      var pct = Math.round((check.done / check.total) * 100);
      return h("div", { className: "an-checkline" + (props.small ? " an-checkline-sm" : ""), title: "Чек-лист: " + check.done + " из " + check.total },
        h("span", { className: "an-checkbar" }, h("span", { className: "an-checkbar-fill", style: { width: pct + "%" } })),
        h("span", { className: "an-checktext" }, check.done + "/" + check.total)
      );
    }

    function RelationTags(props) {
      var rel = taskRelationInfo(props.task, props.tasks || []);
      if (!rel.parent && !rel.deps.length && !rel.blocks.length) return null;
      return h("div", { className: "an-card-rel" },
        rel.parent ? h("span", { className: "an-rel an-rel-parent", title: "Родительская задача" }, "↳ " + rel.parent) : null,
        rel.deps.map(function (dep) {
          return h("span", { key: "d" + dep.id, className: "an-rel" + (dep.done ? "" : " an-rel-blocked"), title: dep.done ? "Зависимость готова" : "Ждёт зависимость" }, (dep.done ? "✓ " : "⛔ ") + dep.key);
        }),
        rel.blocks.length ? h("span", { className: "an-rel an-rel-blocks", title: "Блокирует задачи" }, "⧗ " + rel.blocks.join(", ")) : null
      );
    }

    function TaskMenu(props) {
      var task = props.task;
      function item(label, action, value, danger) {
        return h("button", {
          key: action + (value || ""),
          type: "button",
          className: "an-menu-item" + (danger ? " an-menu-item-danger" : ""),
          onClick: function (e) { e.stopPropagation(); props.onAction(action, value); }
        }, label);
      }
      var out = STATUSES.filter(function (status) { return status !== task.status; }).map(function (status) {
        return item("→ " + STATUS_LABELS[status], "status", status);
      });
      out.push(h("div", { key: "sep", className: "an-menu-sep" }));
      out.push(item(props.onDesktop ? "Убрать с рабочего стола" : "На рабочий стол", "desktop"));
      out.push(item("Дублировать", "duplicate"));
      out.push(item(task.archived ? "Вернуть из архива" : "В архив", "archive"));
      out.push(item(props.confirmDelete ? "Точно удалить?" : "Удалить", "delete", undefined, true));
      return h("div", { className: "an-menu", onClick: function (e) { e.stopPropagation(); } }, out);
    }

    function TaskCard(props) {
      var task = props.task;
      var overdue = task.due && task.status !== "done" && task.due < todayStr();
      var selected = !!props.selected;
      var dropState = useState("");
      var dropPos = dropState[0];
      var setDropPos = dropState[1];

      return h("div", {
        className: "an-card" + (selected ? " an-card-selected" : "") + (dropPos ? " an-card-drop-" + dropPos : ""),
        draggable: true,
        onClick: function () { props.onOpen(task); },
        onDragStart: function (e) {
          try { e.dataTransfer.setData("text/plain", task.id); e.dataTransfer.effectAllowed = "move"; } catch (err) {}
        },
        onDragOver: function (e) {
          e.preventDefault();
          stopEvent(e);
          var pos = "before";
          try {
            if (e.currentTarget && e.currentTarget.getBoundingClientRect) {
              var rect = e.currentTarget.getBoundingClientRect();
              pos = e.clientY > rect.top + rect.height / 2 ? "after" : "before";
            }
          } catch (err) {}
          if (dropPos !== pos) setDropPos(pos);
        },
        onDragLeave: function (e) {
          if (!e.currentTarget || !e.currentTarget.contains || !e.currentTarget.contains(e.relatedTarget)) setDropPos("");
        },
        onDragEnd: function () { setDropPos(""); },
        onDrop: function (e) {
          e.preventDefault();
          stopEvent(e);
          var pos = dropPos || "before";
          setDropPos("");
          var id = "";
          try { id = e.dataTransfer.getData("text/plain"); } catch (err) {}
          if (id && props.onDropCard) props.onDropCard(id, task.id, pos, task.status);
        }
      },
        h("div", { className: "an-card-top" },
          h("input", {
            type: "checkbox",
            className: "an-check",
            checked: selected,
            title: "Выбрать задачу",
            "aria-label": "Выбрать задачу",
            onClick: stopEvent,
            onChange: function (e) { if (props.onToggleSelect) props.onToggleSelect(task.id, e.target.checked); }
          }),
          h(TypeTag, { type: task.type }),
          h("span", { className: "an-key" }, task.key),
          props.onDesktop ? h("span", { className: "an-desk-mark", title: "На рабочем столе" }, h(DeskIcon, { size: 12 })) : null,
          h("span", { className: "an-flex" }),
          h(PriorityTag, { priority: task.priority }),
          h("button", {
            type: "button",
            className: "an-icon-btn an-menu-btn",
            title: "Действия с задачей",
            "aria-label": "Действия с задачей",
            onClick: function (e) { e.stopPropagation(); if (props.onMenuOpen) props.onMenuOpen(task.id, e.currentTarget); }
          }, "⋯")
        ),
        h("div", { className: "an-card-title" }, task.title),
        h(ChecklistLine, { task: task }),
        h(RelationTags, { task: task, tasks: props.tasks }),
        (task.labels && task.labels.length) || task.due || task.assignee
          ? h("div", { className: "an-card-meta" },
            (task.labels || []).slice(0, 3).map(function (label, index) {
              return h(Tag, { key: "l" + index, tone: "neutral" }, label);
            }),
            task.due ? h("span", { className: "an-due" + (overdue ? " an-overdue" : "") }, h(Ic, { name: "IconClockOutlineRegular", size: 12 }), task.due) : null,
            task.assignee ? h("span", { className: "an-avatar", title: task.assignee }, initials(task.assignee)) : null
          )
          : null
      );
    }

    function BoardColumn(props) {
      var quickState = useState("");
      var quick = quickState[0];
      var setQuick = quickState[1];
      var overState = useState(false);
      var over = overState[0];
      var setOver = overState[1];
      var status = props.status;

      return h("div", {
        className: "an-col" + (over ? " an-col-over" : ""),
        onDragOver: function (e) { e.preventDefault(); if (!over) setOver(true); },
        onDragLeave: function (e) { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); },
        onDrop: function (e) {
          e.preventDefault();
          setOver(false);
          var id = "";
          try { id = e.dataTransfer.getData("text/plain"); } catch (err) {}
          if (id && props.onMove) props.onMove(id, status);
        }
      },
        h("div", { className: "an-col-head" },
          h("span", { className: "an-col-dot an-dot-" + status }),
          h("span", { className: "an-col-title" }, STATUS_LABELS[status]),
          h("span", { className: "an-col-count" }, String(props.tasks.length)),
          h(Tip, { label: "Новая задача в этой колонке" },
            h(Btn, {
              variant: "ghost",
              size: "sm",
              className: "an-col-add",
              "aria-label": "Новая задача в этой колонке",
              icon: h(Ic, { name: "IconPlusOutlineRegular", size: 14 }),
              onClick: function () { props.onOpenCreate(status); }
            })
          )
        ),
        props.tasks.length
          ? h("div", { className: "an-col-list" },
              props.tasks.map(function (task) {
                return h(TaskCard, {
                  key: task.id,
                  task: task,
                  tasks: props.allTasks,
                  onOpen: props.onOpen,
                  desktop: props.desktopIds && props.desktopIds.indexOf(task.id) >= 0,
                  onDesktop: props.desktopIds && props.desktopIds.indexOf(task.id) >= 0,
                  selected: props.selectedIds && props.selectedIds.indexOf(task.id) >= 0,
                  onToggleSelect: props.onToggleSelect,
                  onDropCard: props.onDropCard,
                  onMenuOpen: props.onMenuOpen
                });
              })
            )
          : h("div", { className: "an-col-empty" }, "Пусто"),
        h("input", {
          className: "an-quick-add",
          placeholder: "Быстро добавить…",
          value: quick,
          onChange: function (e) { setQuick(e.target.value); },
          onKeyDown: function (e) {
            if (e.key === "Enter" && quick.trim()) {
              var title = quick.trim();
              setQuick("");
              props.onQuickAdd(title, status);
            }
          }
        })
      );
    }

    function TaskTable(props) {
      var today = todayStr();
      var selectedIds = props.selectedIds || [];
      var columns = [
        { key: "", label: "" },
        { key: "key", label: "Ключ" },
        { key: "type", label: "Тип" },
        { key: "title", label: "Название" },
        { key: "status", label: "Статус" },
        { key: "priority", label: "Приоритет" },
        { key: "due", label: "Срок" },
        { key: "assignee", label: "Исполнитель" },
        { key: "labels", label: "Метки" },
        { key: "relations", label: "Связи" },
        { key: "updated", label: "Обновлено" },
        { key: "actions", label: "" }
      ];
      var sort = props.sort || { key: "order", dir: "asc" };

      return h("div", { className: "an-table-wrap" },
        h("table", { className: "an-table" },
          h("thead", null, h("tr", null, columns.map(function (col) {
            if (col.key === "") {
              return h("th", { key: "check", className: "an-td-check" },
                h("input", {
                  type: "checkbox",
                  className: "an-check",
                  checked: !!props.allSelected,
                  title: "Выбрать все",
                  "aria-label": "Выбрать все",
                  onChange: function (e) { if (props.onToggleAll) props.onToggleAll(e.target.checked); }
                })
              );
            }
            if (!col.key || col.key === "relations" || col.key === "actions") {
              return h("th", { key: col.key || col.label, className: col.key === "actions" ? "an-td-actions" : undefined }, col.label);
            }
            var arrow = sort.key === col.key ? (sort.dir === "desc" ? " ▼" : " ▲") : "";
            return h("th", { key: col.key, className: "an-th-sort" },
              h("button", {
                type: "button",
                className: "an-sort-btn",
                title: "Сортировать по этому столбцу",
                onClick: function () { if (props.onSort) props.onSort(col.key); }
              }, col.label + arrow)
            );
          }))),
          h("tbody", null, props.tasks.map(function (task) {
            var overdue = task.due && task.status !== "done" && task.due < today;
            var onDesktop = props.desktopIds && props.desktopIds.indexOf(task.id) >= 0;
            var selected = selectedIds.indexOf(task.id) >= 0;
            return h("tr", { key: task.id, className: selected ? "an-row-selected" : undefined, onClick: function () { props.onOpen(task); } },
              h("td", { className: "an-td-check", onClick: stopEvent },
                h("input", {
                  type: "checkbox",
                  className: "an-check",
                  checked: selected,
                  title: "Выбрать задачу",
                  "aria-label": "Выбрать задачу",
                  onClick: stopEvent,
                  onChange: function (e) { if (props.onToggleSelect) props.onToggleSelect(task.id, e.target.checked); }
                })
              ),
              h("td", { className: "an-key" },
                task.key,
                onDesktop ? h("span", { className: "an-desk-mark", title: "На рабочем столе" }, h(DeskIcon, { size: 12 })) : null
              ),
              h("td", null, h(TypeTag, { type: task.type })),
              h("td", { className: "an-table-title-cell", title: task.title },
                h("div", { className: "an-table-title" }, task.title),
                h(ChecklistLine, { task: task, small: true })
              ),
              h("td", { onClick: stopEvent },
                h("select", {
                  className: "an-inline-select",
                  value: task.status,
                  title: "Сменить статус",
                  "aria-label": "Статус задачи " + task.key,
                  onClick: stopEvent,
                  onChange: function (e) { if (props.onStatusChange) props.onStatusChange(task, e.target.value); }
                }, STATUSES.map(function (status) {
                  return h("option", { key: status, value: status }, STATUS_LABELS[status]);
                }))
              ),
              h("td", null, h(PriorityTag, { priority: task.priority })),
              h("td", { className: overdue ? "an-overdue" : "an-muted" }, task.due || "—"),
              h("td", { className: "an-muted" }, task.assignee || "—"),
              h("td", null, h("span", { className: "an-chips" }, (task.labels || []).slice(0, 3).map(function (label, index) {
                return h(Tag, { key: index, tone: "neutral" }, label);
              }))),
              h("td", null, h(RelationTags, { task: task, tasks: props.allTasks })),
              h("td", { className: "an-muted" }, fmtDateTime(task.updated)),
              h("td", { className: "an-td-actions", onClick: stopEvent },
                h("button", {
                  type: "button",
                  className: "an-icon-btn an-menu-btn",
                  title: "Действия с задачей",
                  "aria-label": "Действия с задачей " + task.key,
                  onClick: function (e) { e.stopPropagation(); if (props.onMenuOpen) props.onMenuOpen(task.id, e.currentTarget); }
                }, "⋯")
              )
            );
          }))
        )
      );
    }

    function TaskModal(props) {
      var editing = props.task || null;
      var initial = editing || {
        title: "", description: "", type: "task", status: props.defaultStatus || "todo",
        priority: "medium", labels: [], due: "", assignee: "", checklist: [], parent: "", dependsOn: []
      };
      function cloneChecklist(list) {
        return (Array.isArray(list) ? list : []).map(function (item) {
          return { id: item && item.id ? item.id : "", text: item && item.text ? item.text : "", done: !!(item && item.done) };
        });
      }
      var draftState = useState(function () {
        return {
          title: initial.title || "",
          description: initial.description || "",
          type: initial.type || "task",
          status: initial.status || "todo",
          priority: initial.priority || "medium",
          labels: (initial.labels || []).join(", "),
          due: initial.due || "",
          assignee: initial.assignee || "",
          checklist: cloneChecklist(initial.checklist),
          parent: initial.parent || "",
          dependsOn: (initial.dependsOn || []).slice()
        };
      });
      var draft = draftState[0];
      var setDraft = draftState[1];
      var previewState = useState(false);
      var preview = previewState[0];
      var setPreview = previewState[1];
      var commentState = useState("");
      var comment = commentState[0];
      var setComment = commentState[1];
      var newItemState = useState("");
      var newItem = newItemState[0];
      var setNewItem = newItemState[1];
      var busyState = useState(false);
      var busy = busyState[0];
      var setBusy = busyState[1];
      var errorState = useState("");
      var error = errorState[0];
      var setError = errorState[1];
      var confirmState = useState(false);
      var confirm = confirmState[0];
      var setConfirm = confirmState[1];

      function set(field, value) {
        setDraft(function (prev) {
          var next = Object.assign({}, prev);
          next[field] = value;
          return next;
        });
      }

      function addChecklistItem() {
        var text = newItem.trim();
        if (!text) return;
        set("checklist", draft.checklist.concat([{ id: "", text: text, done: false }]));
        setNewItem("");
      }

      function updateChecklistItem(index, patch) {
        set("checklist", draft.checklist.map(function (item, i) {
          return i === index ? Object.assign({}, item, patch) : item;
        }));
      }

      function removeChecklistItem(index) {
        set("checklist", draft.checklist.filter(function (_item, i) { return i !== index; }));
      }

      function addDependency(id) {
        if (!id || draft.dependsOn.indexOf(id) >= 0) return;
        set("dependsOn", draft.dependsOn.concat([id]));
      }

      function removeDependency(id) {
        set("dependsOn", draft.dependsOn.filter(function (x) { return x !== id; }));
      }

      function save() {
        if (!draft.title.trim()) { setError("Введите название задачи."); return; }
        var checklist = draft.checklist
          .filter(function (item) { return String(item.text || "").trim(); })
          .map(function (item) { return { id: item.id || "", text: item.text.trim(), done: !!item.done }; });
        var payload = {
          title: draft.title.trim(),
          description: draft.description,
          type: draft.type,
          status: draft.status,
          priority: draft.priority,
          labels: draft.labels,
          due: draft.due,
          assignee: draft.assignee,
          checklist: checklist,
          parent: draft.parent || "",
          dependsOn: draft.dependsOn || []
        };
        setBusy(true);
        setError("");
        var request = editing
          ? post(API_TASKS, { op: "update", id: editing.id, patch: payload })
          : post(API_TASKS, { op: "create", input: payload });
        request.then(function (d) {
          props.onSaved(d.task);
          props.onClose();
        }).catch(function (e) {
          setError(String((e && e.message) || e));
          setBusy(false);
        });
      }

      function remove() {
        if (!editing) return;
        if (!confirm) { setConfirm(true); return; }
        setBusy(true);
        post(API_TASKS, { op: "delete", id: editing.id })
          .then(function () { props.onDeleted(editing.id); props.onClose(); })
          .catch(function (e) { setError(String((e && e.message) || e)); setBusy(false); });
      }

      function toggleArchive() {
        if (!editing) return;
        setBusy(true);
        setError("");
        post(API_TASKS, { op: "update", id: editing.id, patch: { archived: !editing.archived } })
          .then(function (d) { props.onSaved(d.task); props.onClose(); })
          .catch(function (e) { setError(String((e && e.message) || e)); setBusy(false); });
      }

      function addComment() {
        var text = comment.trim();
        if (!text || !editing) return;
        setBusy(true);
        setError("");
        post(API_TASKS, { op: "comment", id: editing.id, text: text })
          .then(function (d) { props.onSaved(d.task); setComment(""); setBusy(false); })
          .catch(function (e) { setError(String((e && e.message) || e)); setBusy(false); });
      }

      var allTasks = props.tasks || [];
      var history = editing && Array.isArray(editing.history) ? editing.history : [];
      var blocks = editing ? allTasks.filter(function (t) { return (t.dependsOn || []).indexOf(editing.id) >= 0; }) : [];
      var blockers = draft.status === "done" ? draftBlockers(draft, allTasks) : [];
      var checkCounts = checklistCounts({ checklist: draft.checklist });
      var relationTasks = allTasks.filter(function (t) {
        return (!editing || t.id !== editing.id) && (!t.archived || t.id === draft.parent || draft.dependsOn.indexOf(t.id) >= 0);
      });
      var depOptions = relationTasks.filter(function (t) { return draft.dependsOn.indexOf(t.id) < 0; });

      var title = editing
        ? (TYPE_ICONS[editing.type] || TYPE_ICONS.task) + " " + editing.key + " · Редактирование"
        : "Новая задача";
      var footer = h(react.Fragment, null,
        editing
          ? h(Btn, { variant: "ghost", className: "an-danger-text", disabled: busy, onClick: remove }, confirm ? "Точно удалить?" : "Удалить")
          : null,
        editing
          ? h(Btn, { variant: "ghost", disabled: busy, onClick: toggleArchive }, editing.archived ? "Вернуть из архива" : "В архив")
          : null,
        editing && props.onToggleDesktop
          ? h(Btn, {
              variant: "ghost",
              disabled: busy,
              className: "an-desk-btn" + (props.desktopWidget ? " an-desk-btn-on" : ""),
              icon: h(DeskIcon, { size: 14 }),
              onClick: props.onToggleDesktop
            }, props.desktopWidget ? "С рабочего стола" : "На рабочий стол")
          : null,
        h("span", { className: "an-flex" }),
        error ? h("span", { className: "an-error" }, error) : null,
        h(Btn, { variant: "ghost", disabled: busy, onClick: props.onClose }, "Отмена"),
        h(Btn, { variant: "primary", disabled: busy, onClick: save }, editing ? "Сохранить" : "Создать")
      );

      return h(ModalShell, {
        title: title,
        onClose: function () { if (!busy) props.onClose(); },
        footer: footer
      },
            h("label", { className: "an-field" },
              h("span", { className: "an-field-label" }, "Название"),
              h("input", {
                className: "an-input an-title-input",
                value: draft.title,
                autoFocus: true,
                placeholder: "Что нужно сделать",
                onChange: function (e) { set("title", e.target.value); }
              })
            ),
            h("div", { className: "an-row" },
              h("label", { className: "an-field" },
                h("span", { className: "an-field-label" }, "Тип"),
                h("select", { className: "an-select", value: draft.type, onChange: function (e) { set("type", e.target.value); } },
                  TYPES.map(function (type) { return h("option", { key: type, value: type }, TYPE_LABELS[type]); })
                )
              ),
              h("label", { className: "an-field" },
                h("span", { className: "an-field-label" }, "Статус"),
                h("select", { className: "an-select", value: draft.status, onChange: function (e) { set("status", e.target.value); } },
                  STATUSES.map(function (status) { return h("option", { key: status, value: status }, STATUS_LABELS[status]); })
                )
              ),
              h("label", { className: "an-field" },
                h("span", { className: "an-field-label" }, "Приоритет"),
                h("select", { className: "an-select", value: draft.priority, onChange: function (e) { set("priority", e.target.value); } },
                  PRIORITIES.map(function (priority) { return h("option", { key: priority, value: priority }, PRIORITY_LABELS[priority]); })
                )
              )
            ),
            blockers.length
              ? h("div", { className: "an-block-warn" }, "Задача закрывается, но зависимости ещё не готовы: " + blockers.join(", ") + ".")
              : null,
            h("div", { className: "an-row" },
              h("label", { className: "an-field" },
                h("span", { className: "an-field-label" }, "Срок"),
                h("input", { className: "an-input", type: "date", value: draft.due, onChange: function (e) { set("due", e.target.value); } })
              ),
              h("label", { className: "an-field" },
                h("span", { className: "an-field-label" }, "Исполнитель"),
                h("input", { className: "an-input", value: draft.assignee, placeholder: "Имя", onChange: function (e) { set("assignee", e.target.value); } })
              ),
              h("label", { className: "an-field" },
                h("span", { className: "an-field-label" }, "Метки"),
                h("input", { className: "an-input", value: draft.labels, placeholder: "через запятую", onChange: function (e) { set("labels", e.target.value); } })
              )
            ),
            h("div", { className: "an-field" },
              h("div", { className: "an-field-row" },
                h("span", { className: "an-field-label" }, "Чек-лист" + (checkCounts.total ? " · " + checkCounts.done + "/" + checkCounts.total : "")),
                h(ChecklistLine, { task: { checklist: draft.checklist } })
              ),
              draft.checklist.length
                ? h("div", { className: "an-checklist" }, draft.checklist.map(function (item, index) {
                    return h("div", { key: index, className: "an-checklist-row" },
                      h("input", {
                        type: "checkbox",
                        className: "an-check",
                        checked: !!item.done,
                        title: "Готово",
                        "aria-label": "Готово",
                        onChange: function (e) { updateChecklistItem(index, { done: e.target.checked }); }
                      }),
                      h("input", {
                        className: "an-input an-checklist-text" + (item.done ? " an-checklist-done" : ""),
                        value: item.text,
                        placeholder: "Пункт чек-листа",
                        onChange: function (e) { updateChecklistItem(index, { text: e.target.value }); }
                      }),
                      h("button", {
                        type: "button",
                        className: "an-icon-btn",
                        title: "Удалить пункт",
                        "aria-label": "Удалить пункт",
                        onClick: function () { removeChecklistItem(index); }
                      }, "✕")
                    );
                  }))
                : h("div", { className: "an-muted", style: { fontSize: "12px" } }, "Пока пусто"),
              h("div", { className: "an-comment-bar" },
                h(SearchBox, {
                  icon: null,
                  placeholder: "Новый пункт чек-листа…",
                  value: newItem,
                  onChange: function (e) { setNewItem(e.target.value); },
                  onKeyDown: function (e) { if (e.key === "Enter") addChecklistItem(); }
                }),
                h(Btn, { variant: "outline", size: "sm", disabled: !newItem.trim(), onClick: addChecklistItem }, "Добавить")
              )
            ),
            h("div", { className: "an-row" },
              h("label", { className: "an-field" },
                h("span", { className: "an-field-label" }, "Родительская задача"),
                h("select", { className: "an-select an-relation-select", value: draft.parent, onChange: function (e) { set("parent", e.target.value); } },
                  h("option", { value: "" }, "— нет —"),
                  relationTasks.map(function (t) {
                    return h("option", { key: t.id, value: t.id }, (t.key ? t.key + " · " : "") + t.title);
                  })
                )
              ),
              h("div", { className: "an-field" },
                h("span", { className: "an-field-label" }, "Зависит от"),
                h("select", {
                  className: "an-select an-relation-select",
                  value: "",
                  onChange: function (e) { addDependency(e.target.value); }
                },
                  h("option", { value: "" }, "Добавить зависимость…"),
                  depOptions.map(function (t) {
                    return h("option", { key: t.id, value: t.id }, (t.key ? t.key + " · " : "") + t.title);
                  })
                ),
                draft.dependsOn.length
                  ? h("div", { className: "an-chips" }, draft.dependsOn.map(function (id) {
                      var t = allTasks.find(function (x) { return x.id === id; });
                      return h("span", { key: id, className: "an-rel-chip" },
                        t ? (t.key || t.id) : String(id).slice(0, 8),
                        h("button", {
                          type: "button",
                          className: "an-rel-chip-x",
                          title: "Убрать зависимость",
                          "aria-label": "Убрать зависимость",
                          onClick: function () { removeDependency(id); }
                        }, "✕")
                      );
                    }))
                  : null,
                blocks.length
                  ? h("div", { className: "an-rel-blocks-line" }, "Блокирует: " + blocks.map(function (t) { return t.key || t.id; }).join(", "))
                  : null
              )
            ),
            h("div", { className: "an-field" },
              h("div", { className: "an-field-row" },
                h("span", { className: "an-field-label" }, "Описание (Markdown)"),
                h(ViewSwitch, {
                  id: "an-desc-view",
                  value: preview ? "preview" : "edit",
                  options: [{ value: "edit", label: "Текст" }, { value: "preview", label: "Просмотр" }],
                  onChange: function (value) { setPreview(value === "preview"); },
                  label: "Описание"
                })
              ),
              preview
                ? (draft.description && draft.description.trim()
                    ? h(MdView, { text: draft.description, className: "an-md-modal" })
                    : h("div", { className: "an-md an-md-modal an-md-empty" }, "Пусто"))
                : h("textarea", {
                    className: "an-textarea",
                    value: draft.description,
                    placeholder: "Подробности, шаги, ссылки…",
                    onChange: function (e) { set("description", e.target.value); }
                  })
            ),
            editing
              ? h("div", { className: "an-field" },
                  h("span", { className: "an-field-label" }, "Обсуждение и история"),
                  history.length
                    ? h("div", { className: "an-activity" }, history.map(function (entry) {
                        if (entry.kind === "comment") {
                          return h("div", { key: entry.id, className: "an-comment" },
                            h("div", { className: "an-comment-meta" }, "Комментарий · " + fmtDateTime(entry.at)),
                            entry.text
                          );
                        }
                        var text = entry.kind === "created"
                          ? "Задача создана"
                          : (entry.label || entry.field) + ": " + formatFieldValue(entry.field, entry.from, allTasks) + " → " + formatFieldValue(entry.field, entry.to, allTasks);
                        return h("div", { key: entry.id, className: "an-event" },
                          h("span", { className: "an-event-time" }, fmtDateTime(entry.at)),
                          h("span", null, text)
                        );
                      }))
                    : h("div", { className: "an-muted", style: { fontSize: "12.5px" } }, "Пока пусто"),
                  h("div", { className: "an-comment-bar" },
                    h(SearchBox, {
                      icon: null,
                      placeholder: "Написать комментарий…",
                      value: comment,
                      onChange: function (e) { setComment(e.target.value); },
                      onKeyDown: function (e) { if (e.key === "Enter" && !busy) addComment(); }
                    }),
                    h(Btn, { variant: "outline", size: "sm", disabled: busy || !comment.trim(), onClick: addComment }, "Отправить")
                  )
                )
              : null
      );
    }

    function TasksTab(props) {
      var tasks = props.tasks;
      var upsertTask = props.upsertTask;
      var dropTask = props.dropTask;
      var viewState = useState("board");
      var view = viewState[0];
      var setView = viewState[1];
      var queryState = useState("");
      var query = queryState[0];
      var setQuery = queryState[1];
      var typeState = useState("");
      var filterType = typeState[0];
      var setFilterType = typeState[1];
      var priorityState = useState("");
      var filterPriority = priorityState[0];
      var setFilterPriority = priorityState[1];
      var labelState = useState("");
      var filterLabel = labelState[0];
      var setFilterLabel = labelState[1];
      var assigneeState = useState("");
      var filterAssignee = assigneeState[0];
      var setFilterAssignee = assigneeState[1];
      var quickState = useState("");
      var quickFilter = quickState[0];
      var setQuickFilter = quickState[1];
      var archivedState = useState(false);
      var showArchived = archivedState[0];
      var setShowArchived = archivedState[1];
      var boardSortState = useState("");
      var boardSort = boardSortState[0];
      var setBoardSort = boardSortState[1];
      var listSortState = useState({ key: "order", dir: "asc" });
      var listSort = listSortState[0];
      var setListSort = listSortState[1];
      var selectedState = useState([]);
      var selectedRaw = selectedState[0];
      var setSelectedIds = selectedState[1];
      var menuState = useState(null);
      var menu = menuState[0];
      var setMenu = menuState[1];
      var confirmDelState = useState("");
      var confirmDel = confirmDelState[0];
      var setConfirmDel = confirmDelState[1];
      var bulkLabelsState = useState("");
      var bulkLabels = bulkLabelsState[0];
      var setBulkLabels = bulkLabelsState[1];
      var bulkConfirmState = useState(false);
      var bulkConfirm = bulkConfirmState[0];
      var setBulkConfirm = bulkConfirmState[1];
      var modalState = useState(null);
      var modal = modalState[0];
      var setModal = modalState[1];
      var errorState = useState("");
      var error = errorState[0];
      var setError = errorState[1];
      var noticeState = useState("");
      var notice = noticeState[0];
      var setNotice = noticeState[1];

      var labels = useMemo(function () {
        var seen = {};
        tasks.forEach(function (task) { (task.labels || []).forEach(function (label) { seen[label] = true; }); });
        return Object.keys(seen).sort();
      }, [tasks]);

      var assignees = useMemo(function () {
        var seen = {};
        tasks.forEach(function (task) { if (task.assignee) seen[task.assignee] = true; });
        return Object.keys(seen).sort();
      }, [tasks]);

      var activeTasks = useMemo(function () {
        return tasks.filter(function (task) { return !task.archived; });
      }, [tasks]);

      var archivedTasks = useMemo(function () {
        return tasks.filter(function (task) { return !!task.archived; });
      }, [tasks]);

      var today = todayStr();
      var soonLimit = addDaysStr(today, 3);

      var stats = useMemo(function () {
        var inProgress = 0;
        var overdue = 0;
        activeTasks.forEach(function (task) {
          if (task.status === "in_progress") inProgress += 1;
          if (task.due && task.status !== "done" && task.due < today) overdue += 1;
        });
        return { total: activeTasks.length, inProgress: inProgress, overdue: overdue };
      }, [activeTasks, today]);

      var filtered = useMemo(function () {
        var needle = query.trim().toLowerCase();
        var list = showArchived ? archivedTasks : activeTasks;
        return list.filter(function (task) {
          if (filterType && task.type !== filterType) return false;
          if (filterPriority && task.priority !== filterPriority) return false;
          if (filterLabel && !(task.labels || []).some(function (l) { return l === filterLabel; })) return false;
          if (filterAssignee && task.assignee !== filterAssignee) return false;
          if (quickFilter === "overdue") {
            if (!(task.due && task.status !== "done" && task.due < today)) return false;
          } else if (quickFilter === "soon") {
            if (!(task.due && task.status !== "done" && task.due >= today && task.due <= soonLimit)) return false;
          } else if (quickFilter === "no-due") {
            if (task.due) return false;
          }
          if (!needle) return true;
          var checklistText = (task.checklist || []).map(function (item) { return item.text || ""; }).join(" ");
          var haystack = [task.key, task.title, task.description, (task.labels || []).join(" "), task.assignee, checklistText].join(" ").toLowerCase();
          return haystack.indexOf(needle) >= 0;
        });
      }, [activeTasks, archivedTasks, showArchived, query, filterType, filterPriority, filterLabel, filterAssignee, quickFilter, today, soonLimit]);

      var selected = selectedRaw.filter(function (id) {
        return tasks.some(function (t) { return t.id === id; });
      });

      var sortedList = useMemo(function () {
        return sortListTasks(filtered, listSort);
      }, [filtered, listSort]);

      function resetMessages() {
        setError("");
        setNotice("");
      }

      function createTask(input) {
        return post(API_TASKS, { op: "create", input: input }).then(function (d) {
          upsertTask(d.task);
          if (d.warning) setNotice(d.warning);
          return d.task;
        });
      }

      function patchTask(id, patch) {
        return post(API_TASKS, { op: "update", id: id, patch: patch }).then(function (d) {
          upsertTask(d.task);
          if (d.warning) setNotice(d.warning);
          return d.task;
        });
      }

      function moveTask(id, status) {
        var task = tasks.find(function (t) { return t.id === id; });
        if (!task || task.status === status) return;
        var maxOrder = 0;
        tasks.forEach(function (t) { if (t.status === status && (t.order || 0) > maxOrder) maxOrder = t.order || 0; });
        resetMessages();
        patchTask(id, { status: status, order: maxOrder + 1 }).catch(function (e) { setError(String((e && e.message) || e)); });
      }

      function quickAdd(title, status) {
        resetMessages();
        createTask({ title: title, status: status }).catch(function (e) { setError(String((e && e.message) || e)); });
      }

      function openTask(task) { setModal({ mode: "edit", task: task }); }
      function openCreate(status) { setModal({ mode: "create", defaultStatus: status || "todo" }); }

      function patchStatus(task, status) {
        if (!status || task.status === status) return;
        resetMessages();
        setConfirmDel("");
        patchTask(task.id, { status: status }).catch(function (e) { setError(String((e && e.message) || e)); });
      }

      function reorderColumn(status, ids, moveId) {
        resetMessages();
        post(API_TASKS, { op: "reorder", ids: ids, status: status, moveId: moveId || undefined }).then(function (d) {
          (d.tasks || []).forEach(function (t) { upsertTask(t); });
          if (d.warning) setNotice(d.warning);
        }).catch(function (e) { setError(String((e && e.message) || e)); });
      }

      function fullColumnIds(status) {
        var list = (showArchived ? archivedTasks : activeTasks).filter(function (t) { return t.status === status; });
        return sortColumnTasks(list, boardSort || "").map(function (t) { return t.id; });
      }

      function dropOnCard(dragId, targetId, pos, status) {
        if (!dragId || dragId === targetId) return;
        var ids = fullColumnIds(status).filter(function (id) { return id !== dragId; });
        var index = ids.indexOf(targetId);
        if (index < 0) index = ids.length;
        else if (pos === "after") index += 1;
        ids.splice(index, 0, dragId);
        var dragged = tasks.find(function (t) { return t.id === dragId; });
        reorderColumn(status, ids, dragged && dragged.status !== status ? dragId : "");
      }

      function duplicateTask(id) {
        resetMessages();
        post(API_TASKS, { op: "duplicate", id: id }).then(function (d) {
          upsertTask(d.task);
          setMenu(null);
          setConfirmDel("");
        }).catch(function (e) { setError(String((e && e.message) || e)); });
      }

      function setArchived(task, value) {
        resetMessages();
        patchTask(task.id, { archived: value }).then(function () {
          setMenu(null);
          setConfirmDel("");
          if (value) {
            setSelectedIds(function (prev) { return prev.filter(function (id) { return id !== task.id; }); });
          }
        }).catch(function (e) { setError(String((e && e.message) || e)); });
      }

      function deleteTask(task) {
        if (confirmDel !== task.id) { setConfirmDel(task.id); return; }
        resetMessages();
        post(API_TASKS, { op: "delete", id: task.id }).then(function () {
          dropTask(task.id);
          setMenu(null);
          setConfirmDel("");
          setSelectedIds(function (prev) { return prev.filter(function (id) { return id !== task.id; }); });
        }).catch(function (e) { setError(String((e && e.message) || e)); });
      }

      function onMenuAction(action, task, value) {
        if (action === "status") {
          resetMessages();
          setMenu(null);
          setConfirmDel("");
          patchTask(task.id, { status: value }).catch(function (e) { setError(String((e && e.message) || e)); });
        } else if (action === "desktop") {
          if (props.toggleDesktop) props.toggleDesktop("task", task.id);
          setMenu(null);
          setConfirmDel("");
        } else if (action === "duplicate") {
          duplicateTask(task.id);
        } else if (action === "archive") {
          setArchived(task, !task.archived);
        } else if (action === "delete") {
          deleteTask(task);
        }
      }

      function openMenu(id, el) {
        if (menu && menu.id === id) { setMenu(null); setConfirmDel(""); return; }
        var top = 0;
        var left = 0;
        try {
          var rect = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
          if (rect) {
            var width = 224;
            var vw = typeof window !== "undefined" && window.innerWidth ? window.innerWidth : 1200;
            var vh = typeof window !== "undefined" && window.innerHeight ? window.innerHeight : 800;
            left = Math.min(Math.max(8, rect.right - width), Math.max(8, vw - width - 8));
            top = rect.bottom + 6;
            if (top > vh - 250) top = Math.max(8, rect.top - 252);
          }
        } catch (e) {}
        setMenu({ id: id, top: top, left: left });
        setConfirmDel("");
      }

      function toggleSelect(id, checked) {
        setSelectedIds(function (prev) {
          var has = prev.indexOf(id) >= 0;
          var want = checked === undefined ? !has : !!checked;
          if (want === has) return prev;
          return want ? prev.concat([id]) : prev.filter(function (x) { return x !== id; });
        });
      }

      function toggleAll(checked) {
        var visible = filtered.map(function (t) { return t.id; });
        setSelectedIds(function (prev) {
          if (checked) {
            var out = prev.slice();
            visible.forEach(function (id) { if (out.indexOf(id) < 0) out.push(id); });
            return out;
          }
          return prev.filter(function (id) { return visible.indexOf(id) < 0; });
        });
      }

      function bulkAddLabels() {
        var raw = bulkLabels.trim();
        if (!raw || !selected.length) return;
        var list = raw.split(",").map(function (s) { return s.trim(); }).filter(Boolean);
        if (!list.length) return;
        resetMessages();
        post(API_TASKS, { op: "bulk", ids: selected, addLabels: list }).then(function (d) {
          (d.tasks || []).forEach(function (t) { upsertTask(t); });
          if (d.warnings && d.warnings.length) setNotice(d.warnings.join(" "));
          setBulkLabels("");
        }).catch(function (e) { setError(String((e && e.message) || e)); });
      }

      function bulkSetStatus(status) {
        if (!status || !selected.length) return;
        resetMessages();
        post(API_TASKS, { op: "bulk", ids: selected, patch: { status: status } }).then(function (d) {
          (d.tasks || []).forEach(function (t) { upsertTask(t); });
          if (d.warnings && d.warnings.length) setNotice(d.warnings.join(" "));
        }).catch(function (e) { setError(String((e && e.message) || e)); });
      }

      function bulkSetArchived(value) {
        if (!selected.length) return;
        resetMessages();
        post(API_TASKS, { op: "bulk", ids: selected, patch: { archived: value } }).then(function (d) {
          (d.tasks || []).forEach(function (t) { upsertTask(t); });
          setSelectedIds([]);
          setBulkConfirm(false);
        }).catch(function (e) { setError(String((e && e.message) || e)); });
      }

      function bulkDelete() {
        if (!selected.length) return;
        if (!bulkConfirm) { setBulkConfirm(true); return; }
        resetMessages();
        post(API_TASKS, { op: "bulk", ids: selected, delete: true }).then(function (d) {
          (d.removed || []).forEach(function (t) { dropTask(t.id); });
          setSelectedIds([]);
          setBulkConfirm(false);
        }).catch(function (e) { setError(String((e && e.message) || e)); setBulkConfirm(false); });
      }

      function toggleArchiveView() {
        setShowArchived(!showArchived);
        setSelectedIds([]);
        setBulkConfirm(false);
        setMenu(null);
        setConfirmDel("");
      }

      function onSort(key) {
        setListSort(function (prev) {
          if (prev.key === key) return { key: key, dir: prev.dir === "asc" ? "desc" : "asc" };
          var descByDefault = key === "priority" || key === "updated" || key === "created";
          return { key: key, dir: descByDefault ? "desc" : "asc" };
        });
      }

      var desktopWidgets = Array.isArray(props.desktop) ? props.desktop : [];
      var desktopTaskIds = desktopWidgets.filter(function (w) { return w.kind === "task"; }).map(function (w) { return w.refId; });
      function desktopTaskWidget(taskId) {
        for (var i = 0; i < desktopWidgets.length; i++) {
          if (desktopWidgets[i].kind === "task" && desktopWidgets[i].refId === taskId) return desktopWidgets[i];
        }
        return null;
      }

      var menuTask = menu ? tasks.find(function (t) { return t.id === menu.id; }) : null;
      var allSelected = filtered.length > 0 && filtered.every(function (t) { return selected.indexOf(t.id) >= 0; });

      return h("div", { style: { display: "flex", flexDirection: "column", gap: "12px" } },
        h("div", { className: "an-toolbar" },
          h(SearchBox, { placeholder: "Поиск по задачам…", value: query, onChange: function (e) { setQuery(e.target.value); } }),
          h("select", { className: "an-select", value: filterType, onChange: function (e) { setFilterType(e.target.value); } },
            h("option", { value: "" }, "Все типы"),
            TYPES.map(function (type) { return h("option", { key: type, value: type }, TYPE_LABELS[type]); })
          ),
          h("select", { className: "an-select", value: filterPriority, onChange: function (e) { setFilterPriority(e.target.value); } },
            h("option", { value: "" }, "Любой приоритет"),
            PRIORITIES.map(function (priority) { return h("option", { key: priority, value: priority }, PRIORITY_LABELS[priority]); })
          ),
          labels.length
            ? h("select", { className: "an-select", value: filterLabel, onChange: function (e) { setFilterLabel(e.target.value); } },
                h("option", { value: "" }, "Все метки"),
                labels.map(function (label) { return h("option", { key: label, value: label }, label); })
              )
            : null,
          assignees.length
            ? h("select", { className: "an-select", value: filterAssignee, onChange: function (e) { setFilterAssignee(e.target.value); } },
                h("option", { value: "" }, "Все исполнители"),
                assignees.map(function (name) { return h("option", { key: name, value: name }, name); })
              )
            : null,
          h(ViewSwitch, {
            id: "an-task-view",
            value: view,
            options: [{ value: "board", label: "Доска" }, { value: "list", label: "Список" }],
            onChange: setView,
            label: "Вид задач"
          }),
          h("span", { className: "an-flex" }),
          h(Btn, {
            variant: "primary",
            size: "sm",
            icon: h(Ic, { name: "IconPlusOutlineRegular", size: 14 }),
            onClick: function () { openCreate("todo"); }
          }, "Создать задачу")
        ),
        h("div", { className: "an-toolbar an-toolbar-sub" },
          h("div", { className: "an-chips" },
            [["", "Все"], ["overdue", "Просроченные"], ["soon", "Сегодня/скоро"], ["no-due", "Без срока"]].map(function (item) {
              return h("button", {
                key: item[0] || "all",
                type: "button",
                className: "an-filter-chip" + (quickFilter === item[0] ? " an-filter-chip-active" : ""),
                onClick: function () { setQuickFilter(item[0]); }
              }, item[1]);
            })
          ),
          h("span", { className: "an-stats" },
            h("span", { className: "an-stat", title: "Активных задач" }, "Всего " + stats.total),
            h("span", { className: "an-stat an-stat-info", title: "В работе" }, "В работе " + stats.inProgress),
            h("span", { className: "an-stat" + (stats.overdue ? " an-stat-danger" : ""), title: "Просрочено" }, "Просрочено " + stats.overdue)
          ),
          h("span", { className: "an-flex" }),
          view === "board"
            ? h("select", { className: "an-select", value: boardSort, title: "Сортировка колонок", onChange: function (e) { setBoardSort(e.target.value); } },
                h("option", { value: "" }, "Порядок: вручную"),
                h("option", { value: "priority" }, "По приоритету"),
                h("option", { value: "due" }, "По сроку")
              )
            : null,
          h("button", {
            type: "button",
            className: "an-archive-btn" + (showArchived ? " an-archive-btn-active" : ""),
            onClick: toggleArchiveView
          }, "Архив (" + archivedTasks.length + ")")
        ),
        error ? h("div", { className: "an-error" }, error) : null,
        notice
          ? h("div", { className: "an-notice" },
              h("span", null, notice),
              h("button", { type: "button", className: "an-notice-close", "aria-label": "Скрыть предупреждение", onClick: function () { setNotice(""); } }, "✕")
            )
          : null,
        selected.length
          ? h("div", { className: "an-bulk" },
              h("span", { className: "an-bulk-count" }, "Выбрано: " + selected.length),
              h("select", {
                className: "an-select",
                value: "",
                title: "Сменить статус выбранным",
                onChange: function (e) { bulkSetStatus(e.target.value); }
              },
                h("option", { value: "" }, "Сменить статус…"),
                STATUSES.map(function (status) { return h("option", { key: status, value: status }, STATUS_LABELS[status]); })
              ),
              h(SearchBox, {
                icon: null,
                placeholder: "Добавить метки через запятую…",
                value: bulkLabels,
                onChange: function (e) { setBulkLabels(e.target.value); },
                onKeyDown: function (e) { if (e.key === "Enter") bulkAddLabels(); }
              }),
              h(Btn, { variant: "outline", size: "sm", disabled: !bulkLabels.trim(), onClick: bulkAddLabels }, "Добавить метки"),
              h(Btn, { variant: "outline", size: "sm", onClick: function () { bulkSetArchived(!showArchived); } }, showArchived ? "Вернуть из архива" : "В архив"),
              h(Btn, { variant: "ghost", size: "sm", className: "an-danger-text", onClick: bulkDelete }, bulkConfirm ? "Точно удалить?" : "Удалить"),
              h(Btn, { variant: "ghost", size: "sm", onClick: function () { setSelectedIds([]); setBulkConfirm(false); } }, "Снять выделение")
            )
          : null,
        tasks.length === 0
          ? h("div", { className: "an-empty" }, "Задач пока нет. Создайте первую — или попросите агента добавить задачи.")
          : view === "board"
            ? (showArchived && archivedTasks.length === 0
                ? h("div", { className: "an-empty" }, "Архив пуст.")
                : h("div", { className: "an-board" }, STATUSES.map(function (status) {
                    var columnTasks = sortColumnTasks(filtered.filter(function (task) { return task.status === status; }), boardSort || "");
                    return h(BoardColumn, {
                      key: status,
                      status: status,
                      tasks: columnTasks,
                      allTasks: tasks,
                      desktopIds: desktopTaskIds,
                      selectedIds: selected,
                      onOpen: openTask,
                      onMove: moveTask,
                      onDropCard: dropOnCard,
                      onToggleSelect: toggleSelect,
                      onMenuOpen: openMenu,
                      onQuickAdd: quickAdd,
                      onOpenCreate: openCreate
                    });
                  })))
            : filtered.length
              ? h(TaskTable, {
                  tasks: sortedList,
                  allTasks: tasks,
                  desktopIds: desktopTaskIds,
                  selectedIds: selected,
                  allSelected: allSelected,
                  sort: listSort,
                  onSort: onSort,
                  onOpen: openTask,
                  onStatusChange: patchStatus,
                  onToggleSelect: toggleSelect,
                  onToggleAll: toggleAll,
                  onMenuOpen: openMenu
                })
              : h("div", { className: "an-empty" }, showArchived ? "Архив пуст." : "Ничего не найдено."),
        menuTask
          ? h(react.Fragment, null,
              h("div", { className: "an-menu-scrim", onClick: function () { setMenu(null); setConfirmDel(""); } }),
              h("div", { className: "an-menu an-menu-floating", style: { top: (menu.top || 0) + "px", left: (menu.left || 0) + "px" } },
                h(TaskMenu, {
                  task: menuTask,
                  onDesktop: desktopTaskIds.indexOf(menuTask.id) >= 0,
                  confirmDelete: confirmDel === menuTask.id,
                  onAction: function (action, value) { onMenuAction(action, menuTask, value); }
                })
              )
            )
          : null,
        modal
          ? (function () {
              var editingTask = modal.mode === "edit" ? (tasks.find(function (t) { return t.id === modal.task.id; }) || modal.task) : null;
              return h(TaskModal, {
                task: editingTask,
                tasks: tasks,
                defaultStatus: modal.defaultStatus || "todo",
                desktopWidget: editingTask ? desktopTaskWidget(editingTask.id) : null,
                onToggleDesktop: editingTask && props.toggleDesktop
                  ? function () { props.toggleDesktop("task", editingTask.id); }
                  : null,
                onSaved: upsertTask,
                onDeleted: dropTask,
                onClose: function () { setModal(null); }
              });
            })()
          : null
      );
    }

    // ------------------------------------------------------------------ widgets
    function cloneWidgetDraft(widget) {
      return {
        id: widget.id,
        title: widget.title || "",
        body: widget.body || "",
        tags: (widget.tags || []).join(", "),
        pinned: widget.pinned === true,
        color: widget.color || ""
      };
    }

    function wrapSelection(value, start, end, before, after, placeholder) {
      var selected = value.slice(start, end);
      var text = selected || placeholder || "";
      var next = value.slice(0, start) + before + text + after + value.slice(end);
      var selStart = start + before.length;
      return { text: next, selStart: selStart, selEnd: selStart + text.length };
    }

    function prefixLines(value, start, end, prefix) {
      var lineStart = value.lastIndexOf("\n", start - 1) + 1;
      var lineEnd = value.indexOf("\n", end);
      if (lineEnd < 0) lineEnd = value.length;
      var block = value.slice(lineStart, lineEnd);
      var updated = block.split("\n").map(function (line) { return prefix + line; }).join("\n");
      var next = value.slice(0, lineStart) + updated + value.slice(lineEnd);
      return { text: next, selStart: lineStart + prefix.length, selEnd: lineStart + updated.length };
    }

    function insertBlock(value, start, end, snippet) {
      var before = value.slice(0, start);
      var after = value.slice(end);
      var lead = before && !/\n$/.test(before) ? "\n" : "";
      var tail = after && !/^\n/.test(after) ? "\n" : "";
      var next = before + lead + snippet + tail + after;
      var pos = before.length + lead.length + snippet.length;
      return { text: next, selStart: pos, selEnd: pos };
    }

    // ------------------------------------------------------------------ live markdown field
    // The widget body is one field that renders Markdown (and Mermaid) in place:
    // the clicked block turns into its Markdown source, everything else stays rendered.
    var MD_TABLE_SEPARATOR = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

    function splitBlocks(source) {
      var text = String(source || "").replace(/\r\n/g, "\n");
      var lines = text.split("\n");
      var blocks = [];
      var i = 0;

      function push(startLine, endLine) {
        var start = startLine;
        var end = endLine;
        while (start < end && !lines[start].trim()) start += 1;
        while (end > start && !lines[end - 1].trim()) end -= 1;
        if (end > start) blocks.push(lines.slice(start, end).join("\n"));
      }

      while (i < lines.length) {
        var trimmed = lines[i].trim();
        if (!trimmed) { i += 1; continue; }
        var blockStart = i;

        if (/^```/.test(trimmed)) {
          i += 1;
          while (i < lines.length && !/^```/.test(lines[i].trim())) i += 1;
          if (i < lines.length) i += 1;
          push(blockStart, i);
          continue;
        }
        if (/^([-*_])\s*(\1\s*){2,}$/.test(trimmed)) { i += 1; push(blockStart, i); continue; }
        if (/^#{1,4}\s+/.test(trimmed)) { i += 1; push(blockStart, i); continue; }
        if (trimmed.indexOf("|") >= 0 && i + 1 < lines.length && MD_TABLE_SEPARATOR.test(lines[i + 1])) {
          i += 2;
          while (i < lines.length && lines[i].trim() && lines[i].indexOf("|") >= 0) i += 1;
          push(blockStart, i);
          continue;
        }
        if (/^>\s?/.test(trimmed)) {
          while (i < lines.length && /^>\s?/.test(lines[i].trim())) i += 1;
          push(blockStart, i);
          continue;
        }
        if (/^[-*+]\s+/.test(trimmed)) {
          while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) i += 1;
          push(blockStart, i);
          continue;
        }
        if (/^\d+[.)]\s+/.test(trimmed)) {
          while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) i += 1;
          push(blockStart, i);
          continue;
        }
        // paragraph: collect until a blank line or the start of another block
        while (i < lines.length) {
          var curTrim = lines[i].trim();
          if (!curTrim) break;
          if (/^```/.test(curTrim)) break;
          if (/^#{1,4}\s+/.test(curTrim)) break;
          if (/^>\s?/.test(curTrim)) break;
          if (/^[-*+]\s+/.test(curTrim)) break;
          if (/^\d+[.)]\s+/.test(curTrim)) break;
          if (/^([-*_])\s*(\1\s*){2,}$/.test(curTrim)) break;
          if (curTrim.indexOf("|") >= 0 && i + 1 < lines.length && MD_TABLE_SEPARATOR.test(lines[i + 1])) break;
          i += 1;
        }
        push(blockStart, i);
      }
      return blocks;
    }

    function joinBlocks(parts) {
      return parts.filter(function (part) { return String(part == null ? "" : part).trim() !== ""; }).join("\n\n");
    }

    var MD_SNIPPETS = {
      bold: "**жирный текст**",
      italic: "*курсив*",
      strike: "~~зачёркнутый~~",
      code: "`код`",
      link: "[ссылка](https://)",
      h2: "## Заголовок",
      ul: "- пункт",
      task: "- [ ] дело",
      quote: "> цитата",
      pre: "```\nкод\n```",
      mermaid: "```mermaid\ngraph TD\n  A[Идея] --> B[Задача]\n```",
      table: "| Заголовок | Заголовок |\n| --- | --- |\n|  |  |",
      hr: "---"
    };

    var MD_FORMAT_ITEMS = [
      { kind: "bold", label: h("b", null, "B"), title: "Жирный" },
      { kind: "italic", label: h("i", null, "I"), title: "Курсив" },
      { kind: "strike", label: h("s", null, "S"), title: "Зачёркнутый" },
      { sep: true },
      { kind: "h2", label: "H2", title: "Заголовок" },
      { kind: "ul", label: "Список", title: "Список" },
      { kind: "task", label: "Чек-лист", title: "Чек-лист" },
      { kind: "quote", label: "Цитата", title: "Цитата" },
      { sep: true },
      { kind: "code", label: "<>", title: "Код" },
      { kind: "pre", label: "```", title: "Блок кода" },
      { kind: "mermaid", label: "Mermaid", title: "Диаграмма Mermaid" },
      { kind: "widget", label: "Виджет", title: "Виджет: вставить пример", menu: "widget" },
      { kind: "attach", label: "📎", title: "Прикрепить файл в медиатеку (картинка, видео, музыка)" },
      { kind: "link", label: "🔗", title: "Ссылка" },
      { kind: "table", label: "▦", title: "Таблица" },
      { kind: "hr", label: "―", title: "Разделитель" }
    ];

    function MarkdownField(props) {
      var value = props.value || "";
      var blocks = useMemo(function () { return splitBlocks(value); }, [value]);
      var editState = useState(null);
      var edit = editState[0];
      var setEdit = editState[1];
      var taRef = useRef(null);
      var caretRef = useRef(null);
      var wmenuState = useState(null);
      var wmenu = wmenuState[0];
      var setWmenu = wmenuState[1];
      var attachState = useState({ busy: false, error: "" });
      var attach = attachState[0];
      var setAttach = attachState[1];
      var fileRef = useRef(null);

      function rawList() {
        return edit ? edit.before.concat([edit.raw], edit.after) : blocks.slice();
      }

      function startEdit(index, caret) {
        var list = rawList();
        var at = Math.max(0, Math.min(index, list.length));
        var raw = list[at] != null ? list[at] : "";
        caretRef.current = caret == null ? null : caret;
        setEdit({ index: at, before: list.slice(0, at), after: list.slice(at + 1), raw: raw });
      }

      function commit(next) {
        props.onChange({ body: joinBlocks(next.before.concat([next.raw], next.after)) });
      }

      // Focus the active block and size it to its content whenever another block becomes active.
      useEffect(function () {
        if (!edit) return;
        var ta = taRef.current;
        if (!ta) return;
        ta.style.height = "auto";
        ta.style.height = Math.max(ta.scrollHeight, 24) + "px";
        ta.focus();
        try {
          var pos = caretRef.current == null ? ta.value.length : caretRef.current;
          ta.setSelectionRange(pos, pos);
        } catch (e) {}
        caretRef.current = null;
      }, [edit ? edit.index : -1]);

      function onEditorInput(e) {
        var ta = e.target;
        ta.style.height = "auto";
        ta.style.height = Math.max(ta.scrollHeight, 24) + "px";
        var next = { index: edit.index, before: edit.before, after: edit.after, raw: ta.value };
        setEdit(next);
        commit(next);
      }

      function finishEdit() { setEdit(null); }

      function toggleTask(blockIndex, taskIndex) {
        var list = rawList();
        var raw = list[blockIndex] == null ? "" : list[blockIndex];
        var count = -1;
        var toggled = raw.replace(/^(\s*[-*+]\s+\[)([ xX])(\])/gm, function (match, head, mark, tail) {
          count += 1;
          if (count !== taskIndex) return match;
          return head + (mark.toLowerCase() === "x" ? " " : "x") + tail;
        });
        if (toggled === raw) return;
        list[blockIndex] = toggled;
        if (edit) {
          var at = edit.index;
          setEdit({ index: at, before: list.slice(0, at), after: list.slice(at + 1), raw: list[at] });
        }
        props.onChange({ body: joinBlocks(list) });
      }

      /** A click inside a widget card: rewrites the widget JSON in this block and saves. */
      function onWidgetAction(blockIndex, widgetIndex, action) {
        var W = typeof window !== "undefined" ? window.AmadeusWidgets : null;
        if (!W || typeof W.applyActionToBody !== "function") return;
        var list = rawList();
        var raw = list[blockIndex] == null ? "" : list[blockIndex];
        var result = W.applyActionToBody(raw, widgetIndex, action);
        if (!result || !result.changed) return;
        list[blockIndex] = result.body;
        if (edit) {
          var at = edit.index;
          setEdit({ index: at, before: list.slice(0, at), after: list.slice(at + 1), raw: list[at] });
        }
        props.onChange({ body: joinBlocks(list) });
      }

      function onBlockClick(index, e) {
        var target = e.target;
        if (target && target.closest && target.closest("a")) return;
        if (target && target.closest && target.closest(".aw button,.aw-item,.aw-cbtn,.aw-video,.aw-audio")) return;
        var check = target && target.closest ? target.closest(".an-check") : null;
        if (check) {
          var li = check.closest ? check.closest("[data-task]") : null;
          var taskIndex = li ? Number(li.getAttribute("data-task")) : -1;
          if (taskIndex >= 0) { e.preventDefault(); toggleTask(index, taskIndex); }
          return;
        }
        if (edit) commit(edit);
        startEdit(index);
      }

      function isMultilineBlock(raw) {
        var first = String(raw || "").split("\n")[0].trim();
        if (/^([-*+]\s+|\d+[.)]\s+|>|```|\|)/.test(first)) return true;
        return String(raw || "").split("\n").some(function (line) { return MD_TABLE_SEPARATOR.test(line); });
      }

      function onEditorKeyDown(e) {
        if (!edit) return;
        var ta = e.target;
        var raw = edit.raw;
        var start = ta.selectionStart;
        var end = ta.selectionEnd;

        if (e.key === "Escape") { e.preventDefault(); finishEdit(); return; }

        if (e.key === "Enter" && !e.shiftKey) {
          if (isMultilineBlock(raw)) return;
          e.preventDefault();
          var left = raw.slice(0, start);
          var right = raw.slice(end);
          var next = { index: edit.index + 1, before: edit.before.concat([left]), after: edit.after, raw: right };
          caretRef.current = 0;
          setEdit(next);
          commit(next);
          return;
        }

        if (e.key === "Backspace" && start === 0 && end === 0 && edit.index > 0) {
          e.preventDefault();
          var prev = edit.before[edit.before.length - 1] || "";
          var merged = prev + raw;
          var back = { index: edit.index - 1, before: edit.before.slice(0, -1), after: edit.after, raw: merged };
          caretRef.current = prev.length;
          setEdit(back);
          commit(back);
          return;
        }

        if (e.key === "ArrowUp" && start === 0 && end === 0 && edit.index > 0) {
          e.preventDefault();
          commit(edit);
          var upList = edit.before.concat([edit.raw], edit.after);
          var upIndex = edit.index - 1;
          setEdit({ index: upIndex, before: upList.slice(0, upIndex), after: upList.slice(upIndex + 1), raw: upList[upIndex] });
          return;
        }

        if (e.key === "ArrowDown" && start === raw.length && end === raw.length && edit.index < edit.before.length + edit.after.length) {
          e.preventDefault();
          commit(edit);
          var downList = edit.before.concat([edit.raw], edit.after);
          var downIndex = edit.index + 1;
          setEdit({ index: downIndex, before: downList.slice(0, downIndex), after: downList.slice(downIndex + 1), raw: downList[downIndex] });
        }
      }

      function format(kind) {
        var snippet = MD_SNIPPETS[kind];
        if (!snippet) return;
        insertSnippet(kind, snippet);
      }

      function insertSnippet(kind, snippet) {
        if (!snippet) return;
        if (!edit) {
          // Nothing is being edited: append a fresh block with the snippet and edit it.
          var list = blocks.concat([snippet]);
          var index = list.length - 1;
          setEdit({ index: index, before: list.slice(0, index), after: [], raw: snippet });
          caretRef.current = snippet.length;
          props.onChange({ body: joinBlocks(list) });
          return;
        }
        var ta = taRef.current;
        var text = edit.raw;
        var start = ta ? ta.selectionStart : text.length;
        var end = ta ? ta.selectionEnd : text.length;
        var result;
        if (kind === "bold") result = wrapSelection(text, start, end, "**", "**", "жирный текст");
        else if (kind === "italic") result = wrapSelection(text, start, end, "*", "*", "курсив");
        else if (kind === "strike") result = wrapSelection(text, start, end, "~~", "~~", "зачёркнутый");
        else if (kind === "code") result = wrapSelection(text, start, end, "`", "`", "код");
        else if (kind === "link") result = wrapSelection(text, start, end, "[", "](https://)", "ссылка");
        else if (kind === "h2") result = prefixLines(text, start, end, "## ");
        else if (kind === "ul") result = prefixLines(text, start, end, "- ");
        else if (kind === "task") result = prefixLines(text, start, end, "- [ ] ");
        else if (kind === "quote") result = prefixLines(text, start, end, "> ");
        else result = insertBlock(text, start, end, snippet);
        var next = { index: edit.index, before: edit.before, after: edit.after, raw: result.text };
        setEdit(next);
        commit(next);
        window.requestAnimationFrame(function () {
          var node = taRef.current;
          if (!node) return;
          node.style.height = "auto";
          node.style.height = Math.max(node.scrollHeight, 24) + "px";
          node.focus();
          try { node.setSelectionRange(result.selStart, result.selEnd); } catch (e) {}
        });
      }

      function openWidgetMenu() {
        if (wmenu) { setWmenu(null); return; }
        if (widgetExamplesCache) { setWmenu({ items: widgetExamplesCache }); return; }
        setWmenu({ loading: true });
        loadWidgetExamples().then(function (items) {
          setWmenu({ items: items });
        }, function (e) {
          setWmenu({ error: String((e && e.message) || e) });
        });
      }

      function mediaKindOf(name, mime) {
        var m = String(mime || "").toLowerCase();
        if (/^image\//.test(m)) return "image";
        if (/^video\//.test(m)) return "video";
        if (/^audio\//.test(m)) return "audio";
        var ext = (String(name || "").toLowerCase().match(/\.[a-z0-9]+$/) || [""])[0];
        if (/^\.(png|jpe?g|gif|webp|avif|bmp|svg|ico)$/.test(ext)) return "image";
        if (/^\.(mp4|webm|ogv|mov|m4v)$/.test(ext)) return "video";
        if (/^\.(mp3|ogg|oga|wav|m4a|aac|flac|opus|weba)$/.test(ext)) return "audio";
        return "";
      }

      function mediaSnippet(name, mime) {
        var type = mediaKindOf(name, mime) || "video";
        var spec = { type: type, title: String(name).replace(/\.[A-Za-z0-9]+$/, ""), url: "local:" + name };
        return "```widget\n" + JSON.stringify(spec, null, 2) + "\n```";
      }

      /** Uploads picked/dropped files into the plugin media library and inserts ready ```widget blocks. */
      function uploadMediaFiles(fileList) {
        var files = Array.prototype.slice.call(fileList || []);
        if (!files.length) return;
        setAttach({ busy: true, error: "" });
        var uploaded = [];
        var chain = Promise.resolve();
        files.forEach(function (file) {
          chain = chain.then(function () {
            return fetch(API_MEDIA, {
              method: "POST",
              headers: {
                "content-type": file.type || "application/octet-stream",
                "x-media-name": encodeURIComponent(file.name || "file")
              },
              body: file
            }).then(function (r) { return r.json(); }).then(function (d) {
              if (!d || !d.ok) throw new Error((d && d.error) || "Не удалось загрузить файл");
              uploaded.push({ name: d.name, type: file.type || "" });
            });
          });
        });
        chain.then(function () {
          setAttach({ busy: false, error: "" });
          var snippets = uploaded.map(function (item) { return mediaSnippet(item.name, item.type); });
          if (snippets.length) insertSnippet("widget", snippets.join("\n\n"));
        }, function (e) {
          setAttach({ busy: false, error: String((e && e.message) || e) });
        });
      }

      // Close the widget menu on any click outside of it.
      useEffect(function () {
        if (!wmenu || typeof document === "undefined") return undefined;
        function onDown(e) {
          if (e && e.target && e.target.closest && e.target.closest(".an-fmt-wrap")) return;
          setWmenu(null);
        }
        document.addEventListener("mousedown", onDown);
        return function () { document.removeEventListener("mousedown", onDown); };
      }, [wmenu]);

      function renderLiveBlock(index, raw) {
        return h("div", {
          key: "b" + index,
          className: "an-live-block",
          "data-block": index,
          onClick: function (e) { onBlockClick(index, e); }
        }, renderMarkdown(raw, {
          accent: props.accent || undefined,
          onWidgetAction: function (widgetIndex, action) { onWidgetAction(index, widgetIndex, action); }
        }));
      }

      var items = [];
      if (edit) {
        edit.before.forEach(function (raw, i) { items.push(renderLiveBlock(i, raw)); });
        items.push(h("div", { key: "edit-" + edit.index, className: "an-live-block an-live-editing" },
          h("textarea", {
            ref: taRef,
            className: "an-live-edit",
            value: edit.raw,
            rows: 1,
            spellCheck: false,
            placeholder: props.placeholder || "Пишите здесь…",
            "aria-label": "Текст виджета",
            onChange: onEditorInput,
            onKeyDown: onEditorKeyDown,
            onBlur: finishEdit
          })
        ));
        edit.after.forEach(function (raw, i) { items.push(renderLiveBlock(edit.index + 1 + i, raw)); });
      } else {
        blocks.forEach(function (raw, i) { items.push(renderLiveBlock(i, raw)); });
      }

      var showEmpty = !edit && blocks.length === 0;

      return h("div", {
        className: "an-live-field an-md-fallback",
        onDragOver: function (e) {
          if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], "Files") >= 0) e.preventDefault();
        },
        onDrop: function (e) {
          if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
            e.preventDefault();
            uploadMediaFiles(e.dataTransfer.files);
          }
        }
      },
        h("div", { className: "an-format-bar", onMouseDown: function (e) { e.preventDefault(); } },
          MD_FORMAT_ITEMS.map(function (item, index) {
            if (item.sep) return h("span", { key: "sep" + index, className: "an-fmt-sep" });
            if (item.kind === "attach") {
              return h("span", { key: item.kind, className: "an-fmt-wrap" },
                h(Tip, { label: item.title },
                  h(Btn, {
                    variant: "ghost",
                    size: "sm",
                    className: "an-fmt" + (attach.busy ? " an-fmt-on" : ""),
                    "aria-label": item.title,
                    disabled: attach.busy,
                    onClick: function () { if (fileRef.current) fileRef.current.click(); }
                  }, item.label)
                ),
                h("input", {
                  ref: fileRef,
                  type: "file",
                  multiple: true,
                  accept: "image/*,video/*,audio/*,.mp4,.webm,.mov,.mp3,.wav,.ogg,.flac,.m4a",
                  style: { display: "none" },
                  onChange: function (e) {
                    var files = e.target.files;
                    uploadMediaFiles(files);
                    e.target.value = "";
                  }
                })
              );
            }
            if (item.menu === "widget") {
              return h("span", { key: item.kind, className: "an-fmt-wrap" },
                h(Tip, { label: item.title },
                  h(Btn, {
                    variant: "ghost",
                    size: "sm",
                    className: "an-fmt" + (wmenu ? " an-fmt-on" : ""),
                    "aria-label": item.title,
                    "aria-expanded": wmenu ? "true" : "false",
                    onClick: openWidgetMenu
                  }, item.label)
                ),
                wmenu
                  ? h("div", { className: "an-wmenu", role: "menu" },
                      wmenu.error
                        ? h("div", { className: "an-wmenu-error" }, wmenu.error)
                        : wmenu.items
                          ? wmenu.items.map(function (example) {
                              return h("button", {
                                key: example.type,
                                type: "button",
                                role: "menuitem",
                                className: "an-wmenu-item",
                                onClick: function () {
                                  setWmenu(null);
                                  insertSnippet("widget", example.snippet);
                                }
                              }, example.name, h("small", null, example.hint));
                            })
                          : h("div", { className: "an-wmenu-error" }, "Загрузка…"))
                  : null
              );
            }
            return h(Tip, { key: item.kind, label: item.title },
              h(Btn, {
                variant: "ghost",
                size: "sm",
                className: "an-fmt",
                "aria-label": item.title,
                onClick: function () { format(item.kind); }
              }, item.label)
            );
          })
        ),
        h("div", {
          className: "an-live-surface",
          onClick: function (e) { if (e.target === e.currentTarget && !edit) startEdit(blocks.length); }
        },
          showEmpty
            ? h("div", { className: "an-live-empty", onClick: function () { startEdit(0); } }, props.placeholder || "Пишите здесь…")
            : null,
          items
        ),
        h("div", { className: "an-live-hint" },
          attach.error
            ? "Файл не прикреплён: " + attach.error
            : attach.busy
              ? "Загрузка файла в медиатеку…"
              : "Клик по блоку — правка Markdown · Enter — следующий блок · Shift+Enter — перенос · Esc — готово · клик по чекбоксу — переключить · клик по виджету — отметить/изменить · 📎 или перетащите файл — медиатека")
      );
    }

    function WidgetsSidebar(props) {
      var widgets = props.widgets;
      var selectedId = props.selectedId;
      return h("div", { className: "an-side" },
        h("div", { className: "an-side-head" },
          h(SearchBox, { placeholder: "Поиск виджетов…", value: props.query, onChange: function (e) { props.onQuery(e.target.value); } }),
          h(Tip, { label: "Новый виджет" },
            h(Btn, {
              variant: "primary",
              size: "sm",
              "aria-label": "Новый виджет",
              icon: h(Ic, { name: "IconPlusOutlineRegular", size: 14 }),
              onClick: props.onCreate
            })
          )
        ),
        widgets.length
          ? h("div", { className: "an-side-list" }, widgets.map(function (widget) {
              var preview = widgetPreview(widget.body);
              return h("button", {
                key: widget.id,
                type: "button",
                className: "an-widget-item" + (widget.id === selectedId ? " an-widget-item-active" : ""),
                onClick: function () { props.onSelect(widget.id); }
              },
                widget.color ? h("span", { className: "an-widget-stripe", style: { background: colorOf(widget) } }) : null,
                h("span", { className: "an-widget-item-title" },
                  widget.pinned ? h("span", { className: "an-pin", title: "Закреплено" }, prim.IconPinFillRegular ? h(Ic, { name: "IconPinFillRegular", size: 12 }) : "★") : null,
                  h("span", null, widget.title || "Без названия"),
                  props.desktopIds && props.desktopIds.indexOf(widget.id) >= 0
                    ? h("span", { className: "an-desk-mark", title: "На рабочем столе" }, h(DeskIcon, { size: 12 }))
                    : null
                ),
                h("span", { className: "an-widget-item-preview" }, preview || "Пустой виджет"),
                h("span", { className: "an-widget-item-meta" },
                  fmtShortDate(widget.updated),
                  (widget.tags || []).slice(0, 2).map(function (tag, index) {
                    return h(Tag, { key: index, tone: "neutral" }, tag);
                  })
                )
              );
            }))
          : h("div", { className: "an-empty" }, "Виджетов пока нет.")
      );
    }

    function WidgetEditor(props) {
      var draft = props.draft;
      var dirty = props.dirty;
      var status = props.status;
      var error = props.error;
      var confirm = props.confirm;

      var saveLabel = status === "saving" ? "Сохранение…" : status === "saved" ? "Сохранено" : status === "error" ? "Ошибка сохранения" : dirty ? "Есть изменения" : "";
      var saveClass = status === "saving" ? " an-save-saving" : status === "saved" ? " an-save-saved" : status === "error" ? " an-save-error" : "";

      return h("div", { className: "an-editor" },
        h("div", { className: "an-editor-head" },
          h("input", {
            className: "an-editor-title",
            value: draft.title,
            placeholder: "Заголовок виджета",
            onChange: function (e) { props.onChange({ title: e.target.value }); }
          }),
          h("div", { className: "an-editor-meta" },
            h("input", {
              className: "an-tags-input",
              value: draft.tags,
              placeholder: "Теги через запятую",
              onChange: function (e) { props.onChange({ tags: e.target.value }); }
            }),
            h("div", { className: "an-color-dots" },
              h("button", {
                type: "button",
                className: "an-color-dot" + (!draft.color ? " an-color-dot-active" : ""),
                title: "Без цвета",
                style: { background: "transparent", border: "1.5px dashed var(--dsw-alias-border-l3,#ffffff1f)" },
                onClick: function () { props.onChange({ color: "" }); }
              }),
              WIDGET_COLORS.map(function (color) {
                return h("button", {
                  key: color,
                  type: "button",
                  className: "an-color-dot" + (draft.color === color ? " an-color-dot-active" : ""),
                  title: color,
                  style: { background: WIDGET_COLOR_VALUES[color] },
                  onClick: function () { props.onChange({ color: color }); }
                });
              })
            )
          ),
          h("div", { className: "an-editor-actions" },
            h(Btn, {
              variant: "ghost",
              size: "sm",
              icon: h(Ic, { name: draft.pinned ? "IconPinFillRegular" : "IconPinOutlineRegular", size: 14 }),
              onClick: function () { props.onChange({ pinned: !draft.pinned }); }
            }, draft.pinned ? "Закреплена" : "Закрепить"),
            props.onToggleDesktop
              ? h(Btn, {
                  variant: "ghost",
                  size: "sm",
                  className: "an-desk-btn" + (props.desktopWidget ? " an-desk-btn-on" : ""),
                  icon: h(DeskIcon, { size: 14 }),
                  onClick: props.onToggleDesktop
                }, props.desktopWidget ? "С рабочего стола" : "На рабочий стол")
              : null,
            h(Btn, {
              variant: "ghost",
              size: "sm",
              className: confirm ? "an-danger-text" : "",
              icon: h(Ic, { name: "IconTrashOutlineRegular", size: 14 }),
              onClick: props.onDelete
            }, confirm ? "Точно удалить?" : "Удалить"),
            h("span", { className: "an-save-state" + saveClass }, saveLabel)
          ),
          error ? h("div", { className: "an-error" }, error) : null,
          props.desktopError ? h("div", { className: "an-error" }, props.desktopError) : null
        ),
        h(MarkdownField, {
          value: draft.body,
          accent: WIDGET_COLOR_VALUES[draft.color] || "",
          placeholder: "Пишите здесь: Markdown, чек-листы, таблицы, код и диаграммы Mermaid — или вставьте виджет.",
          onChange: function (patch) { props.onChange(patch); }
        })
      );
    }

    function WidgetsTab(props) {
      var widgets = props.widgets;
      var upsertWidget = props.upsertWidget;
      var dropWidget = props.dropWidget;
      var queryState = useState("");
      var query = queryState[0];
      var setQuery = queryState[1];
      var selectedState = useState(null);
      var selectedId = selectedState[0];
      var setSelectedId = selectedState[1];
      var draftState = useState(null);
      var draft = draftState[0];
      var setDraft = draftState[1];
      var dirtyState = useState(false);
      var dirty = dirtyState[0];
      var setDirty = dirtyState[1];
      var statusState = useState("");
      var status = statusState[0];
      var setStatus = statusState[1];
      var errorState = useState("");
      var error = errorState[0];
      var setError = errorState[1];
      var confirmState = useState(false);
      var confirm = confirmState[0];
      var setConfirm = confirmState[1];

      var widgetsRef = useRef(widgets);
      widgetsRef.current = widgets;
      var draftRef = useRef(draft);
      draftRef.current = draft;
      var timerRef = useRef(null);

      var visible = useMemo(function () {
        var needle = query.trim().toLowerCase();
        var list = needle
          ? widgets.filter(function (widget) {
              return [widget.title, widget.body, (widget.tags || []).join(" ")].join(" ").toLowerCase().indexOf(needle) >= 0;
            })
          : widgets;
        return sortWidgets(list);
      }, [widgets, query]);

      // Load the editor draft when another widget is selected.
      useEffect(function () {
        if (!selectedId) { setDraft(null); return; }
        var widget = widgetsRef.current.find(function (n) { return n.id === selectedId; });
        if (!widget) return;
        setDraft(cloneWidgetDraft(widget));
        setDirty(false);
        setStatus("");
        setConfirm(false);
        setError("");
      }, [selectedId]);

      // Pick up edits made outside the editor (agent tools, clicks in a desktop
      // widget rewriting the body JSON) while there is nothing unsaved in the draft.
      useEffect(function () {
        if (!draft || dirty || !selectedId || draft.id !== selectedId) return;
        var widget = null;
        for (var i = 0; i < widgets.length; i += 1) if (widgets[i].id === selectedId) { widget = widgets[i]; break; }
        if (!widget) return;
        var next = cloneWidgetDraft(widget);
        if (next.title === draft.title && next.body === draft.body && next.tags === draft.tags && next.pinned === draft.pinned && next.color === draft.color) return;
        setDraft(next);
      }, [widgets, selectedId, dirty]);

      // Keep the selection sane: pick the first widget, forget a deleted one.
      useEffect(function () {
        if (selectedId && !widgets.some(function (n) { return n.id === selectedId; })) {
          setSelectedId(null);
          return;
        }
        if (!selectedId && widgets.length) {
          var sorted = sortWidgets(widgets);
          setSelectedId(sorted[0].id);
        }
      }, [widgets, selectedId]);

      // Debounced autosave.
      useEffect(function () {
        if (!draft || !dirty) return undefined;
        if (timerRef.current) clearTimeout(timerRef.current);
        setStatus("saving");
        timerRef.current = setTimeout(function () {
          var current = draftRef.current;
          if (!current) return;
          post(API_WIDGETS, {
            op: "update",
            id: current.id,
            patch: { title: current.title, body: current.body, tags: current.tags, pinned: current.pinned, color: current.color }
          }).then(function (d) {
            upsertWidget(d.widget);
            setDirty(false);
            setStatus("saved");
            setError("");
          }).catch(function (e) {
            setStatus("error");
            setError(String((e && e.message) || e));
          });
        }, 650);
        return function () { if (timerRef.current) clearTimeout(timerRef.current); };
      }, [draft, dirty]);

      function createWidget() {
        var color = WIDGET_COLORS[Math.floor(Math.random() * WIDGET_COLORS.length)];
        setError("");
        post(API_WIDGETS, { op: "create", input: { title: "Новый виджет", body: "", color: color } }).then(function (d) {
          upsertWidget(d.widget);
          setSelectedId(d.widget.id);
        }).catch(function (e) { setError(String((e && e.message) || e)); });
      }

      function removeWidget() {
        if (!draft) return;
        if (!confirm) { setConfirm(true); return; }
        post(API_WIDGETS, { op: "delete", id: draft.id }).then(function () {
          var id = draft.id;
          dropWidget(id);
          setSelectedId(null);
          setDraft(null);
          setConfirm(false);
        }).catch(function (e) { setError(String((e && e.message) || e)); });
      }

      function updateDraft(patch) {
        setDraft(function (prev) { return prev ? Object.assign({}, prev, patch) : prev; });
        setDirty(true);
        setStatus("");
        setConfirm(false);
      }

      var desktopWidgets = Array.isArray(props.desktop) ? props.desktop : [];
      var desktopWidgetIds = desktopWidgets.filter(function (w) { return w.kind === "widget"; }).map(function (w) { return w.refId; });
      var desktopWidgetPin = draft
        ? (desktopWidgets.find(function (w) { return w.kind === "widget" && w.refId === draft.id; }) || null)
        : null;

      return h("div", { className: "an-widgets" },
        h(WidgetsSidebar, {
          widgets: visible,
          selectedId: selectedId,
          desktopIds: desktopWidgetIds,
          query: query,
          onQuery: setQuery,
          onSelect: setSelectedId,
          onCreate: createWidget
        }),
        draft
          ? h(WidgetEditor, {
              draft: draft,
              dirty: dirty,
              status: status,
              error: error,
              desktopError: props.desktopError || "",
              confirm: confirm,
              desktopWidget: desktopWidgetPin,
              onToggleDesktop: props.toggleDesktop
                ? function () { props.toggleDesktop("widget", draft.id); }
                : null,
              onChange: updateDraft,
              onDelete: removeWidget
            })
          : h("div", { className: "an-placeholder" }, "Выберите виджет слева или создайте новый.")
      );
    }

    // ------------------------------------------------------------------ desktop drawer
    /** Slide-out panel ("шторка") that shows/hides pinned desktop windows (widgets and tasks). */
    function DesktopDrawer(props) {
      if (!props.open) return null;
      var pins = props.pins || [];
      var widgets = props.widgets || [];
      var tasks = props.tasks || [];
      var hidden = !!props.hidden;

      function widgetById(id) {
        for (var i = 0; i < widgets.length; i += 1) if (widgets[i].id === id) return widgets[i];
        return null;
      }
      function taskById(id) {
        for (var i = 0; i < tasks.length; i += 1) if (tasks[i].id === id) return tasks[i];
        return null;
      }

      var shown = 0;
      for (var i = 0; i < pins.length; i += 1) if (!pins[i].hidden) shown += 1;
      var masterSub = hidden
        ? "Скрыто — закреплённые окна не мешают"
        : pins.length
          ? shown + " из " + pins.length + " окон на экране"
          : "Пока ничего не закреплено";

      return h("div", { className: "an-drawer-layer" },
        h("div", { className: "an-drawer-scrim", onClick: props.onClose }),
        h("aside", { className: "an-drawer", role: "dialog", "aria-label": "Рабочий стол" },
          h("div", { className: "an-drawer-head" },
            h("div", { className: "an-drawer-title" },
              h("span", { className: "an-drawer-title-ic" }, h(DeskIcon, { size: 17 })),
              "Рабочий стол"
            ),
            h("button", { type: "button", className: "an-drawer-close", "aria-label": "Закрыть шторку", title: "Закрыть", onClick: props.onClose },
              h("span", { "aria-hidden": "true" }, "✕"))
          ),
          h("div", { className: "an-drawer-master" + (hidden ? " an-drawer-master-off" : "") },
            h("div", { className: "an-drawer-master-text" },
              h("div", { className: "an-drawer-master-title" }, "Показывать на рабочем столе"),
              h("div", { className: "an-drawer-master-sub" }, masterSub)
            ),
            h("button", {
              type: "button",
              role: "switch",
              "aria-checked": hidden ? "false" : "true",
              "aria-label": "Показывать виджеты и задачи на рабочем столе",
              title: hidden ? "Включить виджеты" : "Выключить виджеты",
              className: "an-switch" + (!hidden ? " an-switch-on" : ""),
              onClick: function () { props.onToggleHidden(!hidden); }
            }, h("span", { className: "an-switch-knob" }))
          ),
          props.error ? h("div", { className: "an-error an-desk-error an-drawer-error" }, props.error) : null,
          h("div", { className: "an-drawer-body" },
            pins.length === 0
              ? h("div", { className: "an-drawer-empty" }, "Ничего не закреплено. Откройте виджет или задачу и нажмите «На рабочий стол».")
              : pins.map(function (w) {
                  var isWidget = w.kind === "widget";
                  var item = isWidget ? widgetById(w.refId) : taskById(w.refId);
                  var title = item ? (item.title || item.key || "Без названия") : "Элемент удалён";
                  var sub = isWidget
                    ? (item && item.tags && item.tags.length ? "Виджет · " + item.tags.join(", ") : "Виджет")
                    : (item && item.key ? "Задача · " + item.key : "Задача");
                  var color = isWidget && item ? WIDGET_COLOR_VALUES[item.color] || "" : "";
                  var off = w.hidden === true || hidden;
                  var iconStyle = color
                    ? { background: "color-mix(in srgb," + color + " 16%, transparent)", color: color }
                    : null;
                  return h("div", { key: w.id, className: "an-drawer-item" + (off ? " an-drawer-item-off" : "") },
                    h("span", { className: "an-drawer-item-ic", style: iconStyle },
                      isWidget ? h(DrawerWidgetIcon, { size: 15 }) : h(DrawerTaskIcon, { size: 15 })
                    ),
                    h("div", { className: "an-drawer-item-text" },
                      h("div", { className: "an-drawer-item-title", title: title }, title),
                      h("div", { className: "an-drawer-item-sub" }, sub)
                    ),
                    h("button", {
                      type: "button",
                      className: "an-drawer-item-btn" + (w.hidden ? "" : " an-drawer-item-btn-on"),
                      title: w.hidden ? "Показать виджет" : "Скрыть виджет",
                      "aria-label": w.hidden ? "Показать виджет" : "Скрыть виджет",
                      "aria-pressed": w.hidden ? "false" : "true",
                      onClick: function () { props.onToggleWidget(w); }
                    }, h(EyeIcon, { size: 15, off: w.hidden === true })),
                    h("button", {
                      type: "button",
                      className: "an-drawer-item-btn an-drawer-item-btn-danger",
                      title: "Убрать с рабочего стола",
                      "aria-label": "Убрать с рабочего стола",
                      onClick: function () { props.onRemoveWidget(w); }
                    }, h("span", { "aria-hidden": "true" }, "✕"))
                  );
                })
          ),
          h("div", { className: "an-drawer-foot" },
            "Выключенные окна остаются закреплёнными — включите их снова здесь или кнопкой в виджете и задаче.")
        )
      );
    }

    // ------------------------------------------------------------------ page root
    function WidgetsApp(props) {
      var compact = !!(props && props.compact);
      var tabState = useState(function () {
        try {
          var saved = window.localStorage.getItem("amadeus-notes-tab");
          return saved === "widgets" || saved === "notes" ? "widgets" : "tasks";
        } catch (e) { return "tasks"; }
      });
      var tab = tabState[0];
      var setTab = tabState[1];
      var dataState = useState({ tasks: [], widgets: [], desktop: [], deskHidden: false });
      var data = dataState[0];
      var setData = dataState[1];
      var drawerState = useState(false);
      var drawerOpen = drawerState[0];
      var setDrawerOpen = drawerState[1];
      var loadState = useState("loading");
      var loadStatus = loadState[0];
      var setLoadStatus = loadState[1];
      var errorState = useState("");
      var error = errorState[0];
      var setError = errorState[1];
      var deskErrState = useState("");
      var deskErr = deskErrState[0];
      var setDeskErr = deskErrState[1];

      function refresh() {
        return fetch(API_STATE).then(function (r) { return r.json(); }).then(function (d) {
          if (!d || d.ok === false) throw new Error((d && d.error) || "Нет ответа от плагина");
          setData({ tasks: d.tasks || [], widgets: d.widgets || [], desktop: d.desktop || [], deskHidden: !!d.desktopHidden });
          setLoadStatus("ready");
          setError("");
        }).catch(function (e) {
          setError(String((e && e.message) || e));
          setLoadStatus("error");
        });
      }

      /** Quiet poll: picks up desktop pins/unpins and agent edits without touching the UI state. */
      function pollState() {
        return fetch(API_STATE).then(function (r) { return r.json(); }).then(function (d) {
          if (!d || d.ok === false) return;
          setData(function (prev) {
            return {
              tasks: d.tasks || prev.tasks,
              widgets: d.widgets || prev.widgets,
              desktop: d.desktop || [],
              deskHidden: d.desktopHidden === undefined ? prev.deskHidden : !!d.desktopHidden
            };
          });
        }).catch(function () {});
      }

      useEffect(function () { refresh(); }, []);

      useEffect(function () {
        if (typeof window === "undefined" || !window.setInterval) return undefined;
        var timer = window.setInterval(pollState, 3000);
        return function () { window.clearInterval(timer); };
      }, []);

      function setDesktopList(pins, deskHidden, err) {
        setData(function (prev) {
          return {
            tasks: prev.tasks,
            widgets: prev.widgets,
            desktop: pins || [],
            deskHidden: deskHidden === undefined ? prev.deskHidden : !!deskHidden
          };
        });
        setDeskErr(err || "");
      }

      function toggleDesktop(kind, refId) {
        var existing = null;
        for (var i = 0; i < data.desktop.length; i++) {
          if (data.desktop[i].kind === kind && data.desktop[i].refId === refId) { existing = data.desktop[i]; break; }
        }
        setDeskErr("");
        var body = existing ? { op: "remove", id: existing.id } : { op: "add", kind: kind, refId: refId };
        return post(API_DESKTOP, body).then(function (d) {
          if (!d || d.ok === false) throw new Error((d && d.error) || "Не удалось изменить рабочий стол");
          setDesktopList(d.widgets, d.desktopHidden, d.desktopError || "");
        }).catch(function (e) {
          setDeskErr(String((e && e.message) || e));
        });
      }

      /** Master switch from the desktop drawer: hide or show every pinned widget. */
      function setDeskHidden(nextHidden) {
        setDeskErr("");
        return post(API_DESKTOP, { op: "visibility", hidden: !!nextHidden }).then(function (d) {
          setDesktopList(d.widgets, d.desktopHidden, d.desktopError || "");
        }).catch(function (e) {
          setDeskErr(String((e && e.message) || e));
        });
      }

      function toggleWidgetHidden(widget) {
        setDeskErr("");
        return post(API_DESKTOP, { op: "update", id: widget.id, patch: { hidden: !widget.hidden } }).then(function (d) {
          setDesktopList(d.widgets, d.desktopHidden, d.desktopError || "");
        }).catch(function (e) {
          setDeskErr(String((e && e.message) || e));
        });
      }

      function removeWidget(widget) {
        setDeskErr("");
        return post(API_DESKTOP, { op: "remove", id: widget.id }).then(function (d) {
          setDesktopList(d.widgets, d.desktopHidden, "");
        }).catch(function (e) {
          setDeskErr(String((e && e.message) || e));
        });
      }

      useEffect(function () {
        if (!drawerOpen || typeof window === "undefined" || !window.addEventListener) return undefined;
        function onKey(e) { if (e && e.key === "Escape") setDrawerOpen(false); }
        window.addEventListener("keydown", onKey);
        return function () { window.removeEventListener("keydown", onKey); };
      }, [drawerOpen]);

      function upsertTask(task) {
        setData(function (prev) {
          var exists = prev.tasks.some(function (t) { return t.id === task.id; });
          return {
            tasks: exists ? prev.tasks.map(function (t) { return t.id === task.id ? task : t; }) : prev.tasks.concat([task]),
            widgets: prev.widgets,
            desktop: prev.desktop
          };
        });
      }

      function dropTask(id) {
        setData(function (prev) {
          return {
            tasks: prev.tasks.filter(function (t) { return t.id !== id; }),
            widgets: prev.widgets,
            desktop: prev.desktop.filter(function (w) { return !(w.kind === "task" && w.refId === id); })
          };
        });
      }

      function upsertWidget(widget) {
        setData(function (prev) {
          var exists = prev.widgets.some(function (n) { return n.id === widget.id; });
          return {
            tasks: prev.tasks,
            widgets: exists ? prev.widgets.map(function (n) { return n.id === widget.id ? widget : n; }) : prev.widgets.concat([widget]),
            desktop: prev.desktop
          };
        });
      }

      function dropWidget(id) {
        setData(function (prev) {
          return {
            tasks: prev.tasks,
            widgets: prev.widgets.filter(function (n) { return n.id !== id; }),
            desktop: prev.desktop.filter(function (w) { return !(w.kind === "widget" && w.refId === id); })
          };
        });
      }

      function pickTab(next) {
        setTab(next);
        try { window.localStorage.setItem("amadeus-notes-tab", next); } catch (e) {}
      }

      var tabs = [
        { value: "tasks", label: "Задачи · " + data.tasks.length },
        { value: "widgets", label: "Виджеты · " + data.widgets.length }
      ];

      var deskButton = h("button", {
        type: "button",
        className: "an-desk-toggle" + (drawerOpen ? " an-desk-toggle-on" : "") + (data.deskHidden ? " an-desk-toggle-muted" : ""),
        "aria-label": "Рабочий стол: виджеты и задачи",
        "aria-expanded": drawerOpen ? "true" : "false",
        title: data.deskHidden ? "Виджеты на рабочем столе скрыты" : "Виджеты на рабочем столе",
        onClick: function () { setDrawerOpen(!drawerOpen); }
      },
        h("span", { className: "an-desk-toggle-ic" }, h(DeskIcon, { size: 15 })),
        h("span", { className: "an-desk-toggle-label" }, "Рабочий стол"),
        data.desktop.length ? h("span", { className: "an-desk-toggle-count" }, String(data.desktop.length)) : null
      );

      return h("div", { className: "an-page" },
        compact
          ? h("div", { className: "an-hero-right" },
              h(PageTabs, { items: tabs, value: tab, onChange: pickTab, label: "Разделы" }),
              deskButton)
          : h("div", { className: "an-hero" },
              h("div", { className: "an-hero-icon" },
                prim.IconChecklistOutlineRegular ? h(Ic, { name: "IconChecklistOutlineRegular", size: 22 }) : "✓"),
              h("div", { className: "an-hero-text" },
                h("div", { className: "an-hero-title" }, "Задачи и виджеты"),
                h("div", { className: "an-hero-sub" }, "Канбан-доска в духе Jira и виджеты с разметкой — доступны и агенту через инструменты.")
              ),
              h("div", { className: "an-hero-right" },
                deskButton,
                h("div", { className: "an-hero-tabs" },
                  h(PageTabs, { items: tabs, value: tab, onChange: pickTab, label: "Разделы" })))
            ),
        deskErr && !drawerOpen ? h("div", { className: "an-error an-desk-error" }, deskErr) : null,
        loadStatus === "loading"
          ? h("div", { className: "an-empty" }, "Загрузка…")
          : loadStatus === "error"
            ? h("div", { className: "an-empty" },
                "Не удалось загрузить данные: " + error + " ",
                h("span", { style: { display: "inline-block", marginLeft: "10px", verticalAlign: "middle" } },
                  h(Btn, { variant: "outline", size: "sm", icon: h(Ic, { name: "IconRefreshOutlineRegular", size: 14 }), onClick: refresh }, "Повторить")))
            : tab === "tasks"
              ? h(TasksTab, { tasks: data.tasks, upsertTask: upsertTask, dropTask: dropTask, desktop: data.desktop, toggleDesktop: toggleDesktop })
              : h(WidgetsTab, { widgets: data.widgets, upsertWidget: upsertWidget, dropWidget: dropWidget, desktop: data.desktop, toggleDesktop: toggleDesktop }),
        h(DesktopDrawer, {
          open: drawerOpen,
          onClose: function () { setDrawerOpen(false); },
          pins: data.desktop,
          hidden: data.deskHidden,
          widgets: data.widgets,
          tasks: data.tasks,
          error: deskErr,
          onToggleHidden: setDeskHidden,
          onToggleWidget: toggleWidgetHidden,
          onRemoveWidget: removeWidget
        })
      );
    }

    /** The Plugins page entry: a one-liner on the card and the workspace on its page. */
    function WidgetsPage(props) {
      if (props.view === "summary") {
        return "Канбан-доска задач в стиле Jira (типы, приоритеты, сроки, метки, комментарии, история) и виджеты в Markdown с диаграммами Mermaid и интерактивными блоками; виджеты и задачи можно вынести на рабочий стол Windows.";
      }
      return h(WidgetsApp, { compact: true });
    }

    /** Main-panel page: the same workspace rendered inside the application frame. */
    function WidgetsWorkspace() {
      return h("section", { className: "an-main", "data-amadeus-notes-page": "true" },
        h(WidgetsApp, null)
      );
    }

    /** The sidebar panel-row glyph for the matching `main` panel. */
    function WidgetsPanelIcon(props) {
      if (prim.IconChecklistOutlineRegular) return h(Ic, { name: "IconChecklistOutlineRegular", size: props.size });
      return h("svg", {
        width: props.size || 16,
        height: props.size || 16,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 1.6,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true"
      },
        h("path", { d: "M9 6h11M9 12h11M9 18h11" }),
        h("path", { d: "M4 6l1.2 1.2L7.4 5" }),
        h("path", { d: "M4 12l1.2 1.2L7.4 11" }),
        h("path", { d: "M4 18l1.2 1.2L7.4 17" })
      );
    }

    // ------------------------------------------------------------------ registration
    var inject = ["slots"];

    function apply(ctx) {
      if (typeof document !== "undefined") {
        var staleCss = document.querySelector("style[data-plugin-css=\"amadeus-notes\"]");
        if (staleCss) staleCss.remove();
        var tag = document.createElement("style");
        tag.dataset.pluginCss = "amadeus-notes";
        tag.textContent = CSS;
        document.head.appendChild(tag);
      }
      ctx.slots.inject("plugins.item", function () {
        return ctx.slots.register({
          name: "plugins.item",
          id: PANEL_ID,
          order: 60,
          label: function () { return "Задачи и виджеты"; }
        }, WidgetsPage);
      });
      ctx.slots.inject("sidebar.panellist", function () {
        return ctx.slots.register({
          name: "sidebar.panellist",
          id: PANEL_ID,
          order: 5,
          label: function () { return "Задачи и виджеты"; }
        }, WidgetsPanelIcon);
      });
      ctx.slots.inject("main", function () {
        return ctx.slots.register({
          name: "main",
          key: PANEL_ID
        }, WidgetsWorkspace);
      });
    }

    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  }
});
