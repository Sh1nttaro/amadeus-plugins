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
    var NOTE_COLORS = ["violet", "blue", "cyan", "green", "amber", "rose"];
    var NOTE_COLOR_VALUES = { violet: "#8b5cf6", blue: "#3b82f6", cyan: "#06b6d4", green: "#22c55e", amber: "#f59e0b", rose: "#f43f5e" };

    var API_TASKS = "/amadeus-notes/tasks";
    var API_NOTES = "/amadeus-notes/notes";
    var API_STATE = "/amadeus-notes/state";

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

    var MD_LABELS = {
      code: {
        copyLabel: "Копировать",
        copiedLabel: "Скопировано",
        toolbarLabels: { codeLabel: "Код", wrapLabel: "Переносить строки", unwrapLabel: "Без переноса" }
      },
      footnotes: "Сноски"
    };

    function MdView(props) {
      var className = "an-md" + (props.className ? " " + props.className : "");
      if (prim.MarkdownText) {
        return h("div", { className: className }, h(prim.MarkdownText, { text: props.text, labels: MD_LABELS, variant: "body" }));
      }
      return h("div", { className: className + " an-md-fallback" }, renderMarkdown(props.text));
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
      ".an-hero{display:flex;align-items:flex-start;gap:14px;flex-wrap:wrap}",
      ".an-hero-icon{flex:none;display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:14px;color:var(--dsw-alias-state-business-primary,#5b7bff);background:linear-gradient(140deg,color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 24%,transparent),color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 9%,transparent));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 26%,transparent)}",
      ".an-hero-text{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1 1 240px}",
      ".an-hero-title{font-size:20px;font-weight:600;line-height:28px;letter-spacing:-.01em}",
      ".an-hero-sub{font-size:13px;line-height:19px;color:var(--dsw-alias-label-caption,#9a98a3);max-width:640px}",
      ".an-hero-tabs{flex:none;display:flex;align-items:center;padding-top:6px}",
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
      ".an-empty{padding:32px 16px;border:.5px dashed var(--dsw-alias-border-l4,#ffffff26);border-radius:14px;text-align:center;color:var(--dsw-alias-label-caption,#9a98a3);font-size:13px}",
      ".an-error{font-size:12.5px;color:var(--dsw-alias-state-error-primary,#f38f9c)}",
      ".an-tag{display:inline-flex;align-items:center;border-radius:999px;padding:1px 8px;font-size:11px;line-height:17px;font-weight:500;white-space:nowrap;border:.5px solid var(--dsw-alias-border-l4,#ffffff26);color:var(--dsw-alias-label-tertiary,#9a98a3)}",
      // board
      ".an-board{display:flex;gap:12px;align-items:flex-start;overflow-x:auto;padding:2px 2px 10px;margin:0 -2px}",
      ".an-col{flex:0 0 250px;max-width:250px;display:flex;flex-direction:column;gap:10px;padding:12px;border-radius:16px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:var(--dsw-alias-bg-layer-1,#18191d);min-height:156px;transition:border-color .15s,background .15s}",
      ".an-col-over{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 60%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 6%,var(--dsw-alias-bg-layer-1,#18191d))}",
      ".an-col-head{display:flex;align-items:center;gap:8px;padding:2px 2px 2px 4px}",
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
      ".an-card{display:flex;flex-direction:column;gap:7px;padding:11px 12px;border-radius:12px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:var(--dsw-alias-bg-layer-2,#1e1f24);cursor:pointer;transition:transform .14s,border-color .14s,box-shadow .14s}",
      ".an-card:hover{transform:translateY(-1px);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 45%,var(--dsw-alias-border-l3,#ffffff1f));box-shadow:var(--dsw-elevation-soft,0 6px 16px rgba(0,0,0,.25))}",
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
      // notes
      ".an-notes{display:grid;grid-template-columns:276px minmax(0,1fr);gap:14px;align-items:start}",
      ".an-side{display:flex;flex-direction:column;gap:10px;padding:10px;border-radius:16px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:var(--dsw-alias-bg-layer-1,#18191d)}",
      ".an-side-head{display:flex;gap:8px;align-items:center}",
      ".an-side-head .an-searchbox,.an-side-head .an-search{flex:1 1 auto;max-width:none;min-width:0}",
      ".an-side-list{display:flex;flex-direction:column;gap:4px;max-height:620px;overflow-y:auto;padding-right:2px}",
      ".an-note-item{position:relative;display:flex;flex-direction:column;gap:4px;padding:10px 11px 10px 14px;border-radius:11px;border:.5px solid transparent;background:transparent;cursor:pointer;text-align:left;font:inherit;color:inherit;overflow:hidden;transition:background .12s,border-color .12s}",
      ".an-note-item:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff0d)}",
      ".an-note-item-active,.an-note-item-active:hover{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 12%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 34%,transparent)}",
      ".an-note-stripe{position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--dsw-alias-state-business-primary,#4d6bfe)}",
      ".an-note-item-title{display:flex;align-items:center;gap:6px;font-size:13.5px;font-weight:550;line-height:18px;min-width:0}",
      ".an-note-item-title>span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".an-note-item-preview{font-size:12px;line-height:16px;color:var(--dsw-alias-label-caption,#9a98a3);overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}",
      ".an-note-item-meta{font-size:11px;color:var(--dsw-alias-label-caption,#9a98a3);display:flex;gap:6px;align-items:center;flex-wrap:wrap}",
      ".an-pin{display:inline-flex;align-items:center;color:var(--dsw-alias-state-warn-primary,#f59e0b);flex:none}",
      ".an-editor{display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:16px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:var(--dsw-alias-bg-layer-1,#18191d);min-width:0}",
      ".an-editor-head{display:flex;flex-direction:column;gap:8px}",
      ".an-editor-title{width:100%;box-sizing:border-box;padding:4px 2px 10px;border:none;border-bottom:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:transparent;color:var(--dsw-alias-label-primary,#ededf0);font:inherit;font-size:19px;font-weight:600;line-height:26px}",
      ".an-editor-title:focus{outline:none;border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 60%,transparent)}",
      ".an-editor-title::placeholder{color:var(--dsw-alias-label-dimmed,#6f7280)}",
      ".an-editor-meta{display:flex;flex-wrap:wrap;align-items:center;gap:8px}",
      ".an-tags-input{flex:1 1 120px;min-width:90px;height:32px;padding:0 11px;border-radius:var(--dsw-radius-md,9px);border:.5px solid var(--dsw-alias-border-l4,#ffffff26);background:var(--dsw-alias-bg-layer-1,#17181c);color:var(--dsw-alias-label-primary,#ededf0);font:inherit;font-size:12.5px;box-sizing:border-box}",
      ".an-tags-input:focus{outline:none;border-color:var(--dsw-alias-state-business-primary,#4d6bfe)}",
      ".an-tags-input::placeholder{color:var(--dsw-alias-label-dimmed,#6f7280)}",
      ".an-color-dots{display:inline-flex;gap:5px;align-items:center}",
      ".an-color-dot{width:18px;height:18px;border-radius:50%;border:2px solid transparent;padding:0;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)}",
      ".an-color-dot-active{border-color:var(--dsw-alias-label-primary,#ededf0)}",
      ".an-save-state{font-size:11.5px;color:var(--dsw-alias-label-caption,#9a98a3);margin-left:auto}",
      ".an-format-bar{display:flex;flex-wrap:wrap;gap:2px;padding:3px;border-radius:11px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:transparent}",
      ".an-fmt{min-width:30px!important;padding:0 8px!important;color:var(--dsw-alias-label-secondary,#b9b8c2)!important}",
      ".an-fmt:hover{color:var(--dsw-alias-label-primary,#ededf0)!important}",
      ".an-fmt-sep{width:1px;margin:4px 4px;background:var(--dsw-alias-border-l3,#ffffff1f)}",
      ".an-note-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;align-items:stretch}",
      ".an-note-col{display:flex;flex-direction:column;gap:6px;min-width:0}",
      ".an-note-col-label{font-size:11px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:var(--dsw-alias-label-caption,#9a98a3);padding-left:2px}",
      ".an-note-text{width:100%;box-sizing:border-box;min-height:380px;max-height:560px;padding:12px 14px;border-radius:12px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:var(--dsw-alias-bg-layer-1,#17181c);color:var(--dsw-alias-label-primary,#ededf0);font:inherit;font-size:13px;line-height:1.65;resize:vertical;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}",
      ".an-note-text:focus{outline:none;border-color:var(--dsw-alias-state-business-primary,#4d6bfe)}",
      ".an-note-text::placeholder{color:var(--dsw-alias-label-dimmed,#6f7280)}",
      ".an-md{min-height:160px;padding:14px 16px;border-radius:12px;border:.5px solid var(--dsw-alias-border-l3,#ffffff1f);background:var(--dsw-alias-bg-layer-1,#17181c);overflow-y:auto;overflow-wrap:anywhere}",
      ".an-md-note{min-height:380px;max-height:560px}",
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
      ".an-md-fallback .an-check{flex:none;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;margin-top:3px;border-radius:4px;border:1.5px solid var(--dsw-alias-state-business-primary,#4d6bfe);font-size:11px;line-height:1;color:#fff}",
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
      "@media (max-width:1180px){.an-note-grid{grid-template-columns:minmax(0,1fr)}}",
      "@media (max-width:900px){.an-notes{grid-template-columns:minmax(0,1fr)}.an-side-list{max-height:240px}}"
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

    function formatFieldValue(field, value) {
      if (field === "status") return STATUS_LABELS[value] || value;
      if (field === "type") return TYPE_LABELS[value] || value;
      if (field === "priority") return PRIORITY_LABELS[value] || value;
      if (field === "labels") return (value || []).join(", ") || "—";
      if (field === "description") return "изменено";
      if (field === "due") return value || "—";
      return value || "—";
    }

    function sortNotes(notes) {
      return notes.slice().sort(function (a, b) {
        if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
        return String(b.updated || "").localeCompare(String(a.updated || ""));
      });
    }

    function colorOf(note) {
      return NOTE_COLOR_VALUES[note.color] || "#8b7cf6";
    }

    // ------------------------------------------------------------------ markdown
    function renderInline(text) {
      var out = [];
      var source = String(text || "");
      var re = /`([^`\n]+)`|\*\*([^*\n]+)\*\*|__([^_\n]+)__|~~([^~\n]+)~~|\*([^*\n]+)\*|_([^_\n]+)_|\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g;
      var last = 0;
      var m;
      var n = 0;
      while ((m = re.exec(source)) !== null) {
        if (m.index > last) out.push(source.slice(last, m.index));
        n += 1;
        if (m[1] !== undefined) out.push(h("code", { key: "i" + n }, m[1]));
        else if (m[2] !== undefined) out.push(h("strong", { key: "i" + n }, renderInline(m[2])));
        else if (m[3] !== undefined) out.push(h("strong", { key: "i" + n }, renderInline(m[3])));
        else if (m[4] !== undefined) out.push(h("del", { key: "i" + n }, renderInline(m[4])));
        else if (m[5] !== undefined) out.push(h("em", { key: "i" + n }, renderInline(m[5])));
        else if (m[6] !== undefined) out.push(h("em", { key: "i" + n }, renderInline(m[6])));
        else if (m[7] !== undefined) out.push(h("a", { key: "i" + n, href: m[8], target: "_blank", rel: "noreferrer noopener" }, m[7]));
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

    function renderMarkdown(source) {
      var text = String(source || "").replace(/\r\n/g, "\n");
      var lines = text.split("\n");
      var blocks = [];
      var i = 0;
      var k = 0;
      var tableSeparator = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

      while (i < lines.length) {
        var line = lines[i];
        var trimmed = line.trim();

        if (!trimmed) { i += 1; continue; }

        // fenced code
        if (/^```/.test(trimmed)) {
          var codeLines = [];
          i += 1;
          while (i < lines.length && !/^```/.test(lines[i].trim())) { codeLines.push(lines[i]); i += 1; }
          i += 1;
          k += 1;
          blocks.push(h("pre", { key: "b" + k }, h("code", null, codeLines.join("\n"))));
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
          blocks.push(h("blockquote", { key: "b" + k }, renderMarkdown(quoteLines.join("\n"))));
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
          blocks.push(h("ul", { key: "b" + k }, items.map(function (item, index) {
            var tm = item.match(/^\[([ xX])\]\s+(.*)$/);
            if (tm) {
              var done = tm[1].toLowerCase() === "x";
              return h("li", { key: index, className: "an-task" + (done ? " an-task-done" : "") },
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

    function TaskCard(props) {
      var task = props.task;
      var overdue = task.due && task.status !== "done" && task.due < todayStr();
      return h("div", {
        className: "an-card",
        draggable: true,
        onClick: function () { props.onOpen(task); },
        onDragStart: function (e) { e.dataTransfer.setData("text/plain", task.id); e.dataTransfer.effectAllowed = "move"; }
      },
        h("div", { className: "an-card-top" },
          h(TypeTag, { type: task.type }),
          h("span", { className: "an-key" }, task.key),
          h("span", { className: "an-flex" }),
          h(PriorityTag, { priority: task.priority })
        ),
        h("div", { className: "an-card-title" }, task.title),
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
          var id = e.dataTransfer.getData("text/plain");
          if (id) props.onMove(id, status);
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
                return h(TaskCard, { key: task.id, task: task, onOpen: props.onOpen });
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
      return h("div", { className: "an-table-wrap" },
        h("table", { className: "an-table" },
          h("thead", null, h("tr", null,
            ["Ключ", "Тип", "Название", "Статус", "Приоритет", "Срок", "Метки", "Обновлено"].map(function (label) {
              return h("th", { key: label }, label);
            })
          )),
          h("tbody", null, props.tasks.map(function (task) {
            var overdue = task.due && task.status !== "done" && task.due < today;
            return h("tr", { key: task.id, onClick: function () { props.onOpen(task); } },
              h("td", { className: "an-key" }, task.key),
              h("td", null, h(TypeTag, { type: task.type })),
              h("td", { className: "an-table-title", title: task.title }, task.title),
              h("td", null, h(StatusTag, { status: task.status })),
              h("td", null, h(PriorityTag, { priority: task.priority })),
              h("td", { className: overdue ? "an-overdue" : "an-muted" }, task.due || "—"),
              h("td", null, h("span", { className: "an-chips" }, (task.labels || []).slice(0, 3).map(function (label, index) {
                return h(Tag, { key: index, tone: "neutral" }, label);
              }))),
              h("td", { className: "an-muted" }, fmtDateTime(task.updated))
            );
          }))
        )
      );
    }

    function TaskModal(props) {
      var editing = props.task || null;
      var initial = editing || {
        title: "", description: "", type: "task", status: props.defaultStatus || "todo",
        priority: "medium", labels: [], due: "", assignee: ""
      };
      var draftState = useState(function () {
        return {
          title: initial.title || "",
          description: initial.description || "",
          type: initial.type || "task",
          status: initial.status || "todo",
          priority: initial.priority || "medium",
          labels: (initial.labels || []).join(", "),
          due: initial.due || "",
          assignee: initial.assignee || ""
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

      function save() {
        if (!draft.title.trim()) { setError("Введите название задачи."); return; }
        var payload = {
          title: draft.title.trim(),
          description: draft.description,
          type: draft.type,
          status: draft.status,
          priority: draft.priority,
          labels: draft.labels,
          due: draft.due,
          assignee: draft.assignee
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

      function addComment() {
        var text = comment.trim();
        if (!text || !editing) return;
        setBusy(true);
        setError("");
        post(API_TASKS, { op: "comment", id: editing.id, text: text })
          .then(function (d) { props.onSaved(d.task); setComment(""); setBusy(false); })
          .catch(function (e) { setError(String((e && e.message) || e)); setBusy(false); });
      }

      var history = editing && Array.isArray(editing.history) ? editing.history : [];

      var title = editing
        ? (TYPE_ICONS[editing.type] || TYPE_ICONS.task) + " " + editing.key + " · Редактирование"
        : "Новая задача";
      var footer = h(react.Fragment, null,
        editing
          ? h(Btn, { variant: "ghost", className: "an-danger-text", disabled: busy, onClick: remove }, confirm ? "Точно удалить?" : "Удалить")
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
                          : (entry.label || entry.field) + ": " + formatFieldValue(entry.field, entry.from) + " → " + formatFieldValue(entry.field, entry.to);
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
      var modalState = useState(null);
      var modal = modalState[0];
      var setModal = modalState[1];
      var errorState = useState("");
      var error = errorState[0];
      var setError = errorState[1];

      var labels = useMemo(function () {
        var seen = {};
        tasks.forEach(function (task) { (task.labels || []).forEach(function (label) { seen[label] = true; }); });
        return Object.keys(seen).sort();
      }, [tasks]);

      var filtered = useMemo(function () {
        var needle = query.trim().toLowerCase();
        return tasks.filter(function (task) {
          if (filterType && task.type !== filterType) return false;
          if (filterPriority && task.priority !== filterPriority) return false;
          if (filterLabel && !(task.labels || []).some(function (l) { return l === filterLabel; })) return false;
          if (!needle) return true;
          var haystack = [task.key, task.title, task.description, (task.labels || []).join(" "), task.assignee].join(" ").toLowerCase();
          return haystack.indexOf(needle) >= 0;
        });
      }, [tasks, query, filterType, filterPriority, filterLabel]);

      function createTask(input) {
        return post(API_TASKS, { op: "create", input: input }).then(function (d) {
          upsertTask(d.task);
          return d.task;
        });
      }

      function patchTask(id, patch) {
        return post(API_TASKS, { op: "update", id: id, patch: patch }).then(function (d) {
          upsertTask(d.task);
          return d.task;
        });
      }

      function moveTask(id, status) {
        var task = tasks.find(function (t) { return t.id === id; });
        if (!task || task.status === status) return;
        var maxOrder = 0;
        tasks.forEach(function (t) { if (t.status === status && (t.order || 0) > maxOrder) maxOrder = t.order || 0; });
        setError("");
        patchTask(id, { status: status, order: maxOrder + 1 }).catch(function (e) { setError(String((e && e.message) || e)); });
      }

      function quickAdd(title, status) {
        setError("");
        createTask({ title: title, status: status }).catch(function (e) { setError(String((e && e.message) || e)); });
      }

      function openTask(task) { setModal({ mode: "edit", task: task }); }
      function openCreate(status) { setModal({ mode: "create", defaultStatus: status || "todo" }); }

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
        error ? h("div", { className: "an-error" }, error) : null,
        tasks.length === 0
          ? h("div", { className: "an-empty" }, "Задач пока нет. Создайте первую — или попросите агента добавить задачи.")
          : view === "board"
            ? h("div", { className: "an-board" }, STATUSES.map(function (status) {
                var columnTasks = filtered.filter(function (task) { return task.status === status; })
                  .sort(function (a, b) {
                    var byOrder = (a.order || 0) - (b.order || 0);
                    return byOrder !== 0 ? byOrder : String(a.created || "").localeCompare(String(b.created || ""));
                  });
                return h(BoardColumn, {
                  key: status,
                  status: status,
                  tasks: columnTasks,
                  onOpen: openTask,
                  onMove: moveTask,
                  onQuickAdd: quickAdd,
                  onOpenCreate: openCreate
                });
              }))
            : filtered.length
              ? h(TaskTable, { tasks: filtered, onOpen: openTask })
              : h("div", { className: "an-empty" }, "Ничего не найдено."),
        modal
          ? h(TaskModal, {
              task: modal.mode === "edit" ? (tasks.find(function (t) { return t.id === modal.task.id; }) || modal.task) : null,
              defaultStatus: modal.defaultStatus || "todo",
              onSaved: upsertTask,
              onDeleted: dropTask,
              onClose: function () { setModal(null); }
            })
          : null
      );
    }

    // ------------------------------------------------------------------ notes
    function cloneNoteDraft(note) {
      return {
        id: note.id,
        title: note.title || "",
        body: note.body || "",
        tags: (note.tags || []).join(", "),
        pinned: note.pinned === true,
        color: note.color || ""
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

    function NotesSidebar(props) {
      var notes = props.notes;
      var selectedId = props.selectedId;
      return h("div", { className: "an-side" },
        h("div", { className: "an-side-head" },
          h(SearchBox, { placeholder: "Поиск заметок…", value: props.query, onChange: function (e) { props.onQuery(e.target.value); } }),
          h(Tip, { label: "Новая заметка" },
            h(Btn, {
              variant: "primary",
              size: "sm",
              "aria-label": "Новая заметка",
              icon: h(Ic, { name: "IconPlusOutlineRegular", size: 14 }),
              onClick: props.onCreate
            })
          )
        ),
        notes.length
          ? h("div", { className: "an-side-list" }, notes.map(function (note) {
              var preview = String(note.body || "").replace(/[#>*`_~|\-]/g, " ").replace(/\s+/g, " ").trim();
              return h("button", {
                key: note.id,
                type: "button",
                className: "an-note-item" + (note.id === selectedId ? " an-note-item-active" : ""),
                onClick: function () { props.onSelect(note.id); }
              },
                note.color ? h("span", { className: "an-note-stripe", style: { background: colorOf(note) } }) : null,
                h("span", { className: "an-note-item-title" },
                  note.pinned ? h("span", { className: "an-pin", title: "Закреплено" }, prim.IconPinFillRegular ? h(Ic, { name: "IconPinFillRegular", size: 12 }) : "★") : null,
                  h("span", null, note.title || "Без названия")
                ),
                h("span", { className: "an-note-item-preview" }, preview || "Пустая заметка"),
                h("span", { className: "an-note-item-meta" },
                  fmtShortDate(note.updated),
                  (note.tags || []).slice(0, 2).map(function (tag, index) {
                    return h(Tag, { key: index, tone: "neutral" }, tag);
                  })
                )
              );
            }))
          : h("div", { className: "an-empty" }, "Заметок пока нет.")
      );
    }

    function NoteEditor(props) {
      var draft = props.draft;
      var dirty = props.dirty;
      var status = props.status;
      var error = props.error;
      var confirm = props.confirm;
      var textareaRef = useRef(null);

      function format(kind) {
        var ta = textareaRef.current;
        var value = draft.body || "";
        var start = ta ? ta.selectionStart : value.length;
        var end = ta ? ta.selectionEnd : value.length;
        var result;
        if (kind === "bold") result = wrapSelection(value, start, end, "**", "**", "жирный текст");
        else if (kind === "italic") result = wrapSelection(value, start, end, "*", "*", "курсив");
        else if (kind === "strike") result = wrapSelection(value, start, end, "~~", "~~", "зачёркнутый");
        else if (kind === "code") result = wrapSelection(value, start, end, "`", "`", "код");
        else if (kind === "link") result = wrapSelection(value, start, end, "[", "](https://)", "ссылка");
        else if (kind === "h2") result = prefixLines(value, start, end, "## ");
        else if (kind === "ul") result = prefixLines(value, start, end, "- ");
        else if (kind === "task") result = prefixLines(value, start, end, "- [ ] ");
        else if (kind === "quote") result = prefixLines(value, start, end, "> ");
        else if (kind === "pre") result = insertBlock(value, start, end, "```\n" + (value.slice(start, end) || "код") + "\n```");
        else if (kind === "table") result = insertBlock(value, start, end, "| Заголовок | Заголовок |\n| --- | --- |\n|  |  |");
        else if (kind === "hr") result = insertBlock(value, start, end, "---");
        else return;
        props.onChange({ body: result.text });
        window.requestAnimationFrame(function () {
          var node = textareaRef.current;
          if (!node) return;
          node.focus();
          try { node.setSelectionRange(result.selStart, result.selEnd); } catch (e) {}
        });
      }

      var saveLabel = status === "saving" ? "Сохранение…" : status === "saved" ? "Сохранено" : status === "error" ? "Ошибка сохранения" : dirty ? "Есть изменения" : "";

      var formatItems = [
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
        { kind: "link", label: "🔗", title: "Ссылка" },
        { kind: "table", label: "▦", title: "Таблица" },
        { kind: "hr", label: "―", title: "Разделитель" }
      ];

      return h("div", { className: "an-editor" },
        h("div", { className: "an-editor-head" },
          h("input", {
            className: "an-editor-title",
            value: draft.title,
            placeholder: "Заголовок заметки",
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
              NOTE_COLORS.map(function (color) {
                return h("button", {
                  key: color,
                  type: "button",
                  className: "an-color-dot" + (draft.color === color ? " an-color-dot-active" : ""),
                  title: color,
                  style: { background: NOTE_COLOR_VALUES[color] },
                  onClick: function () { props.onChange({ color: color }); }
                });
              })
            ),
            h(Btn, {
              variant: "ghost",
              size: "sm",
              icon: h(Ic, { name: draft.pinned ? "IconPinFillRegular" : "IconPinOutlineRegular", size: 14 }),
              onClick: function () { props.onChange({ pinned: !draft.pinned }); }
            }, draft.pinned ? "Закреплена" : "Закрепить"),
            h(Btn, {
              variant: "ghost",
              size: "sm",
              className: confirm ? "an-danger-text" : "",
              icon: h(Ic, { name: "IconTrashOutlineRegular", size: 14 }),
              onClick: props.onDelete
            }, confirm ? "Точно удалить?" : "Удалить"),
            h("span", { className: "an-save-state" }, saveLabel)
          ),
          error ? h("div", { className: "an-error" }, error) : null
        ),
        h("div", { className: "an-format-bar" },
          formatItems.map(function (item, index) {
            if (item.sep) return h("span", { key: "sep" + index, className: "an-fmt-sep" });
            return h(Tip, { key: item.kind, label: item.title },
              h(Btn, {
                variant: "ghost",
                size: "sm",
                className: "an-fmt",
                onClick: function () { format(item.kind); }
              }, item.label)
            );
          })
        ),
        h("div", { className: "an-note-grid" },
          h("div", { className: "an-note-col" },
            h("span", { className: "an-note-col-label" }, "Markdown"),
            h("textarea", {
              ref: textareaRef,
              className: "an-note-text",
              value: draft.body,
              placeholder: "Пишите здесь. Поддерживаются заголовки, списки, цитаты, код и таблицы.",
              onChange: function (e) { props.onChange({ body: e.target.value }); }
            })
          ),
          h("div", { className: "an-note-col" },
            h("span", { className: "an-note-col-label" }, "Предпросмотр"),
            draft.body && draft.body.trim()
              ? h(MdView, { text: draft.body, className: "an-md-note" })
              : h("div", { className: "an-md an-md-note an-md-empty" }, "Предпросмотр появится здесь.")
          )
        )
      );
    }

    function NotesTab(props) {
      var notes = props.notes;
      var upsertNote = props.upsertNote;
      var dropNote = props.dropNote;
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

      var notesRef = useRef(notes);
      notesRef.current = notes;
      var draftRef = useRef(draft);
      draftRef.current = draft;
      var timerRef = useRef(null);

      var visible = useMemo(function () {
        var needle = query.trim().toLowerCase();
        var list = needle
          ? notes.filter(function (note) {
              return [note.title, note.body, (note.tags || []).join(" ")].join(" ").toLowerCase().indexOf(needle) >= 0;
            })
          : notes;
        return sortNotes(list);
      }, [notes, query]);

      // Load the editor draft when another note is selected.
      useEffect(function () {
        if (!selectedId) { setDraft(null); return; }
        var note = notesRef.current.find(function (n) { return n.id === selectedId; });
        if (!note) return;
        setDraft(cloneNoteDraft(note));
        setDirty(false);
        setStatus("");
        setConfirm(false);
        setError("");
      }, [selectedId]);

      // Keep the selection sane: pick the first note, forget a deleted one.
      useEffect(function () {
        if (selectedId && !notes.some(function (n) { return n.id === selectedId; })) {
          setSelectedId(null);
          return;
        }
        if (!selectedId && notes.length) {
          var sorted = sortNotes(notes);
          setSelectedId(sorted[0].id);
        }
      }, [notes, selectedId]);

      // Debounced autosave.
      useEffect(function () {
        if (!draft || !dirty) return undefined;
        if (timerRef.current) clearTimeout(timerRef.current);
        setStatus("saving");
        timerRef.current = setTimeout(function () {
          var current = draftRef.current;
          if (!current) return;
          post(API_NOTES, {
            op: "update",
            id: current.id,
            patch: { title: current.title, body: current.body, tags: current.tags, pinned: current.pinned, color: current.color }
          }).then(function (d) {
            upsertNote(d.note);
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

      function createNote() {
        var color = NOTE_COLORS[Math.floor(Math.random() * NOTE_COLORS.length)];
        setError("");
        post(API_NOTES, { op: "create", input: { title: "Новая заметка", body: "", color: color } }).then(function (d) {
          upsertNote(d.note);
          setSelectedId(d.note.id);
        }).catch(function (e) { setError(String((e && e.message) || e)); });
      }

      function removeNote() {
        if (!draft) return;
        if (!confirm) { setConfirm(true); return; }
        post(API_NOTES, { op: "delete", id: draft.id }).then(function () {
          var id = draft.id;
          dropNote(id);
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

      return h("div", { className: "an-notes" },
        h(NotesSidebar, {
          notes: visible,
          selectedId: selectedId,
          query: query,
          onQuery: setQuery,
          onSelect: setSelectedId,
          onCreate: createNote
        }),
        draft
          ? h(NoteEditor, {
              draft: draft,
              dirty: dirty,
              status: status,
              error: error,
              confirm: confirm,
              onChange: updateDraft,
              onDelete: removeNote
            })
          : h("div", { className: "an-placeholder" }, "Выберите заметку слева или создайте новую.")
      );
    }

    // ------------------------------------------------------------------ page root
    function NotesApp(props) {
      var compact = !!(props && props.compact);
      var tabState = useState(function () {
        try { return window.localStorage.getItem("amadeus-notes-tab") === "notes" ? "notes" : "tasks"; }
        catch (e) { return "tasks"; }
      });
      var tab = tabState[0];
      var setTab = tabState[1];
      var dataState = useState({ tasks: [], notes: [] });
      var data = dataState[0];
      var setData = dataState[1];
      var loadState = useState("loading");
      var loadStatus = loadState[0];
      var setLoadStatus = loadState[1];
      var errorState = useState("");
      var error = errorState[0];
      var setError = errorState[1];

      function refresh() {
        return fetch(API_STATE).then(function (r) { return r.json(); }).then(function (d) {
          if (!d || d.ok === false) throw new Error((d && d.error) || "Нет ответа от плагина");
          setData({ tasks: d.tasks || [], notes: d.notes || [] });
          setLoadStatus("ready");
          setError("");
        }).catch(function (e) {
          setError(String((e && e.message) || e));
          setLoadStatus("error");
        });
      }

      useEffect(function () { refresh(); }, []);

      function upsertTask(task) {
        setData(function (prev) {
          var exists = prev.tasks.some(function (t) { return t.id === task.id; });
          return {
            tasks: exists ? prev.tasks.map(function (t) { return t.id === task.id ? task : t; }) : prev.tasks.concat([task]),
            notes: prev.notes
          };
        });
      }

      function dropTask(id) {
        setData(function (prev) {
          return { tasks: prev.tasks.filter(function (t) { return t.id !== id; }), notes: prev.notes };
        });
      }

      function upsertNote(note) {
        setData(function (prev) {
          var exists = prev.notes.some(function (n) { return n.id === note.id; });
          return {
            tasks: prev.tasks,
            notes: exists ? prev.notes.map(function (n) { return n.id === note.id ? note : n; }) : prev.notes.concat([note])
          };
        });
      }

      function dropNote(id) {
        setData(function (prev) {
          return { tasks: prev.tasks, notes: prev.notes.filter(function (n) { return n.id !== id; }) };
        });
      }

      function pickTab(next) {
        setTab(next);
        try { window.localStorage.setItem("amadeus-notes-tab", next); } catch (e) {}
      }

      var tabs = [
        { value: "tasks", label: "Задачи · " + data.tasks.length },
        { value: "notes", label: "Заметки · " + data.notes.length }
      ];

      return h("div", { className: "an-page" },
        compact
          ? h("div", { className: "an-hero-tabs" },
              h(PageTabs, { items: tabs, value: tab, onChange: pickTab, label: "Разделы" }))
          : h("div", { className: "an-hero" },
              h("div", { className: "an-hero-icon" },
                prim.IconChecklistOutlineRegular ? h(Ic, { name: "IconChecklistOutlineRegular", size: 22 }) : "✓"),
              h("div", { className: "an-hero-text" },
                h("div", { className: "an-hero-title" }, "Задачи и заметки"),
                h("div", { className: "an-hero-sub" }, "Канбан-доска в духе Jira и заметки с разметкой — доступны и агенту через инструменты.")
              ),
              h("div", { className: "an-hero-tabs" },
                h(PageTabs, { items: tabs, value: tab, onChange: pickTab, label: "Разделы" }))
            ),
        loadStatus === "loading"
          ? h("div", { className: "an-empty" }, "Загрузка…")
          : loadStatus === "error"
            ? h("div", { className: "an-empty" },
                "Не удалось загрузить данные: " + error + " ",
                h("span", { style: { display: "inline-block", marginLeft: "10px", verticalAlign: "middle" } },
                  h(Btn, { variant: "outline", size: "sm", icon: h(Ic, { name: "IconRefreshOutlineRegular", size: 14 }), onClick: refresh }, "Повторить")))
            : tab === "tasks"
              ? h(TasksTab, { tasks: data.tasks, upsertTask: upsertTask, dropTask: dropTask })
              : h(NotesTab, { notes: data.notes, upsertNote: upsertNote, dropNote: dropNote })
      );
    }

    /** The Plugins page entry: a one-liner on the card and the workspace on its page. */
    function NotesPage(props) {
      if (props.view === "summary") {
        return "Канбан-доска задач в стиле Jira (типы, приоритеты, сроки, метки, комментарии, история) и заметки с Markdown-разметкой и предпросмотром.";
      }
      return h(NotesApp, { compact: true });
    }

    /** Main-panel page: the same workspace rendered inside the application frame. */
    function NotesWorkspace() {
      return h("section", { className: "an-main", "data-amadeus-notes-page": "true" },
        h(NotesApp, null)
      );
    }

    /** The sidebar panel-row glyph for the matching `main` panel. */
    function NotesPanelIcon(props) {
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
          label: function () { return "Задачи и заметки"; }
        }, NotesPage);
      });
      ctx.slots.inject("sidebar.panellist", function () {
        return ctx.slots.register({
          name: "sidebar.panellist",
          id: PANEL_ID,
          order: 5,
          label: function () { return "Задачи и заметки"; }
        }, NotesPanelIcon);
      });
      ctx.slots.inject("main", function () {
        return ctx.slots.register({
          name: "main",
          key: PANEL_ID
        }, NotesWorkspace);
      });
    }

    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  }
});
