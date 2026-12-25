// Pure helpers: dates, sorting, checklist and relation math. No React, no DOM.
import {
  STATUSES, STATUS_LABELS, TYPE_LABELS, PRIORITY_LABELS, PRIORITY_SIGNS,
  PRIORITY_RANK, STATUS_RANK, TYPE_RANK, WIDGET_COLOR_VALUES,
} from "./constants.js";

export function pad2(n) { return n < 10 ? "0" + n : String(n); }

export function todayStr() {
  const d = new Date();
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
}

export function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  return pad2(d.getDate()) + "." + pad2(d.getMonth() + 1) + "." + d.getFullYear();
}

export function fmtDateTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  return pad2(d.getDate()) + "." + pad2(d.getMonth() + 1) + "." + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
}

export function fmtShortDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  return pad2(d.getDate()) + " " + ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"][d.getMonth()];
}

export function initials(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  return (parts[0].charAt(0) + (parts[1] ? parts[1].charAt(0) : "")).toUpperCase();
}

export function formatFieldValue(field, value, tasks) {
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

export function sortWidgets(widgets) {
  return widgets.slice().sort((a, b) => {
    if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
    return String(b.updated || "").localeCompare(String(a.updated || ""));
  });
}

export function colorOf(widget) {
  return WIDGET_COLOR_VALUES[widget.color] || "#8b7cf6";
}

export function hasWidgetBlock(body) {
  return /^```\s*widget\b/im.test(String(body || ""));
}

export function pluralWidgets(count) {
  const n = Math.abs(count) % 100;
  const last = n % 10;
  if (n > 10 && n < 20) return count + " виджетов";
  if (last === 1) return count + " виджет";
  if (last >= 2 && last <= 4) return count + " виджета";
  return count + " виджетов";
}

/** One-line preview for the widgets list: code blocks are dropped, ```widget blocks are counted. */
export function widgetPreview(body) {
  const source = String(body || "");
  const blocks = source.match(/^```\s*widget\b[^\n]*$/gim);
  const text = source
    .replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm, " ")
    .replace(/[#>*`_~|\-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (blocks && blocks.length) {
    const label = pluralWidgets(blocks.length);
    return text ? label + " · " + text : label;
  }
  return text;
}

export function addDaysStr(dateStr, days) {
  const parts = String(dateStr).split("-");
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  d.setDate(d.getDate() + days);
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
}

export function taskChecklist(task) {
  return task && Array.isArray(task.checklist) ? task.checklist : [];
}

export function checklistCounts(task) {
  const list = taskChecklist(task);
  let done = 0;
  list.forEach((item) => { if (item && item.done) done += 1; });
  return { done, total: list.length, list };
}

export function taskKeyOf(tasks, id) {
  if (!id) return "";
  const list = tasks || [];
  for (let i = 0; i < list.length; i += 1) {
    if (list[i].id === id) return list[i].key || list[i].id;
  }
  return String(id).slice(0, 8);
}

export function taskRefsText(tasks, ids) {
  return (ids || []).map((id) => taskKeyOf(tasks, id)).join(", ");
}

export function taskRelationInfo(task, tasks) {
  const list = tasks || [];
  const byId = {};
  list.forEach((t) => { byId[t.id] = t; });
  const parent = task && task.parent && byId[task.parent] ? (byId[task.parent].key || byId[task.parent].id) : "";
  const deps = ((task && task.dependsOn) || []).map((id) => {
    const t = byId[id];
    return { id, key: t ? (t.key || t.id) : String(id).slice(0, 8), done: !!t && t.status === "done" };
  });
  const blocks = [];
  if (task) {
    list.forEach((t) => {
      if (t.id !== task.id && (t.dependsOn || []).indexOf(task.id) >= 0) blocks.push(t.key || t.id);
    });
  }
  return { parent, deps, blocks, blocked: deps.some((d) => !d.done) };
}

export function draftBlockers(draft, tasks) {
  const byId = {};
  (tasks || []).forEach((t) => { byId[t.id] = t; });
  return (draft.dependsOn || []).map((id) => byId[id])
    .filter((t) => t && t.status !== "done")
    .map((t) => t.key || t.id);
}

export function manualColumnCompare(a, b) {
  const byOrder = (a.order || 0) - (b.order || 0);
  return byOrder !== 0 ? byOrder : String(a.created || "").localeCompare(String(b.created || ""));
}

export function sortColumnTasks(list, mode) {
  const copy = list.slice();
  if (mode === "priority") {
    copy.sort((a, b) => {
      const diff = (PRIORITY_RANK[b.priority] || 3) - (PRIORITY_RANK[a.priority] || 3);
      return diff !== 0 ? diff : manualColumnCompare(a, b);
    });
  } else if (mode === "due") {
    copy.sort((a, b) => {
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

export function listSortValue(task, key) {
  if (key === "key") {
    const m = String(task.key || "").match(/(\d+)/);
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

export function sortListTasks(list, sort) {
  const key = (sort && sort.key) || "order";
  const dir = sort && sort.dir === "desc" ? -1 : 1;
  return list.slice().sort((a, b) => {
    const va = listSortValue(a, key);
    const vb = listSortValue(b, key);
    let diff = 0;
    if (typeof va === "number" && typeof vb === "number") diff = va - vb;
    else diff = String(va).localeCompare(String(vb), "ru");
    if (diff !== 0) return diff * dir;
    return manualColumnCompare(a, b);
  });
}

/** Human label for the status of a task (fallback to the raw value). */
export function statusLabel(status) {
  return STATUS_LABELS[status] || status || "";
}

export function prioritySign(priority) {
  return PRIORITY_SIGNS[priority] || "=";
}

export function isOverdue(task, today) {
  return !!(task && task.due && task.status !== "done" && task.due < (today || todayStr()));
}

export function isSoon(task, today, soonLimit) {
  return !!(task && task.due && task.status !== "done" && task.due >= today && task.due <= soonLimit);
}

export { STATUSES };
