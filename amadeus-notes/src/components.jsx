// Small presentational building blocks shared by the tasks and widgets screens.
import { useTheme, alpha } from "@mui/material/styles";
import {
  Box, Chip, InputAdornment, LinearProgress, TextField, Tooltip, Typography,
} from "@mui/material";
import SearchRounded from "@mui/icons-material/SearchRounded";
import BugReportRounded from "@mui/icons-material/BugReportRounded";
import AutoAwesomeRounded from "@mui/icons-material/AutoAwesomeRounded";
import TaskAltRounded from "@mui/icons-material/TaskAltRounded";
import SubdirectoryArrowRightRounded from "@mui/icons-material/SubdirectoryArrowRightRounded";
import BlockRounded from "@mui/icons-material/BlockRounded";
import CheckCircleRounded from "@mui/icons-material/CheckCircleRounded";
import HourglassBottomRounded from "@mui/icons-material/HourglassBottomRounded";
import DesktopWindowsRounded from "@mui/icons-material/DesktopWindowsRounded";
import { PRIORITIES, PRIORITY_LABELS, PRIORITY_SIGNS, STATUS_LABELS, TYPE_LABELS, TYPES } from "./constants.js";
import { taskRelationInfo, checklistCounts } from "./utils.js";

export function statusColor(theme, status) {
  const c = theme.palette.custom;
  if (status === "in_progress") return c.statusInProgress;
  if (status === "review") return c.statusReview;
  if (status === "done") return c.statusDone;
  return c.statusTodo;
}

export function typeColor(theme, type) {
  const c = theme.palette.custom;
  if (type === "bug") return c.typeBug;
  if (type === "story") return c.typeStory;
  return c.typeTask;
}

export function typeIcon(type) {
  if (type === "bug") return <BugReportRounded />;
  if (type === "story") return <AutoAwesomeRounded />;
  return <TaskAltRounded />;
}

export function TypeIcon({ type, size }) {
  const theme = useTheme();
  const color = typeColor(theme, type);
  const icon = typeIcon(type);
  return (
    <Box component="span" sx={{ display: "inline-flex", color, fontSize: size || 16, flex: "none" }}>
      {size ? <Box component="span" sx={{ "& svg": { fontSize: size } }}>{icon}</Box> : icon}
    </Box>
  );
}

/** Compact tinted chip: icon + label in a soft colour of the tone. */
export function ToneChip({ color, icon, label, title, sx }) {
  return (
    <Chip
      size="small"
      icon={icon || undefined}
      label={label}
      title={title}
      sx={{
        height: 20,
        fontSize: 10.5,
        fontWeight: 700,
        borderRadius: "6px",
        bgcolor: alpha(color, 0.12),
        color,
        border: "1px solid " + alpha(color, 0.26),
        "& .MuiChip-icon": { color: "inherit", fontSize: 13, marginLeft: "5px", marginRight: "-2px" },
        "& .MuiChip-label": {
          paddingLeft: icon ? "3px" : "6px",
          paddingRight: "6px",
          display: "inline-flex",
          alignItems: "center",
          gap: "3px",
        },
        ...sx,
      }}
    />
  );
}

export function TypeChip({ type }) {
  const theme = useTheme();
  const value = TYPES.indexOf(type) >= 0 ? type : "task";
  return (
    <ToneChip
      color={typeColor(theme, value)}
      icon={typeIcon(value)}
      label={TYPE_LABELS[value]}
      title={"Тип: " + TYPE_LABELS[value]}
    />
  );
}

export function PriorityChip({ priority }) {
  const theme = useTheme();
  const value = PRIORITIES.indexOf(priority) >= 0 ? priority : "medium";
  const color = theme.palette.custom.priority[value] || theme.palette.custom.priority.medium;
  return (
    <ToneChip
      color={color}
      label={<>{PRIORITY_SIGNS[value] || "="} {PRIORITY_LABELS[value]}</>}
      title={"Приоритет: " + PRIORITY_LABELS[value]}
    />
  );
}

export function StatusChip({ status }) {
  const theme = useTheme();
  const color = statusColor(theme, status);
  return (
    <Chip
      size="small"
      title={"Статус: " + (STATUS_LABELS[status] || status)}
      label={
        <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
          <Box component="span" sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: color, flex: "none" }} />
          {STATUS_LABELS[status] || status}
        </Box>
      }
      sx={{
        height: 20,
        fontSize: 10.5,
        fontWeight: 700,
        borderRadius: "6px",
        bgcolor: alpha(color, 0.12),
        color,
        border: "1px solid " + alpha(color, 0.26),
        "& .MuiChip-label": { paddingLeft: "6px", paddingRight: "6px" },
      }}
    />
  );
}

export function StatusDot({ status, size, sx }) {
  const theme = useTheme();
  const s = size || 8;
  return (
    <Box
      component="span"
      sx={{ width: s, height: s, borderRadius: "50%", bgcolor: statusColor(theme, status), flex: "none", display: "inline-block", ...sx }}
    />
  );
}

