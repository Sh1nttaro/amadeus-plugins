// Pure helpers behind the agent tool `widgets_action`: it "clicks" one block of a
// widget body (the same toggle / inc / set actions the live field and the desktop
// window send) and rewrites only that block, leaving the rest of the text alone.
// Kept free of DSH imports so test/widgets.test.mjs can cover it in plain Node.

const ACTION_NAMES = ['toggle', 'inc', 'set'];

function isBlank(value) {
  return value == null || value === '';
}

/** Turns tool arguments ({ action, index, delta, value }) into a widget action or an error. */
export function buildWidgetAction(args = {}) {
  const type = String(args.action || args.type || '').trim().toLowerCase();
  if (type === 'toggle') {
    if (isBlank(args.index)) return { error: 'Для toggle нужен index — номер пункта с 0.' };
    const index = Number(args.index);
    if (!Number.isInteger(index) || index < 0) return { error: 'index для toggle — целое число с 0.' };
    return { action: { type: 'toggle', index } };
  }
  if (type === 'inc') {
    if (isBlank(args.delta)) return { error: 'Для inc нужен delta — на сколько изменить число.' };
    const delta = Number(args.delta);
    if (!Number.isFinite(delta) || delta === 0) return { error: 'delta для inc — ненулевое число.' };
    return { action: { type: 'inc', delta } };
  }
  if (type === 'set') {
    if (isBlank(args.value)) return { error: 'Для set нужно число value.' };
    const value = Number(args.value);
    if (!Number.isFinite(value)) return { error: 'value для set — число.' };
    return { action: { type: 'set', value } };
  }
  return { error: 'action должен быть ' + ACTION_NAMES.join(', ') + '.' };
}

/** Lists ```widget blocks of a body as { index, type, title } for error hints. */
export function summarizeBlocks(WidgetBox, body) {
  return WidgetBox.findWidgetBlocks(String(body || '')).map((block, index) => {
    const parsed = WidgetBox.parseSpec(block.source);
    const spec = parsed && parsed.spec ? parsed.spec : {};
    const title = spec.title != null ? spec.title : spec.label != null ? spec.label : '';
    return { index, type: String(spec.type || ''), title: String(title) };
  });
}

/**
 * Applies an action to the N-th ```widget block of a body.
 * Returns { ok: true, body, block } or { ok: false, error, blocks? }.
 */
export function applyWidgetAction(WidgetBox, body, blockIndex, action) {
  const text = String(body || '');
  const blocks = summarizeBlocks(WidgetBox, text);
  if (!blocks.length) return { ok: false, error: 'В виджете нет блоков ```widget — нажимать нечего.' };
  const index = isBlank(blockIndex) ? 0 : Number(blockIndex);
  if (!Number.isInteger(index) || index < 0 || index >= blocks.length) {
    return {
      ok: false,
      error: `Блок ${blockIndex} не найден: в виджете ${blocks.length} блок(ов) \`\`\`widget (нумерация с 0).`,
      blocks,
    };
  }
  const result = WidgetBox.applyActionToBody(text, index, action);
  if (!result.changed) {
    return {
      ok: false,
      error: 'Блок не изменился: проверь тип блока и параметры действия (index / delta / value).',
      blocks,
    };
  }
  return { ok: true, body: result.body, block: index };
}
