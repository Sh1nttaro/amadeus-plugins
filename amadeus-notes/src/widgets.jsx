// Widgets screen: list of widgets on the left, live Markdown editor on the right.
import { useEffect, useMemo, useRef, useState } from "react";
import { alpha, useTheme } from "@mui/material/styles";
import {
  Alert, Box, Button, Chip, IconButton, ListItemButton, Paper, TextField, Tooltip,
  Typography,
} from "@mui/material";
import AddRounded from "@mui/icons-material/AddRounded";
import PushPinRounded from "@mui/icons-material/PushPinRounded";
import PushPinOutlined from "@mui/icons-material/PushPinOutlined";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import WidgetsRounded from "@mui/icons-material/WidgetsRounded";
import DesktopWindowsRounded from "@mui/icons-material/DesktopWindowsRounded";
import { API_WIDGETS, WIDGET_COLORS, WIDGET_COLOR_VALUES } from "./constants.js";
import { post, errorText } from "./api.js";
import { colorOf, fmtShortDate, sortWidgets, widgetPreview } from "./utils.js";
import { DesktopMark, EmptyState, SearchField, panelSx } from "./components.jsx";
import { MarkdownField } from "./markdown-field.jsx";

// ------------------------------------------------------------------ draft helpers
export function cloneWidgetDraft(widget) {
  return {
    id: widget.id,
    title: widget.title || "",
    body: widget.body || "",
    tags: (widget.tags || []).join(", "),
    pinned: widget.pinned === true,
    color: widget.color || "",
  };
}

// ------------------------------------------------------------------ sidebar
export function WidgetsSidebar(props) {
  const theme = useTheme();
  const primary = theme.palette.primary.main;
  const widgets = props.widgets;
  const selectedId = props.selectedId;

  return (
    <Paper
      sx={{
        ...panelSx,
        width: { xs: "100%", md: 312 },
        flex: { xs: "1 1 auto", md: "0 0 312px" },
        p: 1.25,
        display: "flex",
        flexDirection: "column",
        gap: 1.25,
        minWidth: 0,
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
        <SearchField
          placeholder="Поиск виджетов…"
          value={props.query}
          onChange={(value) => props.onQuery(value)}
          sx={{ flex: "1 1 auto", minWidth: 0 }}
        />
        <Tooltip title="Новый виджет">
          <Button
            variant="contained"
            aria-label="Новый виджет"
            onClick={props.onCreate}
            sx={{ minWidth: 36, width: 36, height: 36, p: 0, borderRadius: 2, flex: "none" }}
          >
            <AddRounded sx={{ fontSize: 19 }} />
          </Button>
        </Tooltip>
      </Box>

      {widgets.length ? (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5, maxHeight: 640, overflowY: "auto", pr: 0.25 }}>
          {widgets.map((widget) => {
            const preview = widgetPreview(widget.body);
            const active = widget.id === selectedId;
            return (
              <ListItemButton
                key={widget.id}
                selected={active}
                onClick={() => props.onSelect(widget.id)}
                sx={{
                  position: "relative",
                  alignItems: "flex-start",
                  flexDirection: "column",
                  gap: 0.4,
                  borderRadius: 2,
                  pl: 1.75,
                  pr: 1.1,
                  py: 1,
                  overflow: "hidden",
                  border: "1px solid",
                  borderColor: active ? alpha(primary, 0.32) : "transparent",
                  bgcolor: active ? alpha(primary, 0.09) : "transparent",
                  "&.Mui-selected": { bgcolor: alpha(primary, 0.11) },
                  "&.Mui-selected:hover": { bgcolor: alpha(primary, 0.15) },
                  "&:hover": { bgcolor: active ? alpha(primary, 0.15) : "custom.hover" },
                }}
              >
                {widget.color ? (
                  <Box
                    sx={{
                      position: "absolute",
                      left: 0,
                      top: 10,
                      bottom: 10,
                      width: 3,
                      borderRadius: 999,
                      bgcolor: colorOf(widget),
                    }}
                  />
                ) : null}
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.6, width: "100%", minWidth: 0 }}>
                  {widget.pinned ? (
                    <Tooltip title="Закреплено">
                      <PushPinRounded sx={{ fontSize: 13, color: "primary.main", flex: "none" }} />
                    </Tooltip>
                  ) : null}
                  <Typography
                    component="span"
                    variant="body2"
                    sx={{ fontWeight: 600, fontSize: 13, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: active ? "text.primary" : "text.primary" }}
                  >
                    {widget.title || "Без названия"}
                  </Typography>
                  {props.desktopIds && props.desktopIds.indexOf(widget.id) >= 0 ? <DesktopMark sx={{ width: 16, height: 16 }} /> : null}
                </Box>
                <Typography
                  variant="caption"
                  sx={{
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                    color: "text.tertiary",
                    fontSize: 11.5,
                    lineHeight: 1.45,
                    width: "100%",
                  }}
                >
                  {preview || "Пустой виджет"}
                </Typography>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, width: "100%", flexWrap: "wrap" }}>
                  <Typography component="span" variant="caption" sx={{ color: "text.caption", fontSize: 10.5, mr: 0.25 }}>
                    {fmtShortDate(widget.updated)}
                  </Typography>
                  {(widget.tags || []).slice(0, 2).map((tag, index) => (
                    <Chip
                      key={index}
                      label={tag}
                      size="small"
                      sx={{ height: 18, fontSize: 10, fontWeight: 600, borderRadius: 1, bgcolor: "custom.hover", color: "text.secondary", "& .MuiChip-label": { px: 0.75 } }}
                    />
                  ))}
                </Box>
              </ListItemButton>
            );
          })}
        </Box>
      ) : (
        <Typography variant="body2" sx={{ color: "text.tertiary", fontSize: 12.5, px: 0.5, py: 2, textAlign: "center" }}>
          Виджетов пока нет.
        </Typography>
      )}
    </Paper>
  );
}

