// Entry point of the client bundle. esbuild wraps this module into
// window.__ModuleLoader__.load({ id: "amadeus-notes", factory }).
import { GLOBAL_CSS } from "./styles.js";
import { PANEL_ID } from "./constants.js";
import { WidgetsPage, WidgetsPanelIcon, WidgetsWorkspace } from "./App.jsx";

export const inject = ["slots"];

export function apply(ctx) {
  if (typeof document !== "undefined") {
    const staleCss = document.querySelector('style[data-plugin-css="amadeus-notes"]');
    if (staleCss) staleCss.remove();
    const tag = document.createElement("style");
    tag.dataset.pluginCss = "amadeus-notes";
    tag.textContent = GLOBAL_CSS;
    document.head.appendChild(tag);
  }
  ctx.slots.inject("plugins.item", () => ctx.slots.register({
    name: "plugins.item",
    id: PANEL_ID,
    order: 60,
    label: () => "Задачи и виджеты",
  }, WidgetsPage));
  ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
    name: "sidebar.panellist",
    id: PANEL_ID,
    order: 5,
    label: () => "Задачи и виджеты",
  }, WidgetsPanelIcon));
  ctx.slots.inject("main", () => ctx.slots.register({
    name: "main",
    key: PANEL_ID,
  }, WidgetsWorkspace));
}
