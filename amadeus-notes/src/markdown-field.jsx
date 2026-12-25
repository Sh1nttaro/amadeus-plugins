// Live Markdown field: the widget body is rendered in place and the clicked block
// turns into its Markdown source. The markup produced by renderMarkdown (`.an-check`,
// `[data-task]`, `.aw ...` widget cards, `.an-md-fallback`) is styled by styles.js.
import { useEffect, useMemo, useRef, useState } from "react";
import { Box, IconButton, Menu, MenuItem, Tooltip, Typography } from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import FormatBoldRounded from "@mui/icons-material/FormatBoldRounded";
import FormatItalicRounded from "@mui/icons-material/FormatItalicRounded";
import StrikethroughSRounded from "@mui/icons-material/StrikethroughSRounded";
import TitleRounded from "@mui/icons-material/TitleRounded";
import FormatListBulletedRounded from "@mui/icons-material/FormatListBulletedRounded";
import ChecklistRtlRounded from "@mui/icons-material/ChecklistRtlRounded";
import FormatQuoteRounded from "@mui/icons-material/FormatQuoteRounded";
import CodeRounded from "@mui/icons-material/CodeRounded";
import DataObjectRounded from "@mui/icons-material/DataObjectRounded";
import AccountTreeRounded from "@mui/icons-material/AccountTreeRounded";
import WidgetsRounded from "@mui/icons-material/WidgetsRounded";
import AttachFileRounded from "@mui/icons-material/AttachFileRounded";
import LinkRounded from "@mui/icons-material/LinkRounded";
import TableChartRounded from "@mui/icons-material/TableChartRounded";
import HorizontalRuleRounded from "@mui/icons-material/HorizontalRuleRounded";
import { API_MEDIA, WIDGET_FONT_STACKS, widgetFontOf, widgetScaleOf } from "./constants.js";
import { loadWidgetExamples, renderMarkdown } from "./markdown.jsx";

// ------------------------------------------------------------------ pure helpers
export function wrapSelection(value, start, end, before, after, placeholder) {
  const selected = value.slice(start, end);
  const text = selected || placeholder || "";
  const next = value.slice(0, start) + before + text + after + value.slice(end);
  const selStart = start + before.length;
  return { text: next, selStart, selEnd: selStart + text.length };
}

export function prefixLines(value, start, end, prefix) {
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  let lineEnd = value.indexOf("\n", end);
  if (lineEnd < 0) lineEnd = value.length;
  const block = value.slice(lineStart, lineEnd);
  const updated = block.split("\n").map((line) => prefix + line).join("\n");
  const next = value.slice(0, lineStart) + updated + value.slice(lineEnd);
  return { text: next, selStart: lineStart + prefix.length, selEnd: lineStart + updated.length };
}

export function insertBlock(value, start, end, snippet) {
  const before = value.slice(0, start);
  const after = value.slice(end);
  const lead = before && !/\n$/.test(before) ? "\n" : "";
  const tail = after && !/^\n/.test(after) ? "\n" : "";
  const next = before + lead + snippet + tail + after;
  const pos = before.length + lead.length + snippet.length;
  return { text: next, selStart: pos, selEnd: pos };
}

const MD_TABLE_SEPARATOR = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

/** Splits Markdown into editable blocks (fences, headings, tables, lists, paragraphs). */
export function splitBlocks(source) {
  const text = String(source || "").replace(/\r\n/g, "\n");
  const lines = text.split("\n");
  const blocks = [];
  let i = 0;

  function push(startLine, endLine) {
    let start = startLine;
    let end = endLine;
    while (start < end && !lines[start].trim()) start += 1;
    while (end > start && !lines[end - 1].trim()) end -= 1;
    if (end > start) blocks.push(lines.slice(start, end).join("\n"));
  }

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) { i += 1; continue; }
    const blockStart = i;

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
      const curTrim = lines[i].trim();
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

