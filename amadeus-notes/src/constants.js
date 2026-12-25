// Domain constants shared by the tasks and widgets screens.

export const STATUSES = ["todo", "in_progress", "review", "done"];
export const STATUS_LABELS = { todo: "К выполнению", in_progress: "В работе", review: "На проверке", done: "Готово" };
export const STATUS_HINTS = {
  todo: "Запланировано",
  in_progress: "В работе",
  review: "Ждёт проверки",
  done: "Готово",
};

export const TYPES = ["task", "story", "bug"];
export const TYPE_LABELS = { task: "Задача", story: "История", bug: "Баг" };

export const PRIORITIES = ["lowest", "low", "medium", "high", "highest"];
export const PRIORITY_LABELS = {
  lowest: "Самый низкий",
  low: "Низкий",
  medium: "Средний",
  high: "Высокий",
  highest: "Критический",
};
export const PRIORITY_SIGNS = { lowest: "⤓", low: "↓", medium: "=", high: "↑", highest: "⤒" };
export const PRIORITY_RANK = { highest: 5, high: 4, medium: 3, low: 2, lowest: 1 };
export const STATUS_RANK = { todo: 0, in_progress: 1, review: 2, done: 3 };
export const TYPE_RANK = { bug: 0, story: 1, task: 2 };

export const WIDGET_COLORS = ["violet", "blue", "cyan", "green", "amber", "rose"];
export const WIDGET_COLOR_VALUES = {
  violet: "#8b5cf6",
  blue: "#3b82f6",
  cyan: "#06b6d4",
  green: "#22c55e",
  amber: "#f59e0b",
  rose: "#f43f5e",
};

export const API_TASKS = "/amadeus-notes/tasks";
export const API_WIDGETS = "/amadeus-notes/widgets";
export const API_STATE = "/amadeus-notes/state";
export const API_DESKTOP = "/amadeus-notes/desktop";
export const API_MOBILE = "/amadeus-notes/mobile";
export const API_WIDGET_EXAMPLES = "/amadeus-notes/widget-examples";
export const API_MEDIA = "/amadeus-notes/media";
export const MERMAID_SRC = "/amadeus-notes/assets/mermaid.min.js";
export const WIDGETBOX_SRC = "/amadeus-notes/assets/widgetbox.js";

export const PANEL_ID = "amadeus-notes";
