// Markdown renderer, Mermaid diagrams and ```widget cards. The widgets are drawn by
// companion/renderer/widgetbox.js (shared with the desktop companion) loaded lazily.
import { useEffect, useRef, useState } from "react";
import { API_MEDIA, API_WIDGET_EXAMPLES, MERMAID_SRC, WIDGETBOX_SRC } from "./constants.js";
import { readDarkMode } from "./theme.js";

let mermaidLoading = null;
let mermaidSeq = 0;

function ensureMermaid() {
  if (typeof window !== "undefined" && window.mermaid && typeof window.mermaid.render === "function") return Promise.resolve(window.mermaid);
  if (mermaidLoading) return mermaidLoading;
  mermaidLoading = new Promise((resolve, reject) => {
    if (typeof document === "undefined") { reject(new Error("no document")); return; }
    const script = document.createElement("script");
    script.src = MERMAID_SRC;
    script.async = true;
    script.dataset.pluginAsset = "amadeus-notes-mermaid";
    script.onload = () => {
      try {
        if (!window.mermaid) throw new Error("mermaid не загрузился");
        window.mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: readDarkMode() ? "dark" : "default",
          fontFamily: "inherit",
          themeVariables: { background: "transparent" },
        });
        resolve(window.mermaid);
      } catch (e) { mermaidLoading = null; reject(e); }
    };
    script.onerror = () => { mermaidLoading = null; reject(new Error("Не удалось загрузить mermaid")); };
    document.head.appendChild(script);
  });
  return mermaidLoading;
}

export function MermaidDiagram({ source }) {
  const clean = String(source || "").trim();
  const [svg, setSvg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    let alive = true;
    if (!clean) return undefined;
    setErr("");
    ensureMermaid().then((mermaid) => {
      const id = "an-mermaid-" + (++mermaidSeq) + "-" + Date.now();
      return mermaid.render(id, clean).then((res) => {
        if (!alive) return;
        if (res && res.svg) setSvg(res.svg);
        else setErr("Пустая диаграмма");
      }, (e) => {
        if (alive) setErr(String((e && e.message) || e).split("\n")[0]);
      });
    }).catch((e) => {
      if (alive) setErr(String((e && e.message) || e));
    });
    return () => { alive = false; };
  }, [clean]);

  if (err) {
    return (
      <div className="an-mermaid an-mermaid-error">
        <pre><code>{clean}</code></pre>
        <div className="an-mermaid-msg">Mermaid: {err}</div>
      </div>
    );
  }
  if (!svg) {
    return (
      <div className="an-mermaid an-mermaid-loading">
        <pre><code>{clean}</code></pre>
      </div>
    );
  }
  return <div className="an-mermaid" dangerouslySetInnerHTML={{ __html: svg }} />;
}

let widgetboxLoading = null;

function ensureWidgetbox() {
  if (typeof window !== "undefined" && window.AmadeusWidgets && typeof window.AmadeusWidgets.update === "function") {
    return Promise.resolve(window.AmadeusWidgets);
  }
  if (widgetboxLoading) return widgetboxLoading;
  widgetboxLoading = new Promise((resolve, reject) => {
    if (typeof document === "undefined") { reject(new Error("no document")); return; }
    const script = document.createElement("script");
    script.src = WIDGETBOX_SRC;
    script.async = true;
    script.dataset.pluginAsset = "amadeus-notes-widgetbox";
    script.onload = () => {
      try {
        if (!window.AmadeusWidgets || typeof window.AmadeusWidgets.update !== "function") throw new Error("widgetbox.js не загрузился");
        resolve(window.AmadeusWidgets);
      } catch (e) { widgetboxLoading = null; reject(e); }
    };
    script.onerror = () => { widgetboxLoading = null; reject(new Error("Не удалось загрузить виджет")); };
    document.head.appendChild(script);
  });
  return widgetboxLoading;
}

let widgetExamplesCache = null;

export function loadWidgetExamples() {
  if (widgetExamplesCache) return Promise.resolve(widgetExamplesCache);
  return fetch(API_WIDGET_EXAMPLES).then((r) => r.json()).then((d) => {
    if (!d || d.ok === false) throw new Error((d && d.error) || "Не удалось получить примеры виджетов");
    widgetExamplesCache = d.examples || [];
    return widgetExamplesCache;
  });
}