export function joinBlocks(parts) {
  return parts.filter((part) => String(part == null ? "" : part).trim() !== "").join("\n\n");
}

export const MD_SNIPPETS = {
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
  hr: "---",
};

const FORMAT_ITEMS = [
  { kind: "bold", icon: FormatBoldRounded, title: "Жирный" },
  { kind: "italic", icon: FormatItalicRounded, title: "Курсив" },
  { kind: "strike", icon: StrikethroughSRounded, title: "Зачёркнутый" },
  { sep: true },
  { kind: "h2", icon: TitleRounded, title: "Заголовок" },
  { kind: "ul", icon: FormatListBulletedRounded, title: "Список" },
  { kind: "task", icon: ChecklistRtlRounded, title: "Чек-лист" },
  { kind: "quote", icon: FormatQuoteRounded, title: "Цитата" },
  { sep: true },
  { kind: "code", icon: CodeRounded, title: "Код" },
  { kind: "pre", icon: DataObjectRounded, title: "Блок кода" },
  { kind: "mermaid", icon: AccountTreeRounded, title: "Диаграмма Mermaid" },
  { kind: "widget", icon: WidgetsRounded, title: "Виджет: вставить пример", menu: "widget" },
  { kind: "attach", icon: AttachFileRounded, title: "Прикрепить файл в медиатеку (медиа, документы, .md, .svg, .pdf…)" },
  { kind: "link", icon: LinkRounded, title: "Ссылка" },
  { kind: "table", icon: TableChartRounded, title: "Таблица" },
  { kind: "hr", icon: HorizontalRuleRounded, title: "Разделитель" },
];

