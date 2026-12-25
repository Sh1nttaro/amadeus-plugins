// Widget examples for note visualisations: one source of truth for the agent
// tool (notes_widget_guide), the "Виджет" picker in the note editor and the
// README. Each example is a ready-to-paste ```widget JSON block for a note body.

export const WIDGET_TYPES = ['progress', 'checklist', 'counter', 'countdown', 'bars', 'stat', 'quote'];

export const WIDGET_EXAMPLES = [
  {
    type: 'progress',
    name: 'Прогресс',
    hint: 'Кольцо прогресса и кликабельный чек-лист',
    spec: {
      type: 'progress',
      title: 'Переезд на новый сервер',
      label: 'Переезд',
      unit: 'готово',
      items: [
        { text: 'Перенести базу', done: true },
        { text: 'Настроить домены', done: true },
        { text: 'Проверить бэкапы', done: false },
      ],
    },
  },
  {
    type: 'checklist',
    name: 'Чек-лист',
    hint: 'Список дел с прогресс-баром',
    spec: {
      type: 'checklist',
      title: 'Список покупок',
      accent: 'green',
      items: [
        { text: 'Хлеб', done: true },
        { text: 'Молоко', done: false },
        { text: 'Кофе', done: false },
      ],
    },
  },
  {
    type: 'counter',
    name: 'Счётчик',
    hint: 'Большое число с кнопками − / +',
    spec: {
      type: 'counter',
      title: 'Дней без срыва',
      value: 12,
      step: 1,
      min: 0,
      max: 30,
      target: 30,
      unit: 'дн',
      label: 'Отмечайте каждый день',
      accent: 'green',
    },
  },
  {
    type: 'countdown',
    name: 'Обратный отсчёт',
    hint: 'Дни : часы : минуты : секунды до даты',
    spec: {
      type: 'countdown',
      title: 'Дедлайн релиза',
      date: '2027-01-31T18:00',
      label: 'Осталось до релиза',
      accent: 'amber',
    },
  },
  {
    type: 'bars',
    name: 'Столбцы',
    hint: 'Небольшая столбчатая диаграмма',
    spec: {
      type: 'bars',
      title: 'Часы по дням',
      items: [
        { label: 'Пн', value: 4 },
        { label: 'Вт', value: 6 },
        { label: 'Ср', value: 3 },
        { label: 'Чт', value: 7 },
        { label: 'Пт', value: 5 },
      ],
      accent: 'cyan',
    },
  },
  {
    type: 'stat',
    name: 'Метрики',
    hint: 'Ряд чисел с подписями и динамикой',
    spec: {
      type: 'stat',
      title: 'За неделю',
      items: [
        { label: 'Сделано', value: 24 },
        { label: 'В работе', value: 7 },
        { label: 'Скорость', value: 18, unit: '%', delta: 12 },
      ],
    },
  },
  {
    type: 'quote',
    name: 'Цитата',
    hint: 'Акцентная цитата или главная мысль',
    spec: {
      type: 'quote',
      text: 'Сделай так, чтобы виджет рассказывал главное с первого взгляда.',
      author: 'amadeus-notes',
      accent: 'violet',
    },
  },
];

/** The ```widget block for an example, ready to paste into a note body. */
export function widgetSnippet(example) {
  return '```widget\n' + JSON.stringify(example.spec, null, 2) + '\n```';
}

/** Compact payload for the editor picker (GET /amadeus-notes/widget-examples). */
export function widgetExamplesPayload() {
  return WIDGET_EXAMPLES.map((example) => ({
    type: example.type,
    name: example.name,
    hint: example.hint,
    snippet: widgetSnippet(example),
  }));
}

function guideHeader() {
  return [
    'Виджет — это блок ```widget с JSON внутри текста заметки (body). DSH и окно на рабочем столе рисуют его как интерактивную карточку; клик по пункту или кнопкам − / + сам обновляет JSON в тексте заметки.',
    '',
    'Синтаксис: блок ```widget … ``` (как ```mermaid), внутри — JSON-объект.',
    '',
    'Общие поля:',
    '- type (обязательно): ' + WIDGET_TYPES.join(' | '),
    '- title — заголовок виджета (необязательно)',
    '- accent — violet | blue | cyan | green | amber | rose или "#rrggbb" (по умолчанию цвет заметки)',
    '',
    'Типы и поля:',
    '- progress — items: [{ "text": "...", "done": true|false }] (или строки "[x] текст"); label, unit (подпись в кольце, по умолчанию "готово")',
    '- checklist — title, items: [{ "text": "...", "done": true|false }]',
    '- counter — value, step (по умолчанию 1), min, max, target, unit, label',
    '- countdown — date ("2027-01-31" или "2027-01-31T18:00"), label',
    '- bars — items: [{ "label": "Пн", "value": 4 }] или объект { "Пн": 4 }, max',
    '- stat — items: [{ "label": "...", "value": 12, "unit"?: "%", "delta"?: 12 }]',
    '- quote — text, author',
    '',
    'Как править:',
    '- Отметить пункт: поменять "done" у нужного элемента items (клик в виджете делает это сам и перезаписывает JSON).',
    '- Счётчик: поменять "value" (кнопки − / + в виджете меняют его сами).',
    '- Остальные поля просто меняются по смыслу; JSON должен оставаться валидным, блок — начинаться с ```widget и заканчиваться ```.',
    '- В одной заметке может быть несколько блоков ```widget и обычный Markdown вокруг.',
    '- На рабочем столе заметка с виджетами показывает только виджеты; в DSH — весь текст заметки.',
  ].join('\n');
}

/** Human/agent reference: syntax, fields and ready examples (optionally one type). */
export function widgetGuide(type) {
  const wanted = String(type || '').trim().toLowerCase();
  const list = wanted ? WIDGET_EXAMPLES.filter((example) => example.type === wanted) : WIDGET_EXAMPLES;
  if (wanted && !list.length) {
    return `Неизвестный тип «${type}». Доступно: ${WIDGET_TYPES.join(', ')}.`;
  }
  const parts = [guideHeader()];
  parts.push('', 'Примеры:');
  for (const example of list) {
    parts.push('', `### ${example.name} (${example.type}) — ${example.hint}`, widgetSnippet(example));
  }
  return parts.join('\n');
}
