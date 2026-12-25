// Global stylesheet injected once by apply(). MUI handles the layout and controls; this
// only covers rendered Markdown, Mermaid, widget cards and the live block editor whose
// markup is produced by the Markdown parser / widgetbox.js.

export const GLOBAL_CSS = [
  ".an-main{box-sizing:border-box;flex:1 1 auto;min-height:0;height:100%;width:100%;overflow-y:auto;padding:22px 32px 56px}",

  // markdown view
  ".an-md{min-height:160px;padding:16px 18px;border-radius:10px;border:1px solid var(--dsw-alias-border-l3,#ffffff29);background:var(--dsw-alias-bg-layer-1,#1b1c20);overflow-y:auto;overflow-wrap:anywhere}",
  ".an-md-modal{min-height:150px;max-height:320px}",
  ".an-md-empty{color:var(--dsw-alias-label-caption,#81858c);font-size:13px;display:flex;align-items:center;justify-content:center}",
  ".an-md-fallback{font-size:14px;line-height:1.65}",
  ".an-md-fallback h1,.an-md-fallback h2,.an-md-fallback h3,.an-md-fallback h4{margin:14px 0 8px;font-weight:650;line-height:1.3;color:var(--dsw-alias-label-primary,#f3f3f6)}",
  ".an-md-fallback h1:first-child,.an-md-fallback h2:first-child,.an-md-fallback h3:first-child,.an-md-fallback h4:first-child,.an-md-fallback p:first-child{margin-top:0}",
  ".an-md-fallback h1{font-size:22px;border-bottom:1px solid var(--dsw-alias-border-l3,#ffffff29);padding-bottom:6px}",
  ".an-md-fallback h2{font-size:18px}",
  ".an-md-fallback h3{font-size:15.5px}",
  ".an-md-fallback h4{font-size:14px}",
  ".an-md-fallback p{margin:0 0 10px}",
  ".an-md-fallback ul,.an-md-fallback ol{margin:0 0 10px;padding-left:22px}",
  ".an-md-fallback li{margin:3px 0}",
  ".an-md-fallback li.an-task{list-style:none;margin-left:-20px;display:flex;gap:8px;align-items:flex-start}",
  ".an-md-fallback .an-check{flex:none;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;margin-top:3px;border-radius:4px;border:1.5px solid var(--dsw-alias-state-business-primary,#4d6bfe);font-size:11px;line-height:1;color:#fff;cursor:pointer}",
  ".an-md-fallback .an-check-done{background:var(--dsw-alias-state-business-primary,#4d6bfe)}",
  ".an-md-fallback li.an-task-done{color:var(--dsw-alias-label-caption,#8a8f9d);text-decoration:line-through}",
  ".an-md-fallback img.an-md-img{max-width:100%;border-radius:8px;display:block;margin:8px 0}",
  ".an-md-fallback blockquote{margin:0 0 10px;padding:6px 12px;border-left:3px solid var(--dsw-alias-state-business-primary,#4d6bfe);border-radius:0 8px 8px 0;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 9%,transparent);color:var(--dsw-alias-label-secondary,#c4c3cd)}",
  ".an-md-fallback blockquote p:last-child{margin-bottom:0}",
  ".an-md-fallback code{padding:1px 5px;border-radius:5px;background:color-mix(in srgb,var(--dsw-alias-label-primary,#fff) 8%,transparent);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.9em}",
  ".an-md-fallback pre{margin:0 0 10px;padding:11px 13px;border-radius:10px;background:color-mix(in srgb,#000 18%,transparent);border:1px solid var(--dsw-alias-border-l3,#ffffff29);overflow-x:auto}",
  ".an-md-fallback pre code{padding:0;background:transparent;font-size:12.5px;line-height:1.55}",
  ".an-md-fallback hr{border:none;border-top:1px solid var(--dsw-alias-border-l3,#ffffff29);margin:14px 0}",
  ".an-md-fallback a{color:var(--dsw-alias-link,#8fa8ff);text-decoration:underline;text-underline-offset:2px}",
  ".an-md-fallback strong{font-weight:700;color:var(--dsw-alias-label-primary,#f3f3f6)}",
  ".an-md-fallback table{width:100%;border-collapse:collapse;margin:0 0 10px;font-size:13px}",
  ".an-md-fallback th,.an-md-fallback td{padding:6px 10px;border:1px solid var(--dsw-alias-border-l3,#ffffff29);text-align:left}",
  ".an-md-fallback th{background:color-mix(in srgb,var(--dsw-alias-label-primary,#fff) 5%,transparent);font-weight:600}",

  // mermaid
  ".an-mermaid{display:flex;justify-content:center;margin:0 0 10px;padding:12px;border-radius:12px;border:1px solid var(--dsw-alias-border-l3,#ffffff29);background:var(--dsw-alias-bg-module-platform,#26272b);overflow-x:auto}",
  ".an-mermaid svg{max-width:100%;height:auto}",
  ".an-mermaid-loading,.an-mermaid-error{display:block;background:transparent;border-style:dashed;text-align:left}",
  ".an-mermaid pre{margin:0;padding:0;border:none;background:transparent}",
  ".an-mermaid-msg{margin-top:6px;font-size:12px;color:var(--dsw-alias-state-error-primary,#ef4444)}",

  // widget cards (widgetbox.js reads the --aw-* palette from this container)
  ".an-widget{--aw-panel:var(--dsw-alias-bg-layer-1,#1b1c21);--aw-ink:var(--dsw-alias-label-primary,#ededf0);--aw-ink2:var(--dsw-alias-label-secondary,#b9b8c2);--aw-muted:var(--dsw-alias-label-caption,#8a8f9d);--aw-line:var(--dsw-alias-border-l3,#ffffff29);--aw-chip:var(--dsw-alias-interactive-bg-hover,#ffffff14);--aw-chip2:color-mix(in srgb,var(--dsw-alias-label-primary,#fff) 14%,transparent);border-radius:12px}",
  ".an-widget-error{padding:11px 13px;border-radius:12px;border:1px dashed color-mix(in srgb,var(--dsw-alias-state-error-primary,#ef4444) 45%,transparent);font-size:12px;color:var(--dsw-alias-state-error-primary,#ef4444)}",
  ".an-widget-msg{font-weight:600;margin-bottom:6px}",
  ".an-widget-error pre{margin:0;padding:8px 10px;border-radius:9px;background:color-mix(in srgb,#000 18%,transparent);color:var(--dsw-alias-label-secondary,#b9b8c2);overflow:auto;font-size:11.5px}",
  ".an-widget-error pre code{padding:0;background:transparent}",

  // live markdown field
  ".an-live-field{display:flex;flex-direction:column;gap:8px;min-width:0;font-size:14px;line-height:1.65}",
  ".an-live-surface{min-height:420px;max-height:640px;overflow-y:auto;padding:10px;border-radius:10px;border:1px solid var(--dsw-alias-border-l3,#ffffff29);background:var(--dsw-alias-bg-base,#151517);overflow-wrap:anywhere}",
  // widget themes (widget.theme): the live surface follows the preset; cards inside get the
  // same theme from widgetbox.js (opts.theme), while a block's own `style` still wins.
  ".an-live-surface.an-theme-minimal{border-color:transparent;background:transparent}",
  ".an-live-surface.an-theme-glass{border-color:color-mix(in srgb,var(--dsw-alias-border-l4,#ffffff33) 70%,transparent);background:color-mix(in srgb,var(--dsw-alias-bg-base,#151517) 68%,transparent);-webkit-backdrop-filter:blur(14px) saturate(1.15);backdrop-filter:blur(14px) saturate(1.15)}",
  ".an-live-surface.an-theme-terminal{border-radius:6px;background:color-mix(in srgb,#0c100e 82%,var(--dsw-alias-bg-base,#151517))}",
  ".an-live-surface.an-theme-neon{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 55%,transparent);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 24%,transparent),0 10px 30px color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 22%,transparent)}",
  ".an-live-block{position:relative;padding:6px 12px;margin:2px 0;border-radius:8px;cursor:text;transition:background .12s,box-shadow .12s}",
  ".an-live-block:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff0d);box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l3,#ffffff29)}",
  ".an-live-block::after{content:\"✎\";position:absolute;right:9px;top:5px;font-size:12px;line-height:1;color:var(--dsw-alias-label-caption,#8a8f9d);opacity:0;transition:opacity .12s;pointer-events:none}",
  ".an-live-block:hover::after{opacity:.85}",
  ".an-live-field .an-live-editing::after{display:none}",
  ".an-live-hint{font-size:11.5px;line-height:16px;color:var(--dsw-alias-label-caption,#8a8f9d);padding:0 2px}",
  ".an-live-field .an-live-block>:first-child{margin-top:0}",
  ".an-live-field .an-live-block>:last-child{margin-bottom:0}",
  ".an-live-field .an-live-block p,.an-live-field .an-live-block h1,.an-live-field .an-live-block h2,.an-live-field .an-live-block h3,.an-live-field .an-live-block h4,.an-live-field .an-live-block ul,.an-live-field .an-live-block ol,.an-live-field .an-live-block blockquote,.an-live-field .an-live-block pre,.an-live-field .an-live-block table,.an-live-field .an-live-block .an-mermaid{margin:0}",
  ".an-live-field .an-live-editing{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 7%,var(--dsw-alias-bg-layer-1,#17181c));box-shadow:inset 2px 0 0 var(--dsw-alias-state-business-primary,#4d6bfe),0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 40%,transparent)}",
  ".an-live-edit{display:block;width:100%;box-sizing:border-box;padding:3px 0;border:none;background:transparent;color:var(--dsw-alias-label-primary,#ededf0);font:inherit;font-size:13px;line-height:1.65;resize:none;overflow:hidden;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;caret-color:var(--dsw-alias-state-business-primary,#4d6bfe)}",
  ".an-live-edit:focus{outline:none}",
  ".an-live-edit::placeholder{color:var(--dsw-alias-label-caption,#8a8f9d)}",
  ".an-live-empty{margin:6px;padding:28px 14px;border:1px dashed var(--dsw-alias-border-l4,#ffffff33);border-radius:12px;color:var(--dsw-alias-label-secondary,#b9b8c2);font-size:13.5px;cursor:text;text-align:center;transition:border-color .12s,background .12s}",
  ".an-live-empty:hover{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 55%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 5%,transparent)}",

  // phones (and narrow DSH windows): tighter page padding, shorter live editor
  "@media (max-width: 599.95px){.an-main{padding:12px 12px calc(36px + env(safe-area-inset-bottom,0px))}.an-live-surface{min-height:220px;max-height:420px}.an-md{min-height:120px;padding:12px 14px}}",

  // thin scrollbars inside the plugin
  ".an-main ::-webkit-scrollbar,.MuiDialog-root ::-webkit-scrollbar,.MuiDrawer-root ::-webkit-scrollbar{width:9px;height:9px}",
  ".an-main ::-webkit-scrollbar-thumb,.MuiDialog-root ::-webkit-scrollbar-thumb,.MuiDrawer-root ::-webkit-scrollbar-thumb{border-radius:999px;background:var(--dsw-alias-scrollbar-bg-l2,#00000029);border:2px solid transparent;background-clip:content-box}",
  ".an-main ::-webkit-scrollbar-thumb:hover,.MuiDialog-root ::-webkit-scrollbar-thumb:hover,.MuiDrawer-root ::-webkit-scrollbar-thumb:hover{background:var(--dsw-alias-scrollbar-hover-l2,#00000040);background-clip:content-box;border:2px solid transparent}",
].join("");
