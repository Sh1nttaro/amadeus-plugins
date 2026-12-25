// Slide-out panel ("шторка") that shows/hides pinned desktop windows (widgets and tasks).
import { alpha, useTheme } from "@mui/material/styles";
import {
  Alert, Box, Button, Drawer, IconButton, Paper, Switch, Tooltip, Typography,
} from "@mui/material";
import DesktopWindowsRounded from "@mui/icons-material/DesktopWindowsRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import VisibilityRounded from "@mui/icons-material/VisibilityRounded";
import VisibilityOffRounded from "@mui/icons-material/VisibilityOffRounded";
import DescriptionRounded from "@mui/icons-material/DescriptionRounded";
import TaskAltRounded from "@mui/icons-material/TaskAltRounded";
import AddRounded from "@mui/icons-material/AddRounded";
import RemoveRounded from "@mui/icons-material/RemoveRounded";
import { WIDGET_COLOR_VALUES } from "./constants.js";

// Desktop window size limits, the same range as lib/store.js and the companion.
const PIN_MIN_W = 240;
const PIN_MAX_W = 900;
const PIN_MIN_H = 120;
const PIN_MAX_H = 900;
const PIN_STEP = 20;
const PIN_DEFAULT_SIZE = { widget: { w: 340, h: 220 }, task: { w: 320, h: 180 } };

function pinNumber(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : fallback;
}

function PinStepButton({ label, onClick, children }) {
  return (
    <Tooltip title={label}>
      <IconButton
        size="small"
        aria-label={label}
        onClick={onClick}
        sx={{
          width: 24,
          height: 24,
          p: 0,
          borderRadius: "6px",
          color: "text.secondary",
          "& svg": { fontSize: 14 },
          "&:hover": { color: "primary.main", bgcolor: "custom.hover" },
        }}
      >
        {children}
      </IconButton>
    </Tooltip>
  );
}

/** Size controls of one pinned window: width and height steppers + «Авто» (height by content). */
function PinSizeRow(props) {
  const theme = useTheme();
  const primary = primaryColor(theme);
  const pin = props.pin;
  const isWidget = pin.kind === "widget";
  const fallback = isWidget ? PIN_DEFAULT_SIZE.widget : PIN_DEFAULT_SIZE.task;
  const w = pinNumber(pin.w, fallback.w);
  const h = pinNumber(pin.h, fallback.h);
  const autoH = pin.autoH !== false;

  function stepWidth(delta) {
    const next = Math.min(PIN_MAX_W, Math.max(PIN_MIN_W, w + delta));
    if (next !== w) props.onPatchPin(pin, { w: next });
  }
  function stepHeight(delta) {
    const next = Math.min(PIN_MAX_H, Math.max(PIN_MIN_H, h + delta));
    // Touching the height always switches the window to a manual height.
    props.onPatchPin(pin, { h: next, autoH: false });
  }

  return (
    <Box
      data-pin-size={pin.id}
      sx={{ display: "flex", alignItems: "center", gap: "2px", flexWrap: "wrap", mt: "6px", pl: "42px" }}
    >
      <Typography component="span" variant="caption" sx={{ color: "text.caption", fontSize: 10.5, fontWeight: 700, mr: "2px" }}>
        Ш
      </Typography>
      <PinStepButton label="Уменьшить ширину окна" onClick={() => stepWidth(-PIN_STEP)}>
        <RemoveRounded />
      </PinStepButton>
      <Typography component="span" sx={{ minWidth: 28, textAlign: "center", fontSize: 11.5, fontWeight: 600, fontVariantNumeric: "tabular-nums", color: "text.secondary" }}>
        {w}
      </Typography>
      <PinStepButton label="Увеличить ширину окна" onClick={() => stepWidth(PIN_STEP)}>
        <AddRounded />
      </PinStepButton>
      <Box sx={{ width: 8 }} />
      <Typography component="span" variant="caption" sx={{ color: "text.caption", fontSize: 10.5, fontWeight: 700, mr: "2px" }}>
        В
      </Typography>
      <PinStepButton label="Уменьшить высоту окна" onClick={() => stepHeight(-PIN_STEP)}>
        <RemoveRounded />
      </PinStepButton>
      <Typography component="span" sx={{ minWidth: 28, textAlign: "center", fontSize: 11.5, fontWeight: 600, fontVariantNumeric: "tabular-nums", color: "text.secondary" }}>
        {h}
      </Typography>
      <PinStepButton label="Увеличить высоту окна" onClick={() => stepHeight(PIN_STEP)}>
        <AddRounded />
      </PinStepButton>
      <Box sx={{ flex: 1 }} />
      <Button
        size="small"
        aria-label="Высота по содержимому"
        aria-pressed={autoH ? "true" : "false"}
        title={autoH ? "Высота подстраивается под содержимое" : "Вернуть высоту по содержимому"}
        disabled={autoH}
        onClick={() => props.onPatchPin(pin, { autoH: true })}
        sx={{
          height: 24,
          minWidth: 0,
          px: "7px",
          fontSize: 11,
          fontWeight: 700,
          lineHeight: 1,
          color: autoH ? "primary.main" : "text.secondary",
          bgcolor: autoH ? alpha(primary, 0.1) : "transparent",
          "&.Mui-disabled": { color: "primary.main", opacity: 0.75 },
        }}
      >
        Авто
      </Button>
      <Typography component="span" variant="caption" sx={{ display: "block", width: "100%", mt: "2px", color: "text.caption", fontSize: 10.5 }}>
        {w} × {h}{autoH ? " · высота по содержимому" : ""}
      </Typography>
    </Box>
  );
}