// ------------------------------------------------------------------ editor
export function WidgetEditor(props) {
  const theme = useTheme();
  const primary = theme.palette.primary.main;
  const draft = props.draft;
  const dirty = props.dirty;
  const status = props.status;
  const error = props.error;
  const confirm = props.confirm;

  const saveLabel = status === "saving" ? "Сохранение…" : status === "saved" ? "Сохранено" : status === "error" ? "Ошибка сохранения" : dirty ? "Есть изменения" : "";
  const saveColor = status === "saved"
    ? theme.palette.success.main
    : status === "error"
      ? theme.palette.error.main
      : status === "saving"
        ? theme.palette.text.secondary
        : dirty ? theme.palette.warning.main : theme.palette.text.tertiary;

  return (
    <Paper
      sx={{
        ...panelSx,
        flex: "1 1 0",
        minWidth: 0,
        p: 1.75,
        display: "flex",
        flexDirection: "column",
        gap: 1.5,
      }}
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
          <TextField
            variant="standard"
            value={draft.title}
            placeholder="Заголовок виджета"
            onChange={(e) => props.onChange({ title: e.target.value })}
            slotProps={{
              input: { disableUnderline: true },
              htmlInput: { "aria-label": "Заголовок виджета" },
            }}
            sx={{
              flex: "1 1 220px",
              minWidth: 0,
              "& .MuiInputBase-input": { fontSize: 19, fontWeight: 700, letterSpacing: "-0.01em", py: 0.5 },
            }}
          />
          <Button
            size="small"
            startIcon={draft.pinned ? <PushPinRounded sx={{ fontSize: 15 }} /> : <PushPinOutlined sx={{ fontSize: 15 }} />}
            onClick={() => props.onChange({ pinned: !draft.pinned })}
            sx={{ color: draft.pinned ? "primary.main" : "text.secondary", height: 32 }}
          >
            {draft.pinned ? "Закреплена" : "Закрепить"}
          </Button>
          {props.onToggleDesktop ? (
            <Button
              size="small"
              startIcon={<DesktopWindowsRounded sx={{ fontSize: 15 }} />}
              onClick={props.onToggleDesktop}
              sx={{
                height: 32,
                color: props.desktopWidget ? "primary.main" : "text.secondary",
                bgcolor: props.desktopWidget ? alpha(primary, 0.1) : "transparent",
              }}
            >
              {props.desktopWidget ? "С рабочего стола" : "На рабочий стол"}
            </Button>
          ) : null}
          <Button
            size="small"
            startIcon={<DeleteOutlineRounded sx={{ fontSize: 16 }} />}
            onClick={props.onDelete}
            sx={{ height: 32, color: confirm ? "error.main" : "text.secondary", "&:hover": { color: "error.main" } }}
          >
            {confirm ? "Точно удалить?" : "Удалить"}
          </Button>
        </Box>

        <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, flexWrap: "wrap" }}>
          <TextField
            placeholder="Теги через запятую"
            value={draft.tags}
            onChange={(e) => props.onChange({ tags: e.target.value })}
            slotProps={{ htmlInput: { "aria-label": "Теги через запятую" } }}
            sx={{ flex: "1 1 180px", maxWidth: 320, "& .MuiInputBase-input": { fontSize: 12.5 } }}
          />
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }} role="group" aria-label="Цвет виджета">
            <Tooltip title="Без цвета">
              <Box
                component="button"
                type="button"
                aria-label="Без цвета"
                onClick={() => props.onChange({ color: "" })}
                sx={{
                  width: 18,
                  height: 18,
                  p: 0,
                  borderRadius: "50%",
                  cursor: "pointer",
                  bgcolor: "transparent",
                  border: "1.5px dashed",
                  borderColor: !draft.color ? primary : "custom.borderStrong",
                  boxShadow: !draft.color ? `0 0 0 2px ${theme.palette.background.paper}, 0 0 0 3.5px ${primary}` : "none",
                }}
              />
            </Tooltip>
            {WIDGET_COLORS.map((color) => {
              const value = WIDGET_COLOR_VALUES[color];
              const active = draft.color === color;
              return (
                <Tooltip key={color} title={color}>
                  <Box
                    component="button"
                    type="button"
                    aria-label={color}
                    onClick={() => props.onChange({ color })}
                    sx={{
                      width: 18,
                      height: 18,
                      p: 0,
                      borderRadius: "50%",
                      cursor: "pointer",
                      border: "none",
                      bgcolor: value,
                      boxShadow: active ? `0 0 0 2px ${theme.palette.background.paper}, 0 0 0 3.5px ${value}` : "none",
                      transition: "transform .1s",
                      "&:hover": { transform: "scale(1.12)" },
                    }}
                  />
                </Tooltip>
              );
            })}
          </Box>
          <Box sx={{ flex: 1 }} />
          {saveLabel ? (
            <Typography component="span" variant="caption" sx={{ color: saveColor, fontWeight: 600, fontSize: 11.5, whiteSpace: "nowrap" }}>
              {saveLabel}
            </Typography>
          ) : null}
        </Box>

        {error ? <Alert severity="error">{error}</Alert> : null}
        {props.desktopError ? <Alert severity="warning">{props.desktopError}</Alert> : null}
      </Box>

      <MarkdownField
        value={draft.body}
        accent={WIDGET_COLOR_VALUES[draft.color] || ""}
        placeholder="Пишите здесь: Markdown, чек-листы, таблицы, код и диаграммы Mermaid — или вставьте виджет."
        onChange={(patch) => props.onChange(patch)}
      />
    </Paper>
  );
}