/** One ```widget block: draws the card, sends clicks back through onAction. */
export function WidgetCard({ source, onAction, onDocumentAction, accent, interactive, theme, font }) {
  const hostRef = useRef(null);
  const sourceRef = useRef(source || "");
  sourceRef.current = source || "";
  const actionRef = useRef(onAction);
  actionRef.current = onAction;
  const docActionRef = useRef(onDocumentAction);
  docActionRef.current = onDocumentAction;
  const interactiveRef = useRef(interactive !== false);
  interactiveRef.current = interactive !== false;
  const accentRef = useRef(accent);
  accentRef.current = accent;
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const fontRef = useRef(font);
  fontRef.current = font;
  const [err, setErr] = useState("");

  const options = () => ({
    accent: accentRef.current || undefined,
    // Widget theme/font: widgetbox uses them as defaults for every card (block `style` wins).
    theme: themeRef.current || undefined,
    font: fontRef.current || undefined,
    interactive: interactiveRef.current,
    // local:<name> media is served by the plugin route; raw file paths stay desktop-only.
    media: { base: API_MEDIA + "/", files: false },
    // Diagrams inside Markdown documents load the same vendored mermaid as the page.
    mermaidSrc: MERMAID_SRC,
    onAction: (action) => { if (actionRef.current) actionRef.current(action); },
    onDocumentAction: (url, blockIndex, action) => {
      if (!docActionRef.current) return Promise.resolve({ ok: false, error: "Документ только для чтения" });
      return docActionRef.current(url, blockIndex, action);
    },
  });

  useEffect(() => {
    let alive = true;
    const host = hostRef.current;
    if (!host) return undefined;
    ensureWidgetbox().then((W) => {
      if (!alive || !host) return;
      try { W.update(host, sourceRef.current, options()); }
      catch (e) { setErr(String((e && e.message) || e)); }
    }, (e) => { if (alive) setErr(String((e && e.message) || e)); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const W = typeof window !== "undefined" ? window.AmadeusWidgets : null;
    const host = hostRef.current;
    if (!W || !host || typeof W.update !== "function") return;
    try { W.update(host, source || "", options()); }
    catch (e) { setErr(String((e && e.message) || e)); }
  }, [source, accent, theme, font]);

  useEffect(() => () => {
    const host = hostRef.current;
    const W = typeof window !== "undefined" ? window.AmadeusWidgets : null;
    if (host && W && typeof W.unmount === "function") { try { W.unmount(host); } catch (e) {} }
  }, []);

  if (err) {
    return (
      <div className="an-widget an-widget-error">
        <div className="an-widget-msg">Виджет: {err}</div>
        <pre><code>{String(source || "")}</code></pre>
      </div>
    );
  }
  return <div ref={hostRef} className="an-widget" />;
}

export function MdView({ text, className }) {
  return <div className={"an-md an-md-fallback" + (className ? " " + className : "")}>{renderMarkdown(text)}</div>;
}

// ------------------------------------------------------------------ markdown parser
function renderInline(text) {
  const out = [];
  const source = String(text || "");
  const re = /`([^`\n]+)`|!\[([^\]\n]*)\]\((https?:\/\/[^)\s]+)\)|\*\*([^*\n]+)\*\*|__([^_\n]+)__|~~([^~\n]+)~~|\*([^*\n]+)\*|_([^_\n]+)_|\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g;
  let last = 0;
  let m;
  let n = 0;
  while ((m = re.exec(source)) !== null) {
    if (m.index > last) out.push(source.slice(last, m.index));
    n += 1;
    if (m[1] !== undefined) out.push(<code key={"i" + n}>{m[1]}</code>);
    else if (m[2] !== undefined) out.push(<img key={"i" + n} className="an-md-img" src={m[3]} alt={m[2]} loading="lazy" />);
    else if (m[4] !== undefined) out.push(<strong key={"i" + n}>{renderInline(m[4])}</strong>);
    else if (m[5] !== undefined) out.push(<strong key={"i" + n}>{renderInline(m[5])}</strong>);
    else if (m[6] !== undefined) out.push(<del key={"i" + n}>{renderInline(m[6])}</del>);
    else if (m[7] !== undefined) out.push(<em key={"i" + n}>{renderInline(m[7])}</em>);
    else if (m[8] !== undefined) out.push(<em key={"i" + n}>{renderInline(m[8])}</em>);
    else if (m[9] !== undefined) out.push(<a key={"i" + n} href={m[10]} target="_blank" rel="noreferrer noopener">{m[9]}</a>);
    last = re.lastIndex;
  }
  if (last < source.length) out.push(source.slice(last));
  return out.length ? out : [""];
}

function splitTableRow(line) {
  let trimmed = String(line).trim();
  if (trimmed.charAt(0) === "|") trimmed = trimmed.slice(1);
  if (trimmed.charAt(trimmed.length - 1) === "|") trimmed = trimmed.slice(0, -1);
  return trimmed.split("|").map((cell) => cell.trim());
}

/** Renders Markdown into an array of React nodes (headings, lists, tables, code, Mermaid, widgets). */
export function renderMarkdown(source, opts) {
  const text = String(source || "").replace(/\r\n/g, "\n");
  const lines = text.split("\n");
  const blocks = [];
  let i = 0;
  let k = 0;
  let widgetOrdinal = 0;
  const tableSeparator = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) { i += 1; continue; }

    // fenced code (```mermaid becomes a diagram)
    if (/^```/.test(trimmed)) {
      const fenceInfo = (trimmed.match(/^```\s*([\w+#.-]*)/) || [])[1] || "";
      const codeLines = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i].trim())) { codeLines.push(lines[i]); i += 1; }
      i += 1;
      k += 1;
      if (fenceInfo.toLowerCase() === "mermaid") {
        blocks.push(<MermaidDiagram key={"b" + k} source={codeLines.join("\n")} />);
      } else if (fenceInfo.toLowerCase() === "widget") {
        const wIndex = widgetOrdinal;
        widgetOrdinal += 1;
        blocks.push(
          <WidgetCard
            key={"b" + k}
            source={"```widget\n" + codeLines.join("\n") + "\n```"}
            accent={opts && opts.accent ? opts.accent : undefined}
            theme={opts && opts.theme ? opts.theme : undefined}
            font={opts && opts.font ? opts.font : undefined}
            interactive={!!(opts && opts.onWidgetAction)}
            onAction={opts && opts.onWidgetAction ? (action) => opts.onWidgetAction(wIndex, action) : null}
            onDocumentAction={opts && opts.onDocumentAction ? opts.onDocumentAction : null}
          />
        );
      } else {
        blocks.push(<pre key={"b" + k} data-lang={fenceInfo || undefined}><code>{codeLines.join("\n")}</code></pre>);
      }
      continue;
    }

    // horizontal rule
    if (/^([-*_])\s*(\1\s*){2,}$/.test(trimmed)) {
      k += 1;
      blocks.push(<hr key={"b" + k} />);
      i += 1;
      continue;
    }

    // heading
    const hm = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (hm) {
      k += 1;
      const level = hm[1].length;
      const content = renderInline(hm[2]);
      if (level === 1) blocks.push(<h1 key={"b" + k}>{content}</h1>);
      else if (level === 2) blocks.push(<h2 key={"b" + k}>{content}</h2>);
      else if (level === 3) blocks.push(<h3 key={"b" + k}>{content}</h3>);
      else blocks.push(<h4 key={"b" + k}>{content}</h4>);
      i += 1;
      continue;
    }

    // table: current line and a separator line after it
    if (trimmed.indexOf("|") >= 0 && i + 1 < lines.length && tableSeparator.test(lines[i + 1])) {
      const head = splitTableRow(lines[i]);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim() && lines[i].indexOf("|") >= 0) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      k += 1;
      blocks.push(
        <table key={"b" + k}>
          <thead>
            <tr>{head.map((cell, index) => <th key={index}>{renderInline(cell)}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row, ri) => (
              <tr key={ri}>{head.map((_cell, ci) => <td key={ci}>{renderInline(row[ci] || "")}</td>)}</tr>
            ))}
          </tbody>
        </table>
      );
      continue;
    }

    // blockquote
    if (/^>\s?/.test(trimmed)) {
      const quoteLines = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      k += 1;
      blocks.push(<blockquote key={"b" + k}>{renderMarkdown(quoteLines.join("\n"), opts)}</blockquote>);
      continue;
    }

    // task list or bullet list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ""));
        i += 1;
      }
      k += 1;
      let taskOrdinal = -1;
      blocks.push(
        <ul key={"b" + k}>
          {items.map((item, index) => {
            const tm = item.match(/^\[([ xX])\]\s+(.*)$/);
            if (tm) {
              taskOrdinal += 1;
              const done = tm[1].toLowerCase() === "x";
              return (
                <li key={index} data-task={String(taskOrdinal)} className={"an-task" + (done ? " an-task-done" : "")}>
                  <span className={"an-check" + (done ? " an-check-done" : "")}>{done ? "✓" : ""}</span>
                  <span>{renderInline(tm[2])}</span>
                </li>
              );
            }
            return <li key={index}>{renderInline(item)}</li>;
          })}
        </ul>
      );
      continue;
    }

    // ordered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const ordered = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        ordered.push(lines[i].trim().replace(/^\d+[.)]\s+/, ""));
        i += 1;
      }
      k += 1;
      blocks.push(<ol key={"b" + k}>{ordered.map((item, index) => <li key={index}>{renderInline(item)}</li>)}</ol>);
      continue;
    }

    // paragraph: collect until blank or the start of another block
    const para = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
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
      blocks.push(<p key={"b" + k}>{renderInline(para.join(" "))}</p>);
    } else {
      i += 1;
    }
  }
  return blocks;
}