function primaryColor(theme) {
  return theme && theme.palette && theme.palette.primary ? theme.palette.primary.main : "#4d6bfe";
}

export function DesktopDrawer(props) {
  const theme = useTheme();
  const primary = theme.palette.primary.main;
  if (!props.open) return null;

  const pins = props.pins || [];
  const widgets = props.widgets || [];
  const tasks = props.tasks || [];
  const hidden = !!props.hidden;

  function widgetById(id) {
    for (let i = 0; i < widgets.length; i += 1) if (widgets[i].id === id) return widgets[i];
    return null;
  }
  function taskById(id) {
    for (let i = 0; i < tasks.length; i += 1) if (tasks[i].id === id) return tasks[i];
    return null;
  }

  let shown = 0;
  for (let i = 0; i < pins.length; i += 1) if (!pins[i].hidden) shown += 1;
  const masterSub = hidden
    ? "Скрыто — закреплённые окна не мешают"
    : pins.length
      ? shown + " из " + pins.length + " окон на экране"
      : "Пока ничего не закреплено";

  return (
    <Drawer
      anchor="right"
      open
      onClose={props.onClose}
      slotProps={{
        paper: {
          sx: {
            width: 388,
            maxWidth: "94vw",
            bgcolor: "background.paper",
            borderLeft: "1px solid",
            borderColor: "custom.border",
            display: "flex",
            flexDirection: "column",
            boxShadow: theme.palette.custom.dark
              ? "-18px 0 48px rgba(0,0,0,.5)"
              : "-18px 0 48px rgba(15,17,21,.16)",
          },
        },
      }}
      ModalProps={{ "aria-label": "Рабочий стол" }}
    >
      {/* header */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, px: 2.25, pt: 2, pb: 1.5 }}>
        <Box
          sx={{
            width: 32,
            height: 32,
            borderRadius: "8px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "primary.main",
            bgcolor: alpha(primary, 0.12),
            "& svg": { fontSize: 18 },
          }}
        >
          <DesktopWindowsRounded />
        </Box>
        <Typography component="div" variant="h4" sx={{ fontWeight: 750, fontSize: 15.5, flex: 1, letterSpacing: "-0.01em" }}>
          Рабочий стол
        </Typography>
        <Tooltip title="Закрыть">
          <IconButton aria-label="Закрыть шторку" onClick={props.onClose} size="small" sx={{ color: "text.secondary" }}>
            <CloseRounded sx={{ fontSize: 19 }} />
          </IconButton>
        </Tooltip>
      </Box>

      {/* master switch */}
      <Paper
        sx={{
          mx: "18px",
          mb: "10px",
          p: "12px",
          display: "flex",
          alignItems: "center",
          gap: "12px",
          borderRadius: "10px",
          border: "1px solid",
          borderColor: hidden ? "custom.panelBorder" : alpha(primary, 0.32),
          bgcolor: hidden ? "custom.panel" : alpha(primary, 0.07),
          boxShadow: "none",
        }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography component="div" variant="body2" sx={{ fontWeight: 600, fontSize: 13 }}>
            Показывать на рабочем столе
          </Typography>
          <Typography component="div" variant="caption" sx={{ color: "text.tertiary", fontSize: 11.5, mt: 0.25 }}>
            {masterSub}
          </Typography>
        </Box>
        <Switch
          checked={!hidden}
          onChange={() => props.onToggleHidden(!hidden)}
          title={hidden ? "Включить виджеты" : "Выключить виджеты"}
          inputProps={{ "aria-label": "Показывать виджеты и задачи на рабочем столе" }}
        />
      </Paper>

      {props.error ? (
        <Alert severity="error" sx={{ mx: 2.25, mb: 1.25 }}>{props.error}</Alert>
      ) : null}

      {/* pins */}
      <Box sx={{ flex: 1, overflowY: "auto", px: 2.25, py: 0.5, display: "flex", flexDirection: "column", gap: 1 }}>
        {pins.length === 0 ? (
          <Box
            sx={{
              mt: 1,
              p: 3,
              borderRadius: 2.5,
              border: "1px dashed",
              borderColor: "custom.borderStrong",
              textAlign: "center",
              color: "text.tertiary",
              fontSize: 12.5,
              lineHeight: 1.55,
            }}
          >
            Ничего не закреплено. Откройте виджет или задачу и нажмите «На рабочий стол».
          </Box>
        ) : (
          pins.map((w) => {
            const isWidget = w.kind === "widget";
            const item = isWidget ? widgetById(w.refId) : taskById(w.refId);
            const title = item ? (item.title || item.key || "Без названия") : "Элемент удалён";
            const sub = isWidget
              ? (item && item.tags && item.tags.length ? "Виджет · " + item.tags.join(", ") : "Виджет")
              : (item && item.key ? "Задача · " + item.key : "Задача");
            const color = isWidget && item ? WIDGET_COLOR_VALUES[item.color] || "" : "";
            const off = w.hidden === true || hidden;
            return (
              <Paper
                key={w.id}
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  p: "10px",
                  borderRadius: "10px",
                  border: "1px solid",
                  borderColor: "custom.panelBorder",
                  bgcolor: off ? "custom.panel" : "background.paper",
                  boxShadow: "custom.cardShadow",
                  opacity: off ? 0.62 : 1,
                  transition: "opacity .15s, background-color .15s",
                }}
              >
                <Box sx={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <Box
                    sx={{
                      width: 32,
                      height: 32,
                      flex: "none",
                      borderRadius: "8px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      bgcolor: color ? alpha(color, 0.16) : "custom.hover",
                      color: color || "text.secondary",
                      "& svg": { fontSize: 17 },
                    }}
                  >
                    {isWidget ? <DescriptionRounded /> : <TaskAltRounded />}
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography
                      component="div"
                      variant="body2"
                      title={title}
                      sx={{ fontWeight: 600, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                    >
                      {title}
                    </Typography>
                    <Typography component="div" variant="caption" sx={{ color: "text.tertiary", fontSize: 11.5, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {sub}
                    </Typography>
                  </Box>
                  <Tooltip title={w.hidden ? "Показать виджет" : "Скрыть виджет"}>
                    <IconButton
                      size="small"
                      aria-label={w.hidden ? "Показать виджет" : "Скрыть виджет"}
                      aria-pressed={w.hidden ? "false" : "true"}
                      onClick={() => props.onToggleWidget(w)}
                      sx={{
                        color: w.hidden ? "text.tertiary" : "primary.main",
                        bgcolor: w.hidden ? "transparent" : alpha(primary, 0.1),
                        "&:hover": { bgcolor: w.hidden ? "custom.hover" : alpha(primary, 0.16) },
                      }}
                    >
                      {w.hidden === true ? <VisibilityOffRounded sx={{ fontSize: 17 }} /> : <VisibilityRounded sx={{ fontSize: 17 }} />}
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Убрать с рабочего стола">
                    <IconButton
                      size="small"
                      aria-label="Убрать с рабочего стола"
                      onClick={() => props.onRemoveWidget(w)}
                      sx={{ color: "text.tertiary", "&:hover": { color: "error.main", bgcolor: alpha(theme.palette.error.main, 0.1) } }}
                    >
                      <CloseRounded sx={{ fontSize: 17 }} />
                    </IconButton>
                  </Tooltip>
                </Box>
                <PinSizeRow pin={w} onPatchPin={props.onPatchPin} />
              </Paper>
            );
          })
        )}
      </Box>

      {/* footer */}
      <Box
        sx={{
          px: 2.25,
          py: 1.5,
          borderTop: "1px solid",
          borderColor: "custom.border",
          color: "text.caption",
          fontSize: 11,
          lineHeight: 1.5,
        }}
      >
        Выключенные окна остаются закреплёнными — включите их снова здесь или кнопкой в виджете и задаче.
      </Box>
    </Drawer>
  );
}
