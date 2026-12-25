// Page root: hero header, tabs, desktop drawer, and the shared state (polling, desktop pins).
import { useEffect, useState } from "react";
import { ThemeProvider, alpha, useTheme } from "@mui/material/styles";
import { Alert, Box, Button, CircularProgress, Paper, Typography } from "@mui/material";
import ChecklistRtlRounded from "@mui/icons-material/ChecklistRtlRounded";
import TaskAltRounded from "@mui/icons-material/TaskAltRounded";
import WidgetsRounded from "@mui/icons-material/WidgetsRounded";
import DesktopWindowsRounded from "@mui/icons-material/DesktopWindowsRounded";
import ErrorOutlineRounded from "@mui/icons-material/ErrorOutlineRounded";
import RefreshRounded from "@mui/icons-material/RefreshRounded";
import { API_DESKTOP, API_STATE } from "./constants.js";
import { post, errorText } from "./api.js";
import { useAppTheme } from "./theme.js";
import { EmptyState } from "./components.jsx";
import { TasksTab } from "./tasks.jsx";
import { WidgetsTab } from "./widgets.jsx";
import { DesktopDrawer } from "./desktop-drawer.jsx";

function PageTabs({ items, value, onChange, label }) {
  const theme = useTheme();
  const primary = theme.palette.primary.main;
  return (
    <Box
      role="tablist"
      aria-label={label}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.5,
        p: 0.5,
        borderRadius: 2.75,
        border: "1px solid",
        borderColor: "custom.panelBorder",
        bgcolor: "custom.panel",
      }}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <Box
            key={item.value}
            component="button"
            type="button"
            role="tab"
            aria-selected={active ? "true" : "false"}
            onClick={() => onChange(item.value)}
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: 0.75,
              height: 32,
              px: 1.6,
              border: "none",
              borderRadius: 2,
              cursor: "pointer",
              font: "inherit",
              fontSize: 13,
              fontWeight: 600,
              whiteSpace: "nowrap",
              bgcolor: active ? "background.paper" : "transparent",
              color: active ? "text.primary" : "text.secondary",
              boxShadow: active
                ? theme.palette.custom.dark ? "0 1px 3px rgba(0,0,0,.45)" : "0 1px 3px rgba(15,17,21,.14)"
                : "none",
              transition: "background-color .14s, color .14s, box-shadow .14s",
              "&:hover": { color: "text.primary" },
              "& svg": { fontSize: 16, color: active ? primary : "text.tertiary" },
            }}
          >
            {item.icon}
            {item.label}
            <Box
              component="span"
              aria-hidden="true"
              sx={{
                ml: 0.25,
                minWidth: 18,
                px: 0.6,
                py: 0.1,
                borderRadius: 999,
                fontSize: 10.5,
                fontWeight: 700,
                textAlign: "center",
                fontVariantNumeric: "tabular-nums",
                bgcolor: active ? alpha(primary, 0.13) : "custom.hover",
                color: active ? "primary.main" : "text.tertiary",
              }}
            >
              {item.count}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

