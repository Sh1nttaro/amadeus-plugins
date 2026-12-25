// Tasks screen: Kanban board + list, filters, bulk actions, task dialog.
import { Fragment, useMemo, useState } from "react";
import { alpha, useTheme } from "@mui/material/styles";
import {
  Alert, Avatar, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent,
  DialogTitle, Divider, IconButton, Menu, MenuItem, Paper, Select, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, TableSortLabel, TextField, ToggleButton,
  ToggleButtonGroup, Tooltip, Typography,
} from "@mui/material";
import AddRounded from "@mui/icons-material/AddRounded";
import MoreHorizRounded from "@mui/icons-material/MoreHorizRounded";
import EventRounded from "@mui/icons-material/EventRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import InboxRounded from "@mui/icons-material/InboxRounded";
import ViewKanbanRounded from "@mui/icons-material/ViewKanbanRounded";
import TableRowsRounded from "@mui/icons-material/TableRowsRounded";
import Inventory2Outlined from "@mui/icons-material/Inventory2Outlined";
import DesktopWindowsRounded from "@mui/icons-material/DesktopWindowsRounded";
import { API_TASKS } from "./constants.js";
import {
  PRIORITIES, PRIORITY_LABELS, STATUSES, STATUS_LABELS, TYPE_LABELS, TYPES,
} from "./constants.js";
import { post, errorText } from "./api.js";
import { MdView } from "./markdown.jsx";
import {
  addDaysStr, checklistCounts, draftBlockers, formatFieldValue, fmtDateTime, initials,
  sortColumnTasks, sortListTasks, todayStr, taskRelationInfo,
} from "./utils.js";
import {
  ChecklistProgress, DesktopMark, EmptyState, PriorityChip, RelationChips, SearchField,
  StatusChip, StatusDot, TypeChip, TypeIcon, panelSx, statusColor, typeColor,
} from "./components.jsx";

function stopEvent(e) { if (e && e.stopPropagation) e.stopPropagation(); }

// ------------------------------------------------------------------ selects
export function SelectField({ value, onChange, options, ariaLabel, title, sx, minWidth = 130 }) {
  return (
    <Select
      native
      size="small"
      value={value}
      title={title}
      onChange={(e) => onChange(e.target.value)}
      inputProps={{ "aria-label": ariaLabel }}
      sx={{ minWidth, borderRadius: "8px", bgcolor: "background.paper", fontSize: 12.5, height: 34, ...sx }}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>{option.label}</option>
      ))}
    </Select>
  );
}

export function LabeledSelect({ label, value, onChange, options, ariaLabel, title, sx }) {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5, minWidth: 0, ...sx }}>
      <Typography component="span" variant="caption" sx={{ color: "text.secondary", fontWeight: 600, fontSize: 11.5 }}>
        {label}
      </Typography>
      <SelectField
        value={value}
        onChange={onChange}
        options={options}
        ariaLabel={ariaLabel || label}
        title={title}
        sx={{ minWidth: 0, width: "100%" }}
      />
    </Box>
  );
}

// ------------------------------------------------------------------ toolbar bits
function StatPill({ label, value, tone, title }) {
  const theme = useTheme();
  const color = tone === "danger"
    ? theme.palette.error.main
    : tone === "info" ? theme.palette.primary.main : theme.palette.text.secondary;
  return (
    <Box
      title={title}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: "5px",
        height: 26,
        px: "9px",
        borderRadius: "7px",
        bgcolor: tone === "danger" ? alpha(color, 0.1) : tone === "info" ? alpha(color, 0.1) : "custom.panel",
      }}
    >
      <Typography component="span" variant="caption" sx={{ color: tone === "danger" ? color : "text.secondary", fontWeight: 600, fontSize: 11.5 }}>
        {label}
      </Typography>
      <Typography
        component="span"
        variant="body2"
        sx={{ fontWeight: 800, color, fontSize: 12.5, fontVariantNumeric: "tabular-nums" }}
      >
        {value}
      </Typography>
    </Box>
  );
}

const QUICK_FILTERS = [
  { value: "", label: "Все" },
  { value: "overdue", label: "Просроченные" },
  { value: "soon", label: "Сегодня/скоро" },
  { value: "no-due", label: "Без срока" },
];

// ------------------------------------------------------------------ task card
export function TaskCard(props) {
  const task = props.task;
  const theme = useTheme();
  const primary = theme.palette.primary.main;
  const overdue = task.due && task.status !== "done" && task.due < todayStr();
  const selected = !!props.selected;
  const [dropPos, setDropPos] = useState("");

  return (
    <Paper
      component="div"
      draggable
      onClick={() => props.onOpen(task)}
      onDragStart={(e) => {
        try { e.dataTransfer.setData("text/plain", task.id); e.dataTransfer.effectAllowed = "move"; } catch (err) {}
      }}
      onDragOver={(e) => {
        e.preventDefault();
        stopEvent(e);
        let pos = "before";
        try {
          if (e.currentTarget && e.currentTarget.getBoundingClientRect) {
            const rect = e.currentTarget.getBoundingClientRect();
            pos = e.clientY > rect.top + rect.height / 2 ? "after" : "before";
          }
        } catch (err) {}
        if (dropPos !== pos) setDropPos(pos);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget || !e.currentTarget.contains || !e.currentTarget.contains(e.relatedTarget)) setDropPos("");
      }}
      onDragEnd={() => setDropPos("")}
      onDrop={(e) => {
        e.preventDefault();
        stopEvent(e);
        const pos = dropPos || "before";
        setDropPos("");
        let id = "";
        try { id = e.dataTransfer.getData("text/plain"); } catch (err) {}
        if (id && props.onDropCard) props.onDropCard(id, task.id, pos, task.status);
      }}
      sx={{
        p: "9px 8px 10px 11px",
        borderRadius: "10px",
        border: "1px solid",
        borderColor: selected ? alpha(primary, 0.5) : "custom.panelBorder",
        bgcolor: selected ? alpha(primary, 0.05) : "background.paper",
        cursor: "pointer",
        transition: "box-shadow .14s, border-color .14s, background-color .14s",
        boxShadow: "custom.cardShadow",
        "&:hover": {
          borderColor: selected ? alpha(primary, 0.6) : "custom.borderStrong",
          boxShadow: "custom.cardShadowHover",
          "& .an-card-check": { opacity: 1 },
        },
        "&:focus-within .an-card-check": { opacity: 1 },
        ...(dropPos === "before" ? { boxShadow: `inset 0 3px 0 0 ${primary}` } : {}),
        ...(dropPos === "after" ? { boxShadow: `inset 0 -3px 0 0 ${primary}` } : {}),
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: "6px", minWidth: 0 }}>
        <Checkbox
          size="small"
          className="an-card-check"
          checked={selected}
          title="Выбрать задачу"
          onClick={stopEvent}
          onChange={(e) => { if (props.onToggleSelect) props.onToggleSelect(task.id, e.target.checked); }}
          inputProps={{ "aria-label": "Выбрать задачу" }}
          sx={{ p: "2px", ml: "-4px", opacity: selected ? 1 : 0, transition: "opacity .12s" }}
        />
        <TypeChip type={task.type} />
        <Typography
          component="span"
          variant="caption"
          sx={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", fontWeight: 700, color: "text.tertiary", fontSize: 11.5 }}
        >
          {task.key}
        </Typography>
        {props.onDesktop ? <DesktopMark /> : null}
        <Box sx={{ flex: 1 }} />
        <PriorityChip priority={task.priority} />
        <Tooltip title="Действия с задачей">
          <IconButton
            size="small"
            aria-label="Действия с задачей"
            onClick={(e) => { e.stopPropagation(); if (props.onMenuOpen) props.onMenuOpen(task.id, e.currentTarget); }}
            sx={{ p: 0.35, color: "text.tertiary", "&:hover": { color: "text.primary" } }}
          >
            <MoreHorizRounded sx={{ fontSize: 18 }} />
          </IconButton>
        </Tooltip>
      </Box>

      <Typography
        sx={{ mt: "6px", fontSize: 14, fontWeight: 600, lineHeight: 1.35, color: "text.primary", overflowWrap: "anywhere" }}
      >
        {task.title}
      </Typography>

      <ChecklistProgress task={task} sx={{ mt: "7px" }} />
      <RelationChips task={task} tasks={props.tasks} sx={{ mt: "6px" }} />

      {(task.labels && task.labels.length) || task.due || task.assignee ? (
        <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "4px", mt: "8px" }}>
          {(task.labels || []).slice(0, 3).map((label, index) => (
            <Chip
              key={"l" + index}
              label={label}
              size="small"
              sx={{ height: 19, fontSize: 10.5, fontWeight: 600, borderRadius: "5px", bgcolor: "custom.hover", color: "text.secondary" }}
            />
          ))}
          <Box sx={{ flex: 1 }} />
          {task.due ? (
            <Box
              sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: 0.4,
                fontSize: 11.5,
                fontWeight: 600,
                color: overdue ? "error.main" : "text.tertiary",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              <EventRounded sx={{ fontSize: 13 }} />
              {task.due}
            </Box>
          ) : null}
          {task.assignee ? (
            <Tooltip title={task.assignee}>
              <Avatar sx={{ width: 20, height: 20, fontSize: 9.5, bgcolor: alpha(primary, 0.16), color: "primary.main" }}>
                {initials(task.assignee)}
              </Avatar>
            </Tooltip>
          ) : null}
        </Box>
      ) : null}
    </Paper>
  );
}