// ------------------------------------------------------------------ widgets tab
export function WidgetsTab(props) {
  const widgets = props.widgets;
  const upsertWidget = props.upsertWidget;
  const dropWidget = props.dropWidget;
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);

  const widgetsRef = useRef(widgets);
  widgetsRef.current = widgets;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const timerRef = useRef(null);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = needle
      ? widgets.filter((widget) => [widget.title, widget.body, (widget.tags || []).join(" ")].join(" ").toLowerCase().indexOf(needle) >= 0)
      : widgets;
    return sortWidgets(list);
  }, [widgets, query]);

  // Load the editor draft when another widget is selected.
  useEffect(() => {
    if (!selectedId) { setDraft(null); return; }
    const widget = widgetsRef.current.find((n) => n.id === selectedId);
    if (!widget) return;
    setDraft(cloneWidgetDraft(widget));
    setDirty(false);
    setStatus("");
    setConfirm(false);
    setError("");
  }, [selectedId]);

  // Pick up edits made outside the editor (agent tools, clicks in a desktop
  // widget rewriting the body JSON) while there is nothing unsaved in the draft.
  useEffect(() => {
    if (!draft || dirty || !selectedId || draft.id !== selectedId) return;
    let widget = null;
    for (let i = 0; i < widgets.length; i += 1) if (widgets[i].id === selectedId) { widget = widgets[i]; break; }
    if (!widget) return;
    const next = cloneWidgetDraft(widget);
    if (next.title === draft.title && next.body === draft.body && next.tags === draft.tags && next.pinned === draft.pinned && next.color === draft.color) return;
    setDraft(next);
  }, [widgets, selectedId, dirty]);

  // Keep the selection sane: pick the first widget, forget a deleted one.
  useEffect(() => {
    if (selectedId && !widgets.some((n) => n.id === selectedId)) {
      setSelectedId(null);
      return;
    }
    if (!selectedId && widgets.length) {
      const sorted = sortWidgets(widgets);
      setSelectedId(sorted[0].id);
    }
  }, [widgets, selectedId]);

  // Debounced autosave.
  useEffect(() => {
    if (!draft || !dirty) return undefined;
    if (timerRef.current) clearTimeout(timerRef.current);
    setStatus("saving");
    timerRef.current = setTimeout(() => {
      const current = draftRef.current;
      if (!current) return;
      post(API_WIDGETS, {
        op: "update",
        id: current.id,
        patch: { title: current.title, body: current.body, tags: current.tags, pinned: current.pinned, color: current.color },
      }).then((d) => {
        upsertWidget(d.widget);
        setDirty(false);
        setStatus("saved");
        setError("");
      }).catch((e) => {
        setStatus("error");
        setError(errorText(e));
      });
    }, 650);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [draft, dirty]);

  function createWidget() {
    const color = WIDGET_COLORS[Math.floor(Math.random() * WIDGET_COLORS.length)];
    setError("");
    post(API_WIDGETS, { op: "create", input: { title: "Новый виджет", body: "", color } }).then((d) => {
      upsertWidget(d.widget);
      setSelectedId(d.widget.id);
    }).catch((e) => setError(errorText(e)));
  }

  function removeWidget() {
    if (!draft) return;
    if (!confirm) { setConfirm(true); return; }
    post(API_WIDGETS, { op: "delete", id: draft.id }).then(() => {
      const id = draft.id;
      dropWidget(id);
      setSelectedId(null);
      setDraft(null);
      setConfirm(false);
    }).catch((e) => setError(errorText(e)));
  }

  function updateDraft(patch) {
    setDraft((prev) => (prev ? Object.assign({}, prev, patch) : prev));
    setDirty(true);
    setStatus("");
    setConfirm(false);
  }

  const desktopWidgets = Array.isArray(props.desktop) ? props.desktop : [];
  const desktopWidgetIds = desktopWidgets.filter((w) => w.kind === "widget").map((w) => w.refId);
  const desktopWidgetPin = draft
    ? (desktopWidgets.find((w) => w.kind === "widget" && w.refId === draft.id) || null)
    : null;

  return (
    <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, gap: 1.5, alignItems: "flex-start" }}>
      <WidgetsSidebar
        widgets={visible}
        selectedId={selectedId}
        desktopIds={desktopWidgetIds}
        query={query}
        onQuery={setQuery}
        onSelect={setSelectedId}
        onCreate={createWidget}
      />
      {draft ? (
        <WidgetEditor
          draft={draft}
          dirty={dirty}
          status={status}
          error={error}
          desktopError={props.desktopError || ""}
          confirm={confirm}
          desktopWidget={desktopWidgetPin}
          onToggleDesktop={props.toggleDesktop ? () => props.toggleDesktop("widget", draft.id) : null}
          onChange={updateDraft}
          onDelete={removeWidget}
        />
      ) : (
        <Box sx={{ flex: "1 1 0", minWidth: 0, width: "100%" }}>
          <EmptyState
            icon={<WidgetsRounded />}
            title="Выберите виджет"
            hint="Выберите виджет слева или создайте новый."
            action={
              <Button variant="contained" size="small" startIcon={<AddRounded />} onClick={createWidget}>
                Новый виджет
              </Button>
            }
          />
        </Box>
      )}
    </Box>
  );
}