function Workspace({ compact }) {
  const theme = useTheme();
  const primary = theme.palette.primary.main;
  const [tab, setTabState] = useState(() => {
    try {
      const saved = window.localStorage.getItem("amadeus-notes-tab");
      return saved === "widgets" || saved === "notes" ? "widgets" : "tasks";
    } catch (e) { return "tasks"; }
  });
  const [data, setData] = useState({ tasks: [], widgets: [], desktop: [], deskHidden: false });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loadStatus, setLoadStatus] = useState("loading");
  const [error, setError] = useState("");
  const [deskErr, setDeskErr] = useState("");

  function refresh() {
    return fetch(API_STATE).then((r) => r.json()).then((d) => {
      if (!d || d.ok === false) throw new Error((d && d.error) || "Нет ответа от плагина");
      setData({ tasks: d.tasks || [], widgets: d.widgets || [], desktop: d.desktop || [], deskHidden: !!d.desktopHidden });
      setLoadStatus("ready");
      setError("");
    }).catch((e) => {
      setError(errorText(e));
      setLoadStatus("error");
    });
  }

  /** Quiet poll: picks up desktop pins/unpins and agent edits without touching the UI state. */
  function pollState() {
    return fetch(API_STATE).then((r) => r.json()).then((d) => {
      if (!d || d.ok === false) return;
      setData((prev) => {
        const next = {
          tasks: d.tasks || prev.tasks,
          widgets: d.widgets || prev.widgets,
          desktop: d.desktop || [],
          deskHidden: d.desktopHidden === undefined ? prev.deskHidden : !!d.desktopHidden,
        };
        if (
          next.deskHidden === prev.deskHidden
          && JSON.stringify(next.tasks) === JSON.stringify(prev.tasks)
          && JSON.stringify(next.widgets) === JSON.stringify(prev.widgets)
          && JSON.stringify(next.desktop) === JSON.stringify(prev.desktop)
        ) return prev;
        return next;
      });
    }).catch(() => {});
  }

  useEffect(() => { refresh(); }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !window.setInterval) return undefined;
    const timer = window.setInterval(pollState, 3000);
    return () => { window.clearInterval(timer); };
  }, []);

  function setDesktopList(pins, deskHidden, err) {
    setData((prev) => ({
      tasks: prev.tasks,
      widgets: prev.widgets,
      desktop: pins || [],
      deskHidden: deskHidden === undefined ? prev.deskHidden : !!deskHidden,
    }));
    setDeskErr(err || "");
  }

  function toggleDesktop(kind, refId) {
    let existing = null;
    for (let i = 0; i < data.desktop.length; i += 1) {
      if (data.desktop[i].kind === kind && data.desktop[i].refId === refId) { existing = data.desktop[i]; break; }
    }
    setDeskErr("");
    const body = existing ? { op: "remove", id: existing.id } : { op: "add", kind, refId };
    return post(API_DESKTOP, body).then((d) => {
      if (!d || d.ok === false) throw new Error((d && d.error) || "Не удалось изменить рабочий стол");
      setDesktopList(d.widgets, d.desktopHidden, d.desktopError || "");
    }).catch((e) => {
      setDeskErr(errorText(e));
    });
  }

  /** Master switch from the desktop drawer: hide or show every pinned widget. */
  function setDeskHidden(nextHidden) {
    setDeskErr("");
    return post(API_DESKTOP, { op: "visibility", hidden: !!nextHidden }).then((d) => {
      setDesktopList(d.widgets, d.desktopHidden, d.desktopError || "");
    }).catch((e) => {
      setDeskErr(errorText(e));
    });
  }

  function toggleWidgetHidden(widget) {
    setDeskErr("");
    return post(API_DESKTOP, { op: "update", id: widget.id, patch: { hidden: !widget.hidden } }).then((d) => {
      setDesktopList(d.widgets, d.desktopHidden, d.desktopError || "");
    }).catch((e) => {
      setDeskErr(errorText(e));
    });
  }

  function removeWidget(widget) {
    setDeskErr("");
    return post(API_DESKTOP, { op: "remove", id: widget.id }).then((d) => {
      setDesktopList(d.widgets, d.desktopHidden, "");
    }).catch((e) => {
      setDeskErr(errorText(e));
    });
  }

  useEffect(() => {
    if (!drawerOpen || typeof window === "undefined" || !window.addEventListener) return undefined;
    function onKey(e) { if (e && e.key === "Escape") setDrawerOpen(false); }
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); };
  }, [drawerOpen]);

  function upsertTask(task) {
    setData((prev) => {
      const exists = prev.tasks.some((t) => t.id === task.id);
      return {
        tasks: exists ? prev.tasks.map((t) => (t.id === task.id ? task : t)) : prev.tasks.concat([task]),
        widgets: prev.widgets,
        desktop: prev.desktop,
        deskHidden: prev.deskHidden,
      };
    });
  }

  function dropTask(id) {
    setData((prev) => ({
      tasks: prev.tasks.filter((t) => t.id !== id),
      widgets: prev.widgets,
      desktop: prev.desktop.filter((w) => !(w.kind === "task" && w.refId === id)),
      deskHidden: prev.deskHidden,
    }));
  }

  function upsertWidget(widget) {
    setData((prev) => {
      const exists = prev.widgets.some((n) => n.id === widget.id);
      return {
        tasks: prev.tasks,
        widgets: exists ? prev.widgets.map((n) => (n.id === widget.id ? widget : n)) : prev.widgets.concat([widget]),
        desktop: prev.desktop,
        deskHidden: prev.deskHidden,
      };
    });
  }

  function dropWidget(id) {
    setData((prev) => ({
      tasks: prev.tasks,
      widgets: prev.widgets.filter((n) => n.id !== id),
      desktop: prev.desktop.filter((w) => !(w.kind === "widget" && w.refId === id)),
      deskHidden: prev.deskHidden,
    }));
  }

  function pickTab(next) {
    setTabState(next);
    try { window.localStorage.setItem("amadeus-notes-tab", next); } catch (e) {}
  }

  const tabs = [
    { value: "tasks", label: "Задачи", count: data.tasks.length, icon: <TaskAltRounded /> },
    { value: "widgets", label: "Виджеты", count: data.widgets.length, icon: <WidgetsRounded /> },
  ];

  const deskButton = (
    <Button
      variant="outlined"
      size="small"
      aria-label="Рабочий стол: виджеты и задачи"
      aria-expanded={drawerOpen ? "true" : "false"}
      title={data.deskHidden ? "Виджеты на рабочем столе скрыты" : "Виджеты на рабочем столе"}
      onClick={() => setDrawerOpen(!drawerOpen)}
      startIcon={<DesktopWindowsRounded sx={{ fontSize: 16 }} />}
      sx={{
        height: 36,
        px: 1.4,
        borderColor: drawerOpen ? alpha(primary, 0.5) : "custom.borderStrong",
        bgcolor: drawerOpen ? alpha(primary, 0.1) : "background.paper",
        color: drawerOpen ? "primary.main" : "text.primary",
        opacity: data.deskHidden ? 0.62 : 1,
        "&:hover": { borderColor: alpha(primary, 0.5), bgcolor: alpha(primary, 0.07) },
      }}
    >
      Рабочий стол
      {data.desktop.length ? (
        <Box
          component="span"
          aria-hidden="true"
          sx={{
            ml: 0.85,
            minWidth: 18,
            px: 0.6,
            py: 0.1,
            borderRadius: 999,
            fontSize: 10.5,
            fontWeight: 700,
            bgcolor: alpha(primary, 0.14),
            color: "primary.main",
          }}
        >
          {data.desktop.length}
        </Box>
      ) : null}
    </Button>
  );

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        gap: 2,
        width: "100%",
        maxWidth: 1240,
        mx: "auto",
        color: "text.primary",
        fontSize: 14,
        pb: 3,
      }}
    >
      {compact ? (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
          <PageTabs items={tabs} value={tab} onChange={pickTab} label="Разделы" />
          <Box sx={{ flex: 1 }} />
          {deskButton}
        </Box>
      ) : (
        <Paper
          sx={{
            position: "relative",
            overflow: "hidden",
            p: "18px 22px",
            borderRadius: 4,
            border: "1px solid",
            borderColor: "custom.panelBorder",
            bgcolor: "background.paper",
            backgroundImage: `radial-gradient(130% 170% at 0% 0%, ${alpha(primary, 0.15)} 0%, transparent 55%), linear-gradient(120deg, ${alpha(primary, 0.04)}, transparent 60%)`,
            boxShadow: theme.palette.custom.dark ? "0 1px 2px rgba(0,0,0,.3)" : "0 1px 2px rgba(15,17,21,.05)",
            display: "flex",
            alignItems: "center",
            gap: 2,
            flexWrap: "wrap",
          }}
        >
          <Box
            sx={{
              width: 48,
              height: 48,
              borderRadius: 3.25,
              flex: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#fff",
              background: `linear-gradient(140deg, ${primary}, #7c6cf6)`,
              boxShadow: `0 8px 22px ${alpha(primary, 0.35)}`,
              "& svg": { fontSize: 25 },
            }}
          >
            <ChecklistRtlRounded />
          </Box>
          <Box sx={{ minWidth: 0, flex: "1 1 260px" }}>
            <Typography variant="h2" sx={{ fontSize: 21, fontWeight: 800, letterSpacing: "-0.015em", lineHeight: 1.25, color: "text.primary" }}>
              Задачи и виджеты
            </Typography>
            <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.5, fontSize: 12.5, lineHeight: 1.5 }}>
              Канбан-доска в духе Jira и виджеты с разметкой — доступны и агенту через инструменты.
            </Typography>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", ml: "auto" }}>
            {deskButton}
            <PageTabs items={tabs} value={tab} onChange={pickTab} label="Разделы" />
          </Box>
        </Paper>
      )}

      {deskErr && !drawerOpen ? (
        <Alert severity="warning" onClose={() => setDeskErr("")}>{deskErr}</Alert>
      ) : null}

      {loadStatus === "loading" ? (
        <Box sx={{ py: 10, display: "flex", flexDirection: "column", alignItems: "center", gap: 1.5 }}>
          <CircularProgress size={22} thickness={5} />
          <Typography variant="body2" sx={{ color: "text.tertiary" }}>Загрузка…</Typography>
        </Box>
      ) : loadStatus === "error" ? (
        <EmptyState
          icon={<ErrorOutlineRounded />}
          title="Не удалось загрузить данные"
          hint={error}
          action={
            <Button variant="outlined" size="small" startIcon={<RefreshRounded sx={{ fontSize: 16 }} />} onClick={refresh}>
              Повторить
            </Button>
          }
        />
      ) : tab === "tasks" ? (
        <TasksTab
          tasks={data.tasks}
          upsertTask={upsertTask}
          dropTask={dropTask}
          desktop={data.desktop}
          toggleDesktop={toggleDesktop}
        />
      ) : (
        <WidgetsTab
          widgets={data.widgets}
          upsertWidget={upsertWidget}
          dropWidget={dropWidget}
          desktop={data.desktop}
          toggleDesktop={toggleDesktop}
        />
      )}

      <DesktopDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        pins={data.desktop}
        hidden={data.deskHidden}
        widgets={data.widgets}
        tasks={data.tasks}
        error={deskErr}
        onToggleHidden={setDeskHidden}
        onToggleWidget={toggleWidgetHidden}
        onRemoveWidget={removeWidget}
      />
    </Box>
  );
}

export function WidgetsApp(props) {
  const theme = useAppTheme();
  return (
    <ThemeProvider theme={theme}>
      <Workspace compact={!!(props && props.compact)} />
    </ThemeProvider>
  );
}

/** The Plugins page entry: a one-liner on the card and the workspace on its page. */
export function WidgetsPage(props) {
  if (props.view === "summary") {
    return "Канбан-доска задач в стиле Jira (типы, приоритеты, сроки, метки, комментарии, история) и виджеты в Markdown с диаграммами Mermaid и интерактивными блоками; виджеты и задачи можно вынести на рабочий стол Windows.";
  }
  return <WidgetsApp compact />;
}

/** Main-panel page: the same workspace rendered inside the application frame. */
export function WidgetsWorkspace() {
  return (
    <section className="an-main" data-amadeus-notes-page="true">
      <WidgetsApp />
    </section>
  );
}

/** The sidebar panel-row glyph for the matching `main` panel. */
export function WidgetsPanelIcon(props) {
  return <ChecklistRtlRounded sx={{ fontSize: (props && props.size) || 16 }} />;
}