// ------------------------------------------------------------------ board column
export function BoardColumn(props) {
  const theme = useTheme();
  const primary = theme.palette.primary.main;
  const [quick, setQuick] = useState("");
  const [over, setOver] = useState(false);
  const status = props.status;
  const color = statusColor(theme, status);

  return (
    <Box
      onDragOver={(e) => { e.preventDefault(); if (!over) setOver(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        let id = "";
        try { id = e.dataTransfer.getData("text/plain"); } catch (err) {}
        if (id && props.onMove) props.onMove(id, status);
      }}
      sx={{
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
        borderRadius: "12px",
        border: "1px solid",
        borderColor: over ? alpha(primary, 0.5) : "custom.panelBorder",
        borderTop: `3px solid ${color}`,
        bgcolor: over ? alpha(primary, 0.05) : "custom.columnBg",
        transition: "background-color .15s, border-color .15s",
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: "7px",
          px: "12px",
          py: "8px",
          bgcolor: alpha(color, 0.1),
          borderBottom: "1px solid",
          borderColor: alpha(color, 0.16),
          borderRadius: "8px 8px 0 0",
        }}
      >
        <StatusDot status={status} size={8} />
        <Typography component="span" variant="subtitle2" sx={{ fontWeight: 800, fontSize: 12.5, flex: 1, letterSpacing: "0.01em", color: "text.primary" }}>
          {STATUS_LABELS[status]}
        </Typography>
        <Box
          component="span"
          sx={{
            minWidth: 20,
            px: "6px",
            py: "1px",
            borderRadius: "6px",
            bgcolor: alpha(color, 0.16),
            color,
            fontSize: 11,
            fontWeight: 800,
            textAlign: "center",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {props.tasks.length}
        </Box>
        <Tooltip title="Новая задача в этой колонке">
          <IconButton
            size="small"
            aria-label="Новая задача в этой колонке"
            onClick={() => props.onOpenCreate(status)}
            sx={{ p: "3px", color: "text.secondary", "&:hover": { color: "primary.main", bgcolor: alpha(primary, 0.12) } }}
          >
            <AddRounded sx={{ fontSize: 18 }} />
          </IconButton>
        </Tooltip>
      </Box>

      <Box sx={{ display: "flex", flexDirection: "column", gap: "8px", p: "8px", flex: 1, minHeight: 62 }}>
        {props.tasks.length ? (
          props.tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              tasks={props.allTasks}
              onOpen={props.onOpen}
              desktop={props.desktopIds && props.desktopIds.indexOf(task.id) >= 0}
              onDesktop={props.desktopIds && props.desktopIds.indexOf(task.id) >= 0}
              selected={props.selectedIds && props.selectedIds.indexOf(task.id) >= 0}
              onToggleSelect={props.onToggleSelect}
              onDropCard={props.onDropCard}
              onMenuOpen={props.onMenuOpen}
            />
          ))
        ) : (
          <Box sx={{ py: "14px", textAlign: "center", fontSize: 12, color: "text.tertiary" }}>
            Нет задач
          </Box>
        )}
      </Box>

      <Box sx={{ px: "8px", pb: "8px" }}>
        <TextField
          fullWidth
          placeholder="Быстро добавить…"
          value={quick}
          onChange={(e) => setQuick(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && quick.trim()) {
              const title = quick.trim();
              setQuick("");
              props.onQuickAdd(title, status);
            }
          }}
          slotProps={{ htmlInput: { "aria-label": "Быстро добавить…" } }}
          sx={{
            "& .MuiOutlinedInput-root": { bgcolor: "background.paper", borderRadius: "8px" },
            "& .MuiInputBase-input": { fontSize: 12.5, py: "6px" },
          }}
        />
      </Box>
    </Box>
  );
}

