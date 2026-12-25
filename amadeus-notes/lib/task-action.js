// Checklist actions for agent tools: validate the request and apply it to a task
// without rewriting the whole task. Plain Node, tested separately from the host.
import { randomUUID } from 'node:crypto';

const CHECKLIST_ACTIONS = ['toggle', 'add', 'remove', 'set', 'clear'];
const CHECKLIST_MAX = 100;
const CHECKLIST_TEXT_MAX = 500;

/** Validates checklist action arguments: { action: 'toggle', index: 0 } etc. */
export function buildChecklistAction(args = {}) {
  const action = String(args.action ?? '').trim().toLowerCase();
  if (!CHECKLIST_ACTIONS.includes(action)) {
    return { error: 'Действие должно быть одним из: toggle, add, remove, set, clear.' };
  }
  if (args.index !== undefined && (!Number.isInteger(args.index) || args.index < 0)) {
    return { error: 'index должен быть целым числом ≥ 0.' };
  }
  if (action === 'toggle' || action === 'remove' || action === 'set') {
    if (!Number.isInteger(args.index)) {
      return { error: 'Нужен index — номер пункта чек-листа, начиная с 0.' };
    }
  }
  if (action === 'toggle') return { action: { type: 'toggle', index: args.index } };
  if (action === 'remove') return { action: { type: 'remove', index: args.index } };
  if (action === 'set') {
    if (typeof args.done !== 'boolean') return { error: 'Для action "set" нужен done: true или false.' };
    return { action: { type: 'set', index: args.index, done: args.done } };
  }
  if (action === 'add') {
    const text = String(args.text ?? '').replace(/\s+/g, ' ').trim().slice(0, CHECKLIST_TEXT_MAX);
    if (!text) return { error: 'Для action "add" нужен text — текст пункта.' };
    return { action: { type: 'add', text, done: args.done === true } };
  }
  return { action: { type: 'clear' } };
}

/** Applies a built action to a task; returns the new checklist or a readable error. */
export function applyChecklistAction(task, action) {
  const list = Array.isArray(task && task.checklist) ? task.checklist.map((item) => ({ ...item })) : [];
  if (!action || !CHECKLIST_ACTIONS.includes(action.type)) {
    return { ok: false, error: 'Неизвестное действие чек-листа.' };
  }
  if (action.type === 'clear') {
    return { ok: true, changed: list.length > 0, checklist: [] };
  }
  if (action.type === 'add') {
    if (list.length >= CHECKLIST_MAX) return { ok: false, error: `В чек-листе уже ${CHECKLIST_MAX} пунктов.` };
    const text = String(action.text || '').trim();
    if (!text) return { ok: false, error: 'Пустой пункт чек-листа добавлять некуда.' };
    return { ok: true, changed: true, checklist: [...list, { id: randomUUID(), text: text.slice(0, CHECKLIST_TEXT_MAX), done: action.done === true }] };
  }
  if (!list.length) {
    return { ok: false, error: 'В чек-листе нет пунктов — отмечать нечего.' };
  }
  const index = action.index;
  if (!Number.isInteger(index) || index < 0 || index >= list.length) {
    return { ok: false, error: `Пункт ${index} не найден: в чек-листе ${list.length} пункт(ов) (нумерация с 0).` };
  }
  if (action.type === 'remove') {
    list.splice(index, 1);
    return { ok: true, changed: true, checklist: list };
  }
  if (action.type === 'toggle') {
    list[index] = { ...list[index], done: !list[index].done };
    return { ok: true, changed: true, checklist: list };
  }
  if (action.type === 'set') {
    const done = action.done === true;
    if (list[index].done === done) return { ok: true, changed: false, checklist: list };
    list[index] = { ...list[index], done };
    return { ok: true, changed: true, checklist: list };
  }
  return { ok: false, error: 'Неизвестное действие чек-листа.' };
}