export function ChecklistProgress({ task, small, sx }) {
  const check = checklistCounts(task);
  if (!check.total) return null;
  const pct = Math.round((check.done / check.total) * 100);
  const done = pct === 100;
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0, ...sx }} title={"Чек-лист: " + check.done + " из " + check.total}>
      <LinearProgress
        variant="determinate"
        value={pct}
        sx={{
          flex: 1,
          height: 5,
          maxWidth: small ? 170 : "none",
          "& .MuiLinearProgress-bar": { bgcolor: done ? "success.main" : "primary.main" },
        }}
      />
      <Typography
        component="span"
        variant="caption"
        sx={{ fontWeight: 700, color: done ? "success.main" : "text.secondary", fontVariantNumeric: "tabular-nums", fontSize: 11, flex: "none" }}
      >
        {check.done}/{check.total}
      </Typography>
    </Box>
  );
}

export function RelationChips({ task, tasks, sx }) {
  const theme = useTheme();
  const rel = taskRelationInfo(task, tasks || []);
  if (!rel.parent && !rel.deps.length && !rel.blocks.length) return null;
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, alignItems: "center", ...sx }}>
      {rel.parent ? (
        <ToneChip
          color={theme.palette.primary.main}
          icon={<SubdirectoryArrowRightRounded />}
          label={rel.parent}
          title="Родительская задача"
        />
      ) : null}
      {rel.deps.map((dep) => (
        <ToneChip
          key={"d" + dep.id}
          color={dep.done ? theme.palette.success.main : theme.palette.error.main}
          icon={dep.done ? <CheckCircleRounded /> : <BlockRounded />}
          label={dep.key}
          title={dep.done ? "Зависимость готова" : "Ждёт зависимость"}
        />
      ))}
      {rel.blocks.length ? (
        <ToneChip
          color={theme.palette.warning.main}
          icon={<HourglassBottomRounded />}
          label={rel.blocks.join(", ")}
          title="Блокирует задачи"
        />
      ) : null}
    </Box>
  );
}

export function DesktopMark({ sx }) {
  return (
    <Tooltip title="На рабочем столе">
      <Box
        component="span"
        sx={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 18,
          height: 18,
          borderRadius: "5px",
          color: "primary.main",
          bgcolor: (t) => alpha(t.palette.primary.main, 0.13),
          flex: "none",
          "& svg": { fontSize: 12 },
          ...sx,
        }}
      >
        <DesktopWindowsRounded />
      </Box>
    </Tooltip>
  );
}

export function EmptyState({ icon, title, hint, action }) {
  return (
    <Box
      sx={{
        py: 6,
        px: 3,
        borderRadius: "12px",
        border: "1px dashed",
        borderColor: "custom.borderStrong",
        bgcolor: "custom.panel",
        textAlign: "center",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 1,
      }}
    >
      {icon ? (
        <Box
          sx={{
            width: 52,
            height: 52,
            borderRadius: "50%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            bgcolor: (t) => alpha(t.palette.primary.main, 0.1),
            color: "primary.main",
            mb: 0.5,
            "& svg": { fontSize: 26 },
          }}
        >
          {icon}
        </Box>
      ) : null}
      {title ? <Typography variant="subtitle1">{title}</Typography> : null}
      {hint ? (
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 440 }}>
          {hint}
        </Typography>
      ) : null}
      {action ? <Box sx={{ mt: 1.5 }}>{action}</Box> : null}
    </Box>
  );
}

export function SectionLabel({ icon, children, end, sx }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1, minHeight: 26, ...sx }}>
      {icon ? <Box sx={{ display: "inline-flex", color: "text.secondary", "& svg": { fontSize: 17 } }}>{icon}</Box> : null}
      <Typography
        component="span"
        variant="overline"
        sx={{ color: "text.secondary", fontWeight: 700, fontSize: 11, letterSpacing: "0.06em", flex: 1 }}
      >
        {children}
      </Typography>
      {end || null}
    </Box>
  );
}

export function SearchField({ value, onChange, placeholder, startIcon, sx, inputSx, onKeyDown, autoFocus, name }) {
  return (
    <TextField
      size="small"
      placeholder={placeholder}
      value={value}
      autoFocus={autoFocus}
      name={name}
      onChange={(e) => onChange(e.target.value, e)}
      onKeyDown={onKeyDown}
      sx={{ flex: "1 1 220px", minWidth: 160, ...sx }}
      slotProps={{
        input: {
          startAdornment: startIcon === null ? undefined : (
            <InputAdornment position="start">
              {startIcon || <SearchRounded sx={{ fontSize: 18, color: "text.secondary" }} />}
            </InputAdornment>
          ),
          sx: { pl: 0.5, ...inputSx },
        },
        htmlInput: { "aria-label": placeholder },
      }}
    />
  );
}

/** Soft raised surface used for panels (toolbar, sidebar, editor). */
export const panelSx = {
  borderRadius: "12px",
  border: "1px solid",
  borderColor: "custom.panelBorder",
  bgcolor: "background.paper",
  boxShadow: "custom.cardShadow",
};