// ------------------------------------------------------------------ task list (table)
export function TaskTable(props) {
  const today = todayStr();
  const theme = useTheme();
  const primary = theme.palette.primary.main;
  const selectedIds = props.selectedIds || [];
  const columns = [
    { key: "", label: "" },
    { key: "key", label: "Ключ" },
    { key: "type", label: "Тип" },
    { key: "title", label: "Название" },
    { key: "status", label: "Статус" },
    { key: "priority", label: "Приоритет" },
    { key: "due", label: "Срок" },
    { key: "assignee", label: "Исполнитель" },
    { key: "labels", label: "Метки" },
    { key: "relations", label: "Связи" },
    { key: "updated", label: "Обновлено" },
    { key: "actions", label: "" },
  ];
  const sort = props.sort || { key: "order", dir: "asc" };

  return (
    <Paper sx={{ ...panelSx, overflow: "hidden" }}>
      <TableContainer>
        <Table size="small" aria-label="Задачи">
          <TableHead>
            <TableRow>
              {columns.map((col) => {
                if (col.key === "") {
                  return (
                    <TableCell key="check" padding="checkbox" sx={{ width: 42 }}>
                      <Checkbox
                        size="small"
                        checked={!!props.allSelected}
                        title="Выбрать все"
                        onChange={(e) => { if (props.onToggleAll) props.onToggleAll(e.target.checked); }}
                        inputProps={{ "aria-label": "Выбрать все" }}
                      />
                    </TableCell>
                  );
                }
                if (!col.key || col.key === "relations" || col.key === "actions") {
                  return (
                    <TableCell key={col.key || col.label} align={col.key === "actions" ? "right" : "left"} sx={{ width: col.key === "actions" ? 44 : undefined }}>
                      {col.label}
                    </TableCell>
                  );
                }
                return (
                  <TableCell key={col.key} sortDirection={sort.key === col.key ? sort.dir : false}>
                    <TableSortLabel
                      active={sort.key === col.key}
                      direction={sort.key === col.key ? sort.dir : "asc"}
                      onClick={() => { if (props.onSort) props.onSort(col.key); }}
                      title="Сортировать по этому столбцу"
                      sx={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.045em", textTransform: "uppercase" }}
                    >
                      {col.label}
                    </TableSortLabel>
                  </TableCell>
                );
              })}
            </TableRow>
          </TableHead>
          <TableBody>
            {props.tasks.map((task) => {
              const overdue = task.due && task.status !== "done" && task.due < today;
              const onDesktop = props.desktopIds && props.desktopIds.indexOf(task.id) >= 0;
              const selected = selectedIds.indexOf(task.id) >= 0;
              return (
                <TableRow
                  key={task.id}
                  hover
                  selected={selected}
                  onClick={() => props.onOpen(task)}
                  sx={{
                    cursor: "pointer",
                    "&.Mui-selected": { bgcolor: alpha(primary, 0.08) },
                    "&.Mui-selected:hover": { bgcolor: alpha(primary, 0.12) },
                    "&:last-child td": { borderBottom: 0 },
                  }}
                >
                  <TableCell padding="checkbox" onClick={stopEvent}>
                    <Checkbox
                      size="small"
                      checked={selected}
                      title="Выбрать задачу"
                      onClick={stopEvent}
                      onChange={(e) => { if (props.onToggleSelect) props.onToggleSelect(task.id, e.target.checked); }}
                      inputProps={{ "aria-label": "Выбрать задачу" }}
                    />
                  </TableCell>
                  <TableCell>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                      <Typography
                        component="span"
                        variant="caption"
                        sx={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", fontWeight: 700, color: "text.secondary", fontSize: 11.5 }}
                      >
                        {task.key}
                      </Typography>
                      {onDesktop ? <DesktopMark /> : null}
                    </Box>
                  </TableCell>
                  <TableCell><TypeChip type={task.type} /></TableCell>
                  <TableCell sx={{ maxWidth: 280 }}>
                    <Typography sx={{ fontSize: 13.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={task.title}>
                      {task.title}
                    </Typography>
                    <ChecklistProgress task={task} small sx={{ mt: 0.5, maxWidth: 170 }} />
                  </TableCell>
                  <TableCell onClick={stopEvent}>
                    <SelectField
                      value={task.status}
                      onChange={(value) => { if (props.onStatusChange) props.onStatusChange(task, value); }}
                      options={STATUSES.map((status) => ({ value: status, label: STATUS_LABELS[status] }))}
                      ariaLabel={"Статус задачи " + task.key}
                      title="Сменить статус"
                      minWidth={118}
                      sx={{ height: 30, fontSize: 12.5 }}
                    />
                  </TableCell>
                  <TableCell><PriorityChip priority={task.priority} /></TableCell>
                  <TableCell>
                    <Typography component="span" variant="body2" sx={{ fontSize: 12.5, fontWeight: overdue ? 600 : 400, color: overdue ? "error.main" : "text.tertiary", fontVariantNumeric: "tabular-nums" }}>
                      {task.due || "—"}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography component="span" variant="body2" sx={{ fontSize: 12.5, color: task.assignee ? "text.secondary" : "text.caption" }}>
                      {task.assignee || "—"}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.4 }}>
                      {(task.labels || []).slice(0, 3).map((label, index) => (
                        <Chip
                          key={index}
                          label={label}
                          size="small"
                          sx={{ height: 19, fontSize: 10.5, fontWeight: 600, borderRadius: "5px", bgcolor: "custom.hover", color: "text.secondary" }}
                        />
                      ))}
                    </Box>
                  </TableCell>
                  <TableCell><RelationChips task={task} tasks={props.allTasks} /></TableCell>
                  <TableCell>
                    <Typography component="span" variant="caption" sx={{ color: "text.tertiary", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                      {fmtDateTime(task.updated)}
                    </Typography>
                  </TableCell>
                  <TableCell align="right" onClick={stopEvent}>
                    <Tooltip title="Действия с задачей">
                      <IconButton
                        size="small"
                        aria-label={"Действия с задачей " + task.key}
                        onClick={(e) => { e.stopPropagation(); if (props.onMenuOpen) props.onMenuOpen(task.id, e.currentTarget); }}
                        sx={{ color: "text.tertiary", "&:hover": { color: "text.primary" } }}
                      >
                        <MoreHorizRounded sx={{ fontSize: 18 }} />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}

// ------------------------------------------------------------------ task actions menu
export function TaskMenuItems({ task, onDesktop, confirmDelete, onAction }) {
  function item(label, action, value, danger) {
    return (
      <MenuItem
        key={action + (value || "")}
        onClick={(e) => { e.stopPropagation(); onAction(action, value); }}
        sx={danger ? { color: "error.main", "& .MuiSvgIcon-root": { color: "error.main" } } : undefined}
      >
        {label}
      </MenuItem>
    );
  }
  const out = STATUSES.filter((status) => status !== task.status).map((status) => (
    item("→ " + STATUS_LABELS[status], "status", status)
  ));
  out.push(<Divider key="sep" sx={{ my: 0.5 }} />);
  out.push(item(onDesktop ? "Убрать с рабочего стола" : "На рабочий стол", "desktop"));
  out.push(item("Дублировать", "duplicate"));
  out.push(item(task.archived ? "Вернуть из архива" : "В архив", "archive"));
  out.push(item(confirmDelete ? "Точно удалить?" : "Удалить", "delete", undefined, true));
  return out;
}

// ------------------------------------------------------------------ task dialog
export function TaskModal(props) {
  const editing = props.task || null;
  const initial = editing || {
    title: "", description: "", type: "task", status: props.defaultStatus || "todo",
    priority: "medium", labels: [], due: "", assignee: "", checklist: [], parent: "", dependsOn: [],
  };
  function cloneChecklist(list) {
    return (Array.isArray(list) ? list : []).map((item) => ({
      id: item && item.id ? item.id : "",
      text: item && item.text ? item.text : "",
      done: !!(item && item.done),
    }));
  }
  const [draft, setDraft] = useState(() => ({
    title: initial.title || "",
    description: initial.description || "",
    type: initial.type || "task",
    status: initial.status || "todo",
    priority: initial.priority || "medium",
    labels: (initial.labels || []).join(", "),
    due: initial.due || "",
    assignee: initial.assignee || "",
    checklist: cloneChecklist(initial.checklist),
    parent: initial.parent || "",
    dependsOn: (initial.dependsOn || []).slice(),
  }));
  const [preview, setPreview] = useState(false);
  const [comment, setComment] = useState("");
  const [newItem, setNewItem] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const theme = useTheme();
  const primary = theme.palette.primary.main;

  function set(field, value) {
    setDraft((prev) => {
      const next = Object.assign({}, prev);
      next[field] = value;
      return next;
    });
  }

  function addChecklistItem() {
    const text = newItem.trim();
    if (!text) return;
    set("checklist", draft.checklist.concat([{ id: "", text, done: false }]));
    setNewItem("");
  }

  function updateChecklistItem(index, patch) {
    set("checklist", draft.checklist.map((item, i) => (i === index ? Object.assign({}, item, patch) : item)));
  }

  function removeChecklistItem(index) {
    set("checklist", draft.checklist.filter((_item, i) => i !== index));
  }

  function addDependency(id) {
    if (!id || draft.dependsOn.indexOf(id) >= 0) return;
    set("dependsOn", draft.dependsOn.concat([id]));
  }

  function removeDependency(id) {
    set("dependsOn", draft.dependsOn.filter((x) => x !== id));
  }

  function save() {
    if (!draft.title.trim()) { setError("Введите название задачи."); return; }
    const checklist = draft.checklist
      .filter((item) => String(item.text || "").trim())
      .map((item) => ({ id: item.id || "", text: item.text.trim(), done: !!item.done }));
    const payload = {
      title: draft.title.trim(),
      description: draft.description,
      type: draft.type,
      status: draft.status,
      priority: draft.priority,
      labels: draft.labels,
      due: draft.due,
      assignee: draft.assignee,
      checklist,
      parent: draft.parent || "",
      dependsOn: draft.dependsOn || [],
    };
    setBusy(true);
    setError("");
    const request = editing
      ? post(API_TASKS, { op: "update", id: editing.id, patch: payload })
      : post(API_TASKS, { op: "create", input: payload });
    request.then((d) => {
      props.onSaved(d.task);
      props.onClose();
    }).catch((e) => {
      setError(errorText(e));
      setBusy(false);
    });
  }

  function remove() {
    if (!editing) return;
    if (!confirm) { setConfirm(true); return; }
    setBusy(true);
    post(API_TASKS, { op: "delete", id: editing.id })
      .then(() => { props.onDeleted(editing.id); props.onClose(); })
      .catch((e) => { setError(errorText(e)); setBusy(false); });
  }

  function toggleArchive() {
    if (!editing) return;
    setBusy(true);
    setError("");
    post(API_TASKS, { op: "update", id: editing.id, patch: { archived: !editing.archived } })
      .then((d) => { props.onSaved(d.task); props.onClose(); })
      .catch((e) => { setError(errorText(e)); setBusy(false); });
  }

  function addComment() {
    const text = comment.trim();
    if (!text || !editing) return;
    setBusy(true);
    setError("");
    post(API_TASKS, { op: "comment", id: editing.id, text })
      .then((d) => { props.onSaved(d.task); setComment(""); setBusy(false); })
      .catch((e) => { setError(errorText(e)); setBusy(false); });
  }

  const allTasks = props.tasks || [];
  const history = editing && Array.isArray(editing.history) ? editing.history : [];
  const blocks = editing ? allTasks.filter((t) => (t.dependsOn || []).indexOf(editing.id) >= 0) : [];
  const blockers = draft.status === "done" ? draftBlockers(draft, allTasks) : [];
  const checkCounts = checklistCounts({ checklist: draft.checklist });
  const relationTasks = allTasks.filter((t) => (
    (!editing || t.id !== editing.id) && (!t.archived || t.id === draft.parent || draft.dependsOn.indexOf(t.id) >= 0)
  ));
  const depOptions = relationTasks.filter((t) => draft.dependsOn.indexOf(t.id) < 0);

  const fieldSx = { "& .MuiInputBase-input": { fontSize: 13 } };

  return (
    <Dialog
      open
      fullWidth
      maxWidth="md"
      onClose={() => { if (!busy) props.onClose(); }}
      aria-labelledby="an-task-dialog-title"
      slotProps={{
        paper: {
          sx: {
            maxHeight: { xs: "100dvh", sm: "92vh" },
            height: { xs: "100dvh", sm: "auto" },
            m: { xs: 0, sm: 32 },
            borderRadius: { xs: 0, sm: "14px" },
            bgcolor: "background.paper",
          },
        },
      }}
    >
      <DialogTitle id="an-task-dialog-title" sx={{ display: "flex", alignItems: "center", gap: "10px", pb: "10px" }}>
        {editing ? (
          <Box
            sx={{
              width: 28,
              height: 28,
              borderRadius: "8px",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              bgcolor: alpha(typeColor(theme, editing.type), 0.13),
              color: typeColor(theme, editing.type),
              flex: "none",
            }}
          >
            <TypeIcon type={editing.type} size={17} />
          </Box>
        ) : null}
        <Box component="span" sx={{ fontWeight: 750, fontSize: 16, flex: 1, letterSpacing: "-0.01em" }}>
          {editing ? editing.key + " · Редактирование" : "Новая задача"}
        </Box>
        <IconButton size="small" aria-label="Закрыть" onClick={props.onClose} disabled={busy} sx={{ color: "text.secondary" }}>
          <CloseRounded sx={{ fontSize: 20 }} />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers sx={{ display: "flex", flexDirection: "column", gap: 1.75, py: 2 }}>
        <TextField
          autoFocus
          fullWidth
          label="Название"
          placeholder="Что нужно сделать"
          value={draft.title}
          onChange={(e) => set("title", e.target.value)}
          sx={fieldSx}
        />

        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(3, minmax(0, 1fr))" }, gap: 1.5 }}>
          <LabeledSelect
            label="Тип"
            value={draft.type}
            onChange={(value) => set("type", value)}
            options={TYPES.map((type) => ({ value: type, label: TYPE_LABELS[type] }))}
          />
          <LabeledSelect
            label="Статус"
            value={draft.status}
            onChange={(value) => set("status", value)}
            options={STATUSES.map((status) => ({ value: status, label: STATUS_LABELS[status] }))}
          />
          <LabeledSelect
            label="Приоритет"
            value={draft.priority}
            onChange={(value) => set("priority", value)}
            options={PRIORITIES.map((priority) => ({ value: priority, label: PRIORITY_LABELS[priority] }))}
          />
        </Box>

        {blockers.length ? (
          <Alert severity="warning">
            Задача закрывается, но зависимости ещё не готовы: {blockers.join(", ")}.
          </Alert>
        ) : null}

        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(3, minmax(0, 1fr))" }, gap: 1.5 }}>
          <TextField
            label="Срок"
            type="date"
            value={draft.due}
            onChange={(e) => set("due", e.target.value)}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { "aria-label": "Срок" } }}
            sx={fieldSx}
          />
          <TextField
            label="Исполнитель"
            placeholder="Имя"
            value={draft.assignee}
            onChange={(e) => set("assignee", e.target.value)}
            sx={fieldSx}
          />
          <TextField
            label="Метки"
            placeholder="через запятую"
            value={draft.labels}
            onChange={(e) => set("labels", e.target.value)}
            sx={fieldSx}
          />
        </Box>

        <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Typography component="span" variant="caption" sx={{ color: "text.secondary", fontWeight: 600, fontSize: 11.5 }}>
              Чек-лист{checkCounts.total ? " · " + checkCounts.done + "/" + checkCounts.total : ""}
            </Typography>
            <ChecklistProgress task={{ checklist: draft.checklist }} sx={{ flex: 1, maxWidth: 220 }} />
          </Box>
          {draft.checklist.length ? (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
              {draft.checklist.map((item, index) => (
                <Box key={index} sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                  <Checkbox
                    size="small"
                    checked={!!item.done}
                    title="Готово"
                    onChange={(e) => updateChecklistItem(index, { done: e.target.checked })}
                    inputProps={{ "aria-label": "Готово" }}
                    sx={{ p: 0.5 }}
                  />
                  <TextField
                    fullWidth
                    value={item.text}
                    placeholder="Пункт чек-листа"
                    onChange={(e) => updateChecklistItem(index, { text: e.target.value })}
                    slotProps={{ htmlInput: { "aria-label": "Пункт чек-листа" } }}
                    sx={{
                      ...fieldSx,
                      "& .MuiInputBase-input": {
                        fontSize: 13,
                        textDecoration: item.done ? "line-through" : "none",
                        color: item.done ? "text.tertiary" : "text.primary",
                      },
                    }}
                  />
                  <Tooltip title="Удалить пункт">
                    <IconButton
                      size="small"
                      aria-label="Удалить пункт"
                      onClick={() => removeChecklistItem(index)}
                      sx={{ color: "text.tertiary", "&:hover": { color: "error.main" } }}
                    >
                      <CloseRounded sx={{ fontSize: 16 }} />
                    </IconButton>
                  </Tooltip>
                </Box>
              ))}
            </Box>
          ) : (
            <Typography variant="body2" sx={{ fontSize: 12, color: "text.caption" }}>Пока пусто</Typography>
          )}
          <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
            <TextField
              fullWidth
              placeholder="Новый пункт чек-листа…"
              value={newItem}
              onChange={(e) => setNewItem(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") addChecklistItem(); }}
              slotProps={{ htmlInput: { "aria-label": "Новый пункт чек-листа…" } }}
              sx={fieldSx}
            />
            <Button
              variant="outlined"
              size="small"
              disabled={!newItem.trim()}
              onClick={addChecklistItem}
              sx={{ flex: "none", height: 40, px: 2 }}
            >
              Добавить
            </Button>
          </Box>
        </Box>

        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" }, gap: 1.5, alignItems: "start" }}>
          <LabeledSelect
            label="Родительская задача"
            value={draft.parent}
            onChange={(value) => set("parent", value)}
            options={[{ value: "", label: "— нет —" }].concat(relationTasks.map((t) => ({
              value: t.id,
              label: (t.key ? t.key + " · " : "") + t.title,
            })))}
          />
          <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75, minWidth: 0 }}>
            <LabeledSelect
              label="Зависит от"
              value=""
              onChange={(value) => addDependency(value)}
              options={[{ value: "", label: "Добавить зависимость…" }].concat(depOptions.map((t) => ({
                value: t.id,
                label: (t.key ? t.key + " · " : "") + t.title,
              })))}
            />
            {draft.dependsOn.length ? (
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.6 }}>
                {draft.dependsOn.map((id) => {
                  const t = allTasks.find((x) => x.id === id);
                  return (
                    <Box
                      key={id}
                      sx={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 0.25,
                        pl: 1,
                        pr: 0.25,
                        borderRadius: 1.5,
                        bgcolor: alpha(primary, 0.1),
                        color: "primary.main",
                        fontSize: 11.5,
                        fontWeight: 600,
                      }}
                    >
                      {t ? (t.key || t.id) : String(id).slice(0, 8)}
                      <IconButton
                        size="small"
                        aria-label="Убрать зависимость"
                        title="Убрать зависимость"
                        onClick={() => removeDependency(id)}
                        sx={{ p: 0.25, color: "inherit", "& svg": { fontSize: 13 } }}
                      >
                        <CloseRounded />
                      </IconButton>
                    </Box>
                  );
                })}
              </Box>
            ) : null}
            {blocks.length ? (
              <Typography variant="caption" sx={{ color: "text.tertiary", fontSize: 11.5 }}>
                Блокирует: {blocks.map((t) => t.key || t.id).join(", ")}
              </Typography>
            ) : null}
          </Box>
        </Box>

        <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Typography component="span" variant="caption" sx={{ color: "text.secondary", fontWeight: 600, fontSize: 11.5, flex: 1 }}>
              Описание (Markdown)
            </Typography>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={preview ? "preview" : "edit"}
              onChange={(e, value) => { if (value) setPreview(value === "preview"); }}
              aria-label="Описание"
            >
              <ToggleButton value="edit" sx={{ py: 0.25, px: 1.25 }}>Текст</ToggleButton>
              <ToggleButton value="preview" sx={{ py: 0.25, px: 1.25 }}>Просмотр</ToggleButton>
            </ToggleButtonGroup>
          </Box>
          {preview ? (
            draft.description && draft.description.trim()
              ? <MdView text={draft.description} className="an-md-modal" />
              : <Box className="an-md an-md-modal an-md-empty">Пусто</Box>
          ) : (
            <TextField
              multiline
              minRows={4}
              maxRows={12}
              placeholder="Подробности, шаги, ссылки…"
              value={draft.description}
              onChange={(e) => set("description", e.target.value)}
              slotProps={{ htmlInput: { "aria-label": "Описание" } }}
              sx={{ ...fieldSx, "& .MuiInputBase-input": { fontSize: 13.5, lineHeight: 1.6 } }}
            />
          )}
        </Box>

        {editing ? (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
            <Typography component="span" variant="caption" sx={{ color: "text.secondary", fontWeight: 600, fontSize: 11.5 }}>
              Обсуждение и история
            </Typography>
            {history.length ? (
              <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75, maxHeight: 220, overflowY: "auto", pr: 0.5 }}>
                {history.map((entry) => {
                  if (entry.kind === "comment") {
                    return (
                      <Box
                        key={entry.id}
                        sx={{
                          px: 1.25,
                          py: 0.9,
                          borderRadius: 2,
                          bgcolor: "custom.panel",
                          border: "1px solid",
                          borderColor: "custom.panelBorder",
                        }}
                      >
                        <Typography variant="caption" sx={{ color: "text.tertiary", display: "block", mb: 0.25, fontSize: 11 }}>
                          Комментарий · {fmtDateTime(entry.at)}
                        </Typography>
                        <Typography variant="body2" sx={{ fontSize: 13, whiteSpace: "pre-wrap" }}>{entry.text}</Typography>
                      </Box>
                    );
                  }
                  const text = entry.kind === "created"
                    ? "Задача создана"
                    : (entry.label || entry.field) + ": " + formatFieldValue(entry.field, entry.from, allTasks) + " → " + formatFieldValue(entry.field, entry.to, allTasks);
                  return (
                    <Box key={entry.id} sx={{ display: "flex", gap: 1, px: 0.5, alignItems: "baseline" }}>
                      <Typography component="span" variant="caption" sx={{ color: "text.caption", whiteSpace: "nowrap", fontSize: 11, fontVariantNumeric: "tabular-nums" }}>
                        {fmtDateTime(entry.at)}
                      </Typography>
                      <Typography component="span" variant="body2" sx={{ fontSize: 12.5, color: "text.secondary" }}>{text}</Typography>
                    </Box>
                  );
                })}
              </Box>
            ) : (
              <Typography variant="body2" sx={{ fontSize: 12.5, color: "text.caption" }}>Пока пусто</Typography>
            )}
            <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
              <TextField
                fullWidth
                placeholder="Написать комментарий…"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !busy) addComment(); }}
                slotProps={{ htmlInput: { "aria-label": "Написать комментарий…" } }}
                sx={fieldSx}
              />
              <Button
                variant="outlined"
                size="small"
                disabled={busy || !comment.trim()}
                onClick={addComment}
                sx={{ flex: "none", height: 40, px: 2 }}
              >
                Отправить
              </Button>
            </Box>
          </Box>
        ) : null}
      </DialogContent>

      <DialogActions sx={{ flexWrap: "wrap", alignItems: "center", px: 2.75 }}>
        {editing ? (
          <Button color="error" onClick={remove} disabled={busy}>
            {confirm ? "Точно удалить?" : "Удалить"}
          </Button>
        ) : null}
        {editing ? (
          <Button onClick={toggleArchive} disabled={busy}>
            {editing.archived ? "Вернуть из архива" : "В архив"}
          </Button>
        ) : null}
        {editing && props.onToggleDesktop ? (
          <Button
            onClick={props.onToggleDesktop}
            disabled={busy}
            startIcon={<DesktopWindowsRounded sx={{ fontSize: 16 }} />}
            sx={props.desktopWidget ? { color: "primary.main", bgcolor: alpha(primary, 0.1) } : undefined}
          >
            {props.desktopWidget ? "С рабочего стола" : "На рабочий стол"}
          </Button>
        ) : null}
        <Box sx={{ flex: 1 }} />
        {error ? (
          <Typography variant="body2" color="error.main" sx={{ mr: 1, fontSize: 12.5 }}>{error}</Typography>
        ) : null}
        <Button onClick={props.onClose} disabled={busy}>Отмена</Button>
        <Button variant="contained" onClick={save} disabled={busy}>
          {editing ? "Сохранить" : "Создать"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ------------------------------------------------------------------ tasks tab
export function TasksTab(props) {
  const tasks = props.tasks;
  const upsertTask = props.upsertTask;
  const dropTask = props.dropTask;
  const theme = useTheme();
  const primary = theme.palette.primary.main;
  const [view, setView] = useState("board");
  const [query, setQuery] = useState("");
  const [filterType, setFilterType] = useState("");
  const [filterPriority, setFilterPriority] = useState("");
  const [filterLabel, setFilterLabel] = useState("");
  const [filterAssignee, setFilterAssignee] = useState("");
  const [quickFilter, setQuickFilter] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [boardSort, setBoardSort] = useState("");
  const [listSort, setListSort] = useState({ key: "order", dir: "asc" });
  const [selectedRaw, setSelectedIds] = useState([]);
  const [menu, setMenu] = useState(null);
  const [confirmDel, setConfirmDel] = useState("");
  const [bulkLabels, setBulkLabels] = useState("");
  const [bulkConfirm, setBulkConfirm] = useState(false);
  const [modal, setModal] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const labels = useMemo(() => {
    const seen = {};
    tasks.forEach((task) => { (task.labels || []).forEach((label) => { seen[label] = true; }); });
    return Object.keys(seen).sort();
  }, [tasks]);

  const assignees = useMemo(() => {
    const seen = {};
    tasks.forEach((task) => { if (task.assignee) seen[task.assignee] = true; });
    return Object.keys(seen).sort();
  }, [tasks]);

  const activeTasks = useMemo(() => tasks.filter((task) => !task.archived), [tasks]);
  const archivedTasks = useMemo(() => tasks.filter((task) => !!task.archived), [tasks]);

  const today = todayStr();
  const soonLimit = addDaysStr(today, 3);

  const stats = useMemo(() => {
    let inProgress = 0;
    let overdue = 0;
    activeTasks.forEach((task) => {
      if (task.status === "in_progress") inProgress += 1;
      if (task.due && task.status !== "done" && task.due < today) overdue += 1;
    });
    return { total: activeTasks.length, inProgress, overdue };
  }, [activeTasks, today]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = showArchived ? archivedTasks : activeTasks;
    return list.filter((task) => {
      if (filterType && task.type !== filterType) return false;
      if (filterPriority && task.priority !== filterPriority) return false;
      if (filterLabel && !(task.labels || []).some((l) => l === filterLabel)) return false;
      if (filterAssignee && task.assignee !== filterAssignee) return false;
      if (quickFilter === "overdue") {
        if (!(task.due && task.status !== "done" && task.due < today)) return false;
      } else if (quickFilter === "soon") {
        if (!(task.due && task.status !== "done" && task.due >= today && task.due <= soonLimit)) return false;
      } else if (quickFilter === "no-due") {
        if (task.due) return false;
      }
      if (!needle) return true;
      const checklistText = (task.checklist || []).map((item) => item.text || "").join(" ");
      const haystack = [task.key, task.title, task.description, (task.labels || []).join(" "), task.assignee, checklistText].join(" ").toLowerCase();
      return haystack.indexOf(needle) >= 0;
    });
  }, [activeTasks, archivedTasks, showArchived, query, filterType, filterPriority, filterLabel, filterAssignee, quickFilter, today, soonLimit]);

  const selected = selectedRaw.filter((id) => tasks.some((t) => t.id === id));

  const sortedList = useMemo(() => sortListTasks(filtered, listSort), [filtered, listSort]);

  function resetMessages() {
    setError("");
    setNotice("");
  }

  function createTask(input) {
    return post(API_TASKS, { op: "create", input }).then((d) => {
      upsertTask(d.task);
      if (d.warning) setNotice(d.warning);
      return d.task;
    });
  }

  function patchTask(id, patch) {
    return post(API_TASKS, { op: "update", id, patch }).then((d) => {
      upsertTask(d.task);
      if (d.warning) setNotice(d.warning);
      return d.task;
    });
  }

  function moveTask(id, status) {
    const task = tasks.find((t) => t.id === id);
    if (!task || task.status === status) return;
    let maxOrder = 0;
    tasks.forEach((t) => { if (t.status === status && (t.order || 0) > maxOrder) maxOrder = t.order || 0; });
    resetMessages();
    patchTask(id, { status, order: maxOrder + 1 }).catch((e) => setError(errorText(e)));
  }

  function quickAdd(title, status) {
    resetMessages();
    createTask({ title, status }).catch((e) => setError(errorText(e)));
  }

  function openTask(task) { setModal({ mode: "edit", task }); }
  function openCreate(status) { setModal({ mode: "create", defaultStatus: status || "todo" }); }

  function patchStatus(task, status) {
    if (!status || task.status === status) return;
    resetMessages();
    setConfirmDel("");
    patchTask(task.id, { status }).catch((e) => setError(errorText(e)));
  }

  function reorderColumn(status, ids, moveId) {
    resetMessages();
    post(API_TASKS, { op: "reorder", ids, status, moveId: moveId || undefined }).then((d) => {
      (d.tasks || []).forEach((t) => { upsertTask(t); });
      if (d.warning) setNotice(d.warning);
    }).catch((e) => setError(errorText(e)));
  }

  function fullColumnIds(status) {
    const list = (showArchived ? archivedTasks : activeTasks).filter((t) => t.status === status);
    return sortColumnTasks(list, boardSort || "").map((t) => t.id);
  }

  function dropOnCard(dragId, targetId, pos, status) {
    if (!dragId || dragId === targetId) return;
    const ids = fullColumnIds(status).filter((id) => id !== dragId);
    let index = ids.indexOf(targetId);
    if (index < 0) index = ids.length;
    else if (pos === "after") index += 1;
    ids.splice(index, 0, dragId);
    const dragged = tasks.find((t) => t.id === dragId);
    reorderColumn(status, ids, dragged && dragged.status !== status ? dragId : "");
  }

  function duplicateTask(id) {
    resetMessages();
    post(API_TASKS, { op: "duplicate", id }).then((d) => {
      upsertTask(d.task);
      setMenu(null);
      setConfirmDel("");
    }).catch((e) => setError(errorText(e)));
  }

  function setArchived(task, value) {
    resetMessages();
    patchTask(task.id, { archived: value }).then(() => {
      setMenu(null);
      setConfirmDel("");
      if (value) {
        setSelectedIds((prev) => prev.filter((id) => id !== task.id));
      }
    }).catch((e) => setError(errorText(e)));
  }

  function deleteTask(task) {
    if (confirmDel !== task.id) { setConfirmDel(task.id); return; }
    resetMessages();
    post(API_TASKS, { op: "delete", id: task.id }).then(() => {
      dropTask(task.id);
      setMenu(null);
      setConfirmDel("");
      setSelectedIds((prev) => prev.filter((id) => id !== task.id));
    }).catch((e) => setError(errorText(e)));
  }

  function onMenuAction(action, task, value) {
    if (action === "status") {
      resetMessages();
      setMenu(null);
      setConfirmDel("");
      patchTask(task.id, { status: value }).catch((e) => setError(errorText(e)));
    } else if (action === "desktop") {
      if (props.toggleDesktop) props.toggleDesktop("task", task.id);
      setMenu(null);
      setConfirmDel("");
    } else if (action === "duplicate") {
      duplicateTask(task.id);
    } else if (action === "archive") {
      setArchived(task, !task.archived);
    } else if (action === "delete") {
      deleteTask(task);
    }
  }

  function openMenu(id, el) {
    if (menu && menu.id === id) { setMenu(null); setConfirmDel(""); return; }
    let top = 0;
    let left = 0;
    try {
      const rect = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      if (rect) {
        const width = 224;
        const vw = typeof window !== "undefined" && window.innerWidth ? window.innerWidth : 1200;
        const vh = typeof window !== "undefined" && window.innerHeight ? window.innerHeight : 800;
        left = Math.min(Math.max(8, rect.right - width), Math.max(8, vw - width - 8));
        top = rect.bottom + 6;
        if (top > vh - 250) top = Math.max(8, rect.top - 252);
      }
    } catch (e) {}
    setMenu({ id, top, left });
    setConfirmDel("");
  }

  function toggleSelect(id, checked) {
    setSelectedIds((prev) => {
      const has = prev.indexOf(id) >= 0;
      const want = checked === undefined ? !has : !!checked;
      if (want === has) return prev;
      return want ? prev.concat([id]) : prev.filter((x) => x !== id);
    });
  }

  function toggleAll(checked) {
    const visible = filtered.map((t) => t.id);
    setSelectedIds((prev) => {
      if (checked) {
        const out = prev.slice();
        visible.forEach((id) => { if (out.indexOf(id) < 0) out.push(id); });
        return out;
      }
      return prev.filter((id) => visible.indexOf(id) < 0);
    });
  }

  function bulkAddLabels() {
    const raw = bulkLabels.trim();
    if (!raw || !selected.length) return;
    const list = raw.split(",").map((s) => s.trim()).filter(Boolean);
    if (!list.length) return;
    resetMessages();
    post(API_TASKS, { op: "bulk", ids: selected, addLabels: list }).then((d) => {
      (d.tasks || []).forEach((t) => { upsertTask(t); });
      if (d.warnings && d.warnings.length) setNotice(d.warnings.join(" "));
      setBulkLabels("");
    }).catch((e) => setError(errorText(e)));
  }

  function bulkSetStatus(status) {
    if (!status || !selected.length) return;
    resetMessages();
    post(API_TASKS, { op: "bulk", ids: selected, patch: { status } }).then((d) => {
      (d.tasks || []).forEach((t) => { upsertTask(t); });
      if (d.warnings && d.warnings.length) setNotice(d.warnings.join(" "));
    }).catch((e) => setError(errorText(e)));
  }

  function bulkSetArchived(value) {
    if (!selected.length) return;
    resetMessages();
    post(API_TASKS, { op: "bulk", ids: selected, patch: { archived: value } }).then((d) => {
      (d.tasks || []).forEach((t) => { upsertTask(t); });
      setSelectedIds([]);
      setBulkConfirm(false);
    }).catch((e) => setError(errorText(e)));
  }

  function bulkDelete() {
    if (!selected.length) return;
    if (!bulkConfirm) { setBulkConfirm(true); return; }
    resetMessages();
    post(API_TASKS, { op: "bulk", ids: selected, delete: true }).then((d) => {
      (d.removed || []).forEach((t) => { dropTask(t.id); });
      setSelectedIds([]);
      setBulkConfirm(false);
    }).catch((e) => { setError(errorText(e)); setBulkConfirm(false); });
  }

  function toggleArchiveView() {
    setShowArchived(!showArchived);
    setSelectedIds([]);
    setBulkConfirm(false);
    setMenu(null);
    setConfirmDel("");
  }

  function onSort(key) {
    setListSort((prev) => {
      if (prev.key === key) return { key, dir: prev.dir === "asc" ? "desc" : "asc" };
      const descByDefault = key === "priority" || key === "updated" || key === "created";
      return { key, dir: descByDefault ? "desc" : "asc" };
    });
  }

  const desktopWidgets = Array.isArray(props.desktop) ? props.desktop : [];
  const desktopTaskIds = desktopWidgets.filter((w) => w.kind === "task").map((w) => w.refId);
  function desktopTaskWidget(taskId) {
    for (let i = 0; i < desktopWidgets.length; i += 1) {
      if (desktopWidgets[i].kind === "task" && desktopWidgets[i].refId === taskId) return desktopWidgets[i];
    }
    return null;
  }

  const menuTask = menu ? tasks.find((t) => t.id === menu.id) : null;
  const allSelected = filtered.length > 0 && filtered.every((t) => selected.indexOf(t.id) >= 0);

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
      {/* main toolbar */}
      <Paper sx={{ ...panelSx, p: "10px 12px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" }}>
        <SearchField
          placeholder="Поиск по задачам…"
          value={query}
          onChange={(value) => setQuery(value)}
          sx={{ flex: "1 1 220px", maxWidth: 300 }}
        />
        <SelectField
          value={filterType}
          onChange={setFilterType}
          options={[{ value: "", label: "Все типы" }].concat(TYPES.map((type) => ({ value: type, label: TYPE_LABELS[type] })))}
          ariaLabel="Фильтр по типу"
          sx={{ minWidth: 116 }}
        />
        <SelectField
          value={filterPriority}
          onChange={setFilterPriority}
          options={[{ value: "", label: "Любой приоритет" }].concat(PRIORITIES.map((priority) => ({ value: priority, label: PRIORITY_LABELS[priority] })))}
          ariaLabel="Фильтр по приоритету"
          sx={{ minWidth: 140 }}
        />
        {labels.length ? (
          <SelectField
            value={filterLabel}
            onChange={setFilterLabel}
            options={[{ value: "", label: "Все метки" }].concat(labels.map((label) => ({ value: label, label })))}
            ariaLabel="Фильтр по метке"
            sx={{ minWidth: 112 }}
          />
        ) : null}
        {assignees.length ? (
          <SelectField
            value={filterAssignee}
            onChange={setFilterAssignee}
            options={[{ value: "", label: "Все исполнители" }].concat(assignees.map((name) => ({ value: name, label: name })))}
            ariaLabel="Фильтр по исполнителю"
            sx={{ minWidth: 130 }}
          />
        ) : null}
        <Box sx={{ flex: 1 }} />
        <ToggleButtonGroup
          exclusive
          size="small"
          value={view}
          onChange={(e, value) => { if (value) setView(value); }}
          aria-label="Вид задач"
          sx={{ height: 34 }}
        >
          <ToggleButton value="board" aria-label="Доска" title="Доска" sx={{ px: "9px" }}>
            <ViewKanbanRounded sx={{ fontSize: 18 }} />
          </ToggleButton>
          <ToggleButton value="list" aria-label="Список" title="Список" sx={{ px: "9px" }}>
            <TableRowsRounded sx={{ fontSize: 18 }} />
          </ToggleButton>
        </ToggleButtonGroup>
        <Button
          variant="contained"
          size="small"
          startIcon={<AddRounded sx={{ fontSize: 18 }} />}
          onClick={() => openCreate("todo")}
          sx={{ height: 34, px: "13px", fontWeight: 700 }}
        >
          Создать задачу
        </Button>
      </Paper>

      {/* quick filters, stats, sorting */}
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px", rowGap: "8px" }}>
        <Box sx={{ display: "flex", gap: "4px", flexWrap: "wrap", p: "3px", borderRadius: "10px", bgcolor: "custom.panel" }}>
          {QUICK_FILTERS.map((item) => {
            const active = quickFilter === item.value;
            return (
              <Chip
                key={item.value || "all"}
                clickable
                label={item.label}
                onClick={() => setQuickFilter(item.value)}
                sx={{
                  height: 28,
                  borderRadius: "8px",
                  fontWeight: active ? 750 : 600,
                  fontSize: 12,
                  bgcolor: active ? "background.paper" : "transparent",
                  color: active ? "primary.main" : "text.secondary",
                  boxShadow: active ? "0 1px 2px rgba(9,30,66,.16)" : "none",
                  "&:hover": { bgcolor: active ? "background.paper" : "custom.hover" },
                }}
              />
            );
          })}
        </Box>
        <Box sx={{ flex: 1 }} />
        <Box sx={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
          <StatPill label="Всего" value={stats.total} title="Активных задач" />
          <StatPill label="В работе" value={stats.inProgress} tone="info" title="В работе" />
          <StatPill label="Просрочено" value={stats.overdue} tone={stats.overdue ? "danger" : "neutral"} title="Просрочено" />
        </Box>
        {view === "board" ? (
          <SelectField
            value={boardSort}
            onChange={setBoardSort}
            options={[
              { value: "", label: "Порядок: вручную" },
              { value: "priority", label: "По приоритету" },
              { value: "due", label: "По сроку" },
            ]}
            ariaLabel="Сортировка колонок"
            title="Сортировка колонок"
            sx={{ minWidth: 156 }}
          />
        ) : null}
        <Button
          size="small"
          variant={showArchived ? "contained" : "outlined"}
          startIcon={<Inventory2Outlined sx={{ fontSize: 16 }} />}
          onClick={toggleArchiveView}
          sx={{ height: 34, px: "10px" }}
        >
          {"Архив (" + archivedTasks.length + ")"}
        </Button>
      </Box>

      {error ? <Alert severity="error" onClose={() => setError("")}>{error}</Alert> : null}
      {notice ? <Alert severity="warning" onClose={() => setNotice("")}>{notice}</Alert> : null}

      {selected.length ? (
        <Paper
          sx={{
            p: "8px 12px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "8px",
            borderRadius: "10px",
            border: "1px solid",
            borderColor: alpha(primary, 0.38),
            bgcolor: alpha(primary, 0.07),
            boxShadow: "none",
          }}
        >
          <Typography component="span" variant="body2" sx={{ fontWeight: 700, color: "primary.main", whiteSpace: "nowrap" }}>
            Выбрано: {selected.length}
          </Typography>
          <SelectField
            value=""
            onChange={(value) => bulkSetStatus(value)}
            options={[{ value: "", label: "Сменить статус…" }].concat(STATUSES.map((status) => ({ value: status, label: STATUS_LABELS[status] })))}
            ariaLabel="Сменить статус выбранным"
            title="Сменить статус выбранным"
            sx={{ minWidth: 160, bgcolor: "background.paper" }}
          />
          <TextField
            placeholder="Добавить метки через запятую…"
            value={bulkLabels}
            onChange={(e) => setBulkLabels(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") bulkAddLabels(); }}
            slotProps={{ htmlInput: { "aria-label": "Добавить метки через запятую…" } }}
            sx={{ flex: "1 1 200px", maxWidth: 280, bgcolor: "background.paper", borderRadius: "8px" }}
          />
          <Button variant="outlined" size="small" disabled={!bulkLabels.trim()} onClick={bulkAddLabels} sx={{ height: 32 }}>
            Добавить метки
          </Button>
          <Button variant="outlined" size="small" onClick={() => bulkSetArchived(!showArchived)} sx={{ height: 32 }}>
            {showArchived ? "Вернуть из архива" : "В архив"}
          </Button>
          <Button color="error" size="small" onClick={bulkDelete} sx={{ height: 32 }}>
            {bulkConfirm ? "Точно удалить?" : "Удалить"}
          </Button>
          <Button
            size="small"
            onClick={() => { setSelectedIds([]); setBulkConfirm(false); }}
            sx={{ height: 32, color: "text.secondary" }}
          >
            Снять выделение
          </Button>
        </Paper>
      ) : null}

      {tasks.length === 0 ? (
        <EmptyState
          icon={<InboxRounded />}
          title="Задач пока нет"
          hint="Создайте первую — или попросите агента добавить задачи."
          action={
            <Button variant="contained" size="small" startIcon={<AddRounded />} onClick={() => openCreate("todo")}>
              Создать задачу
            </Button>
          }
        />
      ) : view === "board" ? (
        showArchived && archivedTasks.length === 0 ? (
          <EmptyState icon={<Inventory2Outlined />} title="Архив пуст" hint="Здесь появятся архивные задачи." />
        ) : (
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: {
                xs: "1fr",
                sm: "repeat(2, minmax(0, 1fr))",
                "@media (min-width: 1024px)": "repeat(4, minmax(0, 1fr))",
              },
              gap: 1.5,
              alignItems: "start",
              // Phones: the board scrolls sideways column by column instead of stacking 4 tall lists.
              "@media (max-width: 599.95px)": {
                display: "flex",
                overflowX: "auto",
                scrollSnapType: "x proximity",
                mx: -1,
                px: 1,
                pb: 1,
                "& > *": { flex: "0 0 min(84vw, 320px)", scrollSnapAlign: "start" },
              },
            }}
          >
            {STATUSES.map((status) => {
              const columnTasks = sortColumnTasks(filtered.filter((task) => task.status === status), boardSort || "");
              return (
                <BoardColumn
                  key={status}
                  status={status}
                  tasks={columnTasks}
                  allTasks={tasks}
                  desktopIds={desktopTaskIds}
                  selectedIds={selected}
                  onOpen={openTask}
                  onMove={moveTask}
                  onDropCard={dropOnCard}
                  onToggleSelect={toggleSelect}
                  onMenuOpen={openMenu}
                  onQuickAdd={quickAdd}
                  onOpenCreate={openCreate}
                />
              );
            })}
          </Box>
        )
      ) : filtered.length ? (
        <TaskTable
          tasks={sortedList}
          allTasks={tasks}
          desktopIds={desktopTaskIds}
          selectedIds={selected}
          allSelected={allSelected}
          sort={listSort}
          onSort={onSort}
          onOpen={openTask}
          onStatusChange={patchStatus}
          onToggleSelect={toggleSelect}
          onToggleAll={toggleAll}
          onMenuOpen={openMenu}
        />
      ) : (
        <EmptyState
          icon={<InboxRounded />}
          title={showArchived ? "Архив пуст" : "Ничего не найдено"}
          hint="Попробуйте изменить фильтры или поисковый запрос."
        />
      )}

      <Menu
        open={!!menuTask}
        onClose={() => { setMenu(null); setConfirmDel(""); }}
        anchorReference="anchorPosition"
        anchorPosition={menu ? { top: menu.top || 0, left: menu.left || 0 } : undefined}
        slotProps={{ paper: { sx: { minWidth: 224, maxWidth: 280 } } }}
      >
        {menuTask ? (
          <TaskMenuItems
            task={menuTask}
            onDesktop={desktopTaskIds.indexOf(menuTask.id) >= 0}
            confirmDelete={confirmDel === menuTask.id}
            onAction={(action, value) => onMenuAction(action, menuTask, value)}
          />
        ) : null}
      </Menu>

      {modal ? (() => {
        const editingTask = modal.mode === "edit" ? (tasks.find((t) => t.id === modal.task.id) || modal.task) : null;
        return (
          <TaskModal
            key={modal.mode === "edit" ? "edit:" + modal.task.id : "create:" + (modal.defaultStatus || "todo")}
            task={editingTask}
            tasks={tasks}
            defaultStatus={modal.defaultStatus || "todo"}
            desktopWidget={editingTask ? desktopTaskWidget(editingTask.id) : null}
            onToggleDesktop={editingTask && props.toggleDesktop
              ? () => props.toggleDesktop("task", editingTask.id)
              : null}
            onSaved={upsertTask}
            onDeleted={dropTask}
            onClose={() => setModal(null)}
          />
        );
      })() : null}
    </Box>
  );
}