function mediaKindOf(name, mime) {
  const m = String(mime || "").toLowerCase();
  if (/^image\//.test(m)) return "image";
  if (/^video\//.test(m)) return "video";
  if (/^audio\//.test(m)) return "audio";
  const ext = (String(name || "").toLowerCase().match(/\.[a-z0-9]+$/) || [""])[0];
  if (/^\.(png|jpe?g|gif|webp|avif|bmp|svg|ico)$/.test(ext)) return "image";
  if (/^\.(mp4|webm|ogv|mov|m4v)$/.test(ext)) return "video";
  if (/^\.(mp3|ogg|oga|wav|m4a|aac|flac|opus|weba)$/.test(ext)) return "audio";
  return "";
}

function mediaSnippet(name, mime) {
  // Images, video and audio keep their own types; any other file becomes a document
  // widget (Markdown, Mermaid, text/code, SVG, PDF, generic download card).
  const type = mediaKindOf(name, mime) || "document";
  const spec = { type, title: String(name).replace(/\.[A-Za-z0-9]+$/, ""), url: "local:" + name };
  return "```widget\n" + JSON.stringify(spec, null, 2) + "\n```";
}

function isMultilineBlock(raw) {
  const first = String(raw || "").split("\n")[0].trim();
  if (/^([-*+]\s+|\d+[.)]\s+|>|```|\|)/.test(first)) return true;
  return String(raw || "").split("\n").some((line) => MD_TABLE_SEPARATOR.test(line));
}

// ------------------------------------------------------------------ component
export function MarkdownField(props) {
  const value = props.value || "";
  const blocks = useMemo(() => splitBlocks(value), [value]);
  const [edit, setEdit] = useState(null);
  const taRef = useRef(null);
  const caretRef = useRef(null);
  const [wmenu, setWmenu] = useState(null);
  const [attach, setAttach] = useState({ busy: false, error: "" });
  const fileRef = useRef(null);
  const theme = useTheme();
  const accent = props.accent || undefined;
  // Widget styling: theme/font/scale of the whole widget (cards get the theme, the container zooms).
  const widgetTheme = props.theme || undefined;
  const widgetFont = widgetFontOf(props.theme, props.font);
  const widgetScale = widgetScaleOf(props.scale);

  function rawList() {
    return edit ? edit.before.concat([edit.raw], edit.after) : blocks.slice();
  }

  function startEdit(index, caret) {
    const list = rawList();
    const at = Math.max(0, Math.min(index, list.length));
    const raw = list[at] != null ? list[at] : "";
    caretRef.current = caret == null ? null : caret;
    setEdit({ index: at, before: list.slice(0, at), after: list.slice(at + 1), raw });
  }

  function commit(next) {
    props.onChange({ body: joinBlocks(next.before.concat([next.raw], next.after)) });
  }

  // Focus the active block and size it to its content whenever another block becomes active.
  useEffect(() => {
    if (!edit) return;
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.max(ta.scrollHeight, 24) + "px";
    ta.focus();
    try {
      const pos = caretRef.current == null ? ta.value.length : caretRef.current;
      ta.setSelectionRange(pos, pos);
    } catch (e) {}
    caretRef.current = null;
  }, [edit ? edit.index : -1]);

  function onEditorInput(e) {
    const ta = e.target;
    ta.style.height = "auto";
    ta.style.height = Math.max(ta.scrollHeight, 24) + "px";
    const next = { index: edit.index, before: edit.before, after: edit.after, raw: ta.value };
    setEdit(next);
    commit(next);
  }

  function finishEdit() { setEdit(null); }

  function toggleTask(blockIndex, taskIndex) {
    const list = rawList();
    const raw = list[blockIndex] == null ? "" : list[blockIndex];
    let count = -1;
    const toggled = raw.replace(/^(\s*[-*+]\s+\[)([ xX])(\])/gm, (match, head, mark, tail) => {
      count += 1;
      if (count !== taskIndex) return match;
      return head + (mark.toLowerCase() === "x" ? " " : "x") + tail;
    });
    if (toggled === raw) return;
    list[blockIndex] = toggled;
    if (edit) {
      const at = edit.index;
      setEdit({ index: at, before: list.slice(0, at), after: list.slice(at + 1), raw: list[at] });
    }
    props.onChange({ body: joinBlocks(list) });
  }

  /** A click inside a widget card: rewrites the widget JSON in this block and saves. */
  function onWidgetAction(blockIndex, widgetIndex, action) {
    const W = typeof window !== "undefined" ? window.AmadeusWidgets : null;
    if (!W || typeof W.applyActionToBody !== "function") return;
    const list = rawList();
    const raw = list[blockIndex] == null ? "" : list[blockIndex];
    const result = W.applyActionToBody(raw, widgetIndex, action);
    if (!result || !result.changed) return;
    list[blockIndex] = result.body;
    if (edit) {
      const at = edit.index;
      setEdit({ index: at, before: list.slice(0, at), after: list.slice(at + 1), raw: list[at] });
    }
    props.onChange({ body: joinBlocks(list) });
  }

  /**
   * A widget click inside a `document` (.md file from the media library): the file
   * itself is rewritten through POST /amadeus-notes/media/<name>; widgetbox then
   * redraws the document from the returned body.
   */
  function onDocumentAction(url, widgetIndex, action) {
    const match = /^local:(.+)$/i.exec(String(url || "").trim());
    const name = match ? match[1].trim() : "";
    if (!name) return Promise.resolve({ ok: false, error: "Документ только для чтения" });
    return fetch(API_MEDIA + "/" + encodeURIComponent(name), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ op: "widget-action", block: widgetIndex, action }),
    }).then((r) => r.json()).then((d) => {
      if (d && d.ok) return { ok: true, body: d.body };
      return { ok: false, error: (d && d.error) || "Не удалось изменить файл" };
    }, (err) => ({ ok: false, error: String((err && err.message) || err) }));
  }

  function onBlockClick(index, e) {
    const target = e.target;
    if (target && target.closest && target.closest("a")) return;
    if (target && target.closest && target.closest(".aw button,.aw-item,.aw-cbtn,.aw-video,.aw-audio,.aw-doc")) return;
    const check = target && target.closest ? target.closest(".an-check") : null;
    if (check) {
      const li = check.closest ? check.closest("[data-task]") : null;
      const taskIndex = li ? Number(li.getAttribute("data-task")) : -1;
      if (taskIndex >= 0) { e.preventDefault(); toggleTask(index, taskIndex); }
      return;
    }
    if (edit) commit(edit);
    startEdit(index);
  }

  function onEditorKeyDown(e) {
    if (!edit) return;
    const ta = e.target;
    const raw = edit.raw;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;

    if (e.key === "Escape") { e.preventDefault(); finishEdit(); return; }

    if (e.key === "Enter" && !e.shiftKey) {
      if (isMultilineBlock(raw)) return;
      e.preventDefault();
      const left = raw.slice(0, start);
      const right = raw.slice(end);
      const next = { index: edit.index + 1, before: edit.before.concat([left]), after: edit.after, raw: right };
      caretRef.current = 0;
      setEdit(next);
      commit(next);
      return;
    }

    if (e.key === "Backspace" && start === 0 && end === 0 && edit.index > 0) {
      e.preventDefault();
      const prev = edit.before[edit.before.length - 1] || "";
      const merged = prev + raw;
      const back = { index: edit.index - 1, before: edit.before.slice(0, -1), after: edit.after, raw: merged };
      caretRef.current = prev.length;
      setEdit(back);
      commit(back);
      return;
    }

    if (e.key === "ArrowUp" && start === 0 && end === 0 && edit.index > 0) {
      e.preventDefault();
      commit(edit);
      const upList = edit.before.concat([edit.raw], edit.after);
      const upIndex = edit.index - 1;
      setEdit({ index: upIndex, before: upList.slice(0, upIndex), after: upList.slice(upIndex + 1), raw: upList[upIndex] });
      return;
    }

    if (e.key === "ArrowDown" && start === raw.length && end === raw.length && edit.index < edit.before.length + edit.after.length) {
      e.preventDefault();
      commit(edit);
      const downList = edit.before.concat([edit.raw], edit.after);
      const downIndex = edit.index + 1;
      setEdit({ index: downIndex, before: downList.slice(0, downIndex), after: downList.slice(downIndex + 1), raw: downList[downIndex] });
    }
  }

  function insertSnippet(kind, snippet) {
    if (!snippet) return;
    if (!edit) {
      // Nothing is being edited: append a fresh block with the snippet and edit it.
      const list = blocks.concat([snippet]);
      const index = list.length - 1;
      setEdit({ index, before: list.slice(0, index), after: [], raw: snippet });
      caretRef.current = snippet.length;
      props.onChange({ body: joinBlocks(list) });
      return;
    }
    const ta = taRef.current;
    const text = edit.raw;
    const start = ta ? ta.selectionStart : text.length;
    const end = ta ? ta.selectionEnd : text.length;
    let result;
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
    const next = { index: edit.index, before: edit.before, after: edit.after, raw: result.text };
    setEdit(next);
    commit(next);
    if (typeof window !== "undefined" && window.requestAnimationFrame) {
      window.requestAnimationFrame(() => {
        const node = taRef.current;
        if (!node) return;
        node.style.height = "auto";
        node.style.height = Math.max(node.scrollHeight, 24) + "px";
        node.focus();
        try { node.setSelectionRange(result.selStart, result.selEnd); } catch (e) {}
      });
    }
  }

  function format(kind) {
    const snippet = MD_SNIPPETS[kind];
    if (!snippet) return;
    insertSnippet(kind, snippet);
  }

  function openWidgetMenu(e) {
    if (wmenu) { setWmenu(null); return; }
    const anchor = e && e.currentTarget ? e.currentTarget : null;
    setWmenu({ anchor, loading: true });
    loadWidgetExamples().then((items) => {
      setWmenu({ anchor, items });
    }, (err) => {
      setWmenu({ anchor, error: String((err && err.message) || err) });
    });
  }

  /** Uploads picked/dropped files into the plugin media library and inserts ready ```widget blocks. */
  function uploadMediaFiles(fileList) {
    const files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    setAttach({ busy: true, error: "" });
    const uploaded = [];
    let chain = Promise.resolve();
    files.forEach((file) => {
      chain = chain.then(() => fetch(API_MEDIA, {
        method: "POST",
        headers: {
          "content-type": file.type || "application/octet-stream",
          "x-media-name": encodeURIComponent(file.name || "file"),
        },
        body: file,
      }).then((r) => r.json()).then((d) => {
        if (!d || !d.ok) throw new Error((d && d.error) || "Не удалось загрузить файл");
        uploaded.push({ name: d.name, type: file.type || "" });
      }));
    });
    chain.then(() => {
      setAttach({ busy: false, error: "" });
      const snippets = uploaded.map((item) => mediaSnippet(item.name, item.type));
      if (snippets.length) insertSnippet("widget", snippets.join("\n\n"));
    }, (err) => {
      setAttach({ busy: false, error: String((err && err.message) || err) });
    });
  }

  function renderLiveBlock(index, raw) {
    return (
      <div
        key={"b" + index}
        className="an-live-block"
        data-block={index}
        onClick={(e) => onBlockClick(index, e)}
      >
        {renderMarkdown(raw, {
          accent,
          theme: widgetTheme,
          font: widgetFont || undefined,
          onWidgetAction: (widgetIndex, action) => onWidgetAction(index, widgetIndex, action),
          onDocumentAction,
        })}
      </div>
    );
  }

  const items = [];
  if (edit) {
    edit.before.forEach((raw, i) => { items.push(renderLiveBlock(i, raw)); });
    items.push(
      <div key={"edit-" + edit.index} className="an-live-block an-live-editing">
        <textarea
          ref={taRef}
          className="an-live-edit"
          value={edit.raw}
          rows={1}
          spellCheck={false}
          placeholder={props.placeholder || "Пишите здесь…"}
          aria-label="Текст виджета"
          onChange={onEditorInput}
          onKeyDown={onEditorKeyDown}
          onBlur={finishEdit}
        />
      </div>
    );
    edit.after.forEach((raw, i) => { items.push(renderLiveBlock(edit.index + 1 + i, raw)); });
  } else {
    blocks.forEach((raw, i) => { items.push(renderLiveBlock(i, raw)); });
  }

  const showEmpty = !edit && blocks.length === 0;
  const fmtIconSx = {
    width: 28,
    height: 28,
    borderRadius: "6px",
    color: "text.secondary",
    "& svg": { fontSize: 17 },
    "&:hover": { color: "primary.main", bgcolor: alpha(theme.palette.primary.main, 0.12) },
  };

  return (
    <div
      className="an-live-field an-md-fallback"
      onDragOver={(e) => {
        if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], "Files") >= 0) e.preventDefault();
      }}
      onDrop={(e) => {
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
          e.preventDefault();
          uploadMediaFiles(e.dataTransfer.files);
        }
      }}
    >
      <Box
        className="an-format-bar"
        onMouseDown={(e) => e.preventDefault()}
        sx={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "1px",
          p: "3px",
          borderRadius: "8px",
          border: "1px solid",
          borderColor: "custom.panelBorder",
          bgcolor: "custom.panel",
          position: "sticky",
          top: 0,
          zIndex: 2,
        }}
      >
        {FORMAT_ITEMS.map((item, index) => {
          if (item.sep) {
            return (
              <Box
                key={"sep" + index}
                component="span"
                sx={{ width: "1px", height: 18, bgcolor: "custom.borderStrong", mx: "3px", flex: "none" }}
              />
            );
          }
          const Icon = item.icon;
          if (item.kind === "attach") {
            return (
              <Box key={item.kind} component="span" className="an-fmt-wrap" sx={{ display: "inline-flex" }}>
                <Tooltip title={item.title}>
                  <span>
                    <IconButton
                      size="small"
                      sx={fmtIconSx}
                      aria-label={item.title}
                      disabled={attach.busy}
                      onClick={() => { if (fileRef.current) fileRef.current.click(); }}
                    >
                      <Icon />
                    </IconButton>
                  </span>
                </Tooltip>
                <input
                  ref={fileRef}
                  type="file"
                  multiple
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const files = e.target.files;
                    uploadMediaFiles(files);
                    e.target.value = "";
                  }}
                />
              </Box>
            );
          }
          if (item.menu === "widget") {
            return (
              <Box key={item.kind} component="span" className="an-fmt-wrap" sx={{ display: "inline-flex" }}>
                <Tooltip title={item.title}>
                  <IconButton
                    size="small"
                    aria-label={item.title}
                    aria-expanded={wmenu ? "true" : "false"}
                    onClick={openWidgetMenu}
                    sx={{
                      ...fmtIconSx,
                      ...(wmenu ? { color: "primary.main", bgcolor: alpha(theme.palette.primary.main, 0.12) } : {}),
                    }}
                  >
                    <Icon />
                  </IconButton>
                </Tooltip>
                <Menu
                  anchorEl={wmenu ? wmenu.anchor : null}
                  open={!!wmenu}
                  onClose={() => setWmenu(null)}
                  anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
                  transformOrigin={{ vertical: "top", horizontal: "left" }}
                  slotProps={{ paper: { sx: { minWidth: 260, maxWidth: 340 } } }}
                >
                  {wmenu && wmenu.error ? (
                    <Box sx={{ px: 1.5, py: 1, fontSize: 12.5, color: "error.main" }}>{wmenu.error}</Box>
                  ) : wmenu && wmenu.items ? (
                    wmenu.items.map((example) => (
                      <MenuItem
                        key={example.type}
                        role="menuitem"
                        onClick={() => { setWmenu(null); insertSnippet("widget", example.snippet); }}
                        sx={{ alignItems: "flex-start", flexDirection: "column", gap: 0, py: 0.75, whiteSpace: "normal" }}
                      >
                        <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.35 }}>{example.name}</Typography>
                        <Typography variant="caption" sx={{ color: "text.tertiary", lineHeight: 1.35 }}>{example.hint}</Typography>
                      </MenuItem>
                    ))
                  ) : (
                    <Box sx={{ px: 1.5, py: 1, fontSize: 12.5, color: "text.secondary" }}>Загрузка…</Box>
                  )}
                </Menu>
              </Box>
            );
          }
          return (
            <Tooltip key={item.kind} title={item.title}>
              <IconButton
                size="small"
                sx={fmtIconSx}
                aria-label={item.title}
                onClick={() => format(item.kind)}
              >
                <Icon />
              </IconButton>
            </Tooltip>
          );
        })}
      </Box>

      <div
        className={"an-live-surface" + (widgetTheme ? " an-theme-" + widgetTheme : "")}
        data-theme={widgetTheme || undefined}
        style={{
          zoom: widgetScale !== 1 ? widgetScale : undefined,
          fontFamily: WIDGET_FONT_STACKS[widgetFont] || undefined,
        }}
        onClick={(e) => { if (e.target === e.currentTarget && !edit) startEdit(blocks.length); }}
      >
        {showEmpty ? (
          <div className="an-live-empty" onClick={() => startEdit(0)}>
            {props.placeholder || "Пишите здесь…"}
          </div>
        ) : null}
        {items}
      </div>

      <div className="an-live-hint">
        {attach.error
          ? "Файл не прикреплён: " + attach.error
          : attach.busy
            ? "Загрузка файла в медиатеку…"
            : "Клик по блоку — правка Markdown · Enter — следующий блок · Shift+Enter — перенос · Esc — готово · клик по чекбоксу — переключить · клик по виджету — отметить/изменить · 📎 или перетащите файл — медиатека и документы"}
      </div>
    </div>
  );
}
