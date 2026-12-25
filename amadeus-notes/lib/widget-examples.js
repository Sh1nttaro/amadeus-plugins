// Widget examples: one source of truth for the agent tool (widgets_guide), the
// "Виджет" picker in the editor and the README. Each example is a ready-to-paste
// ```widget JSON block for a widget body — a widget is a display of something
// (progress, charts, a clock, a table, a picture, links…).

export const WIDGET_TYPES = [
  'progress', 'checklist', 'counter', 'countdown', 'bars', 'stat', 'quote',
  'line', 'pie', 'gauge', 'heatmap', 'clock', 'table', 'links', 'image', 'video', 'audio', 'rating', 'steps',
  'document',
];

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
  {
    type: 'line',
    name: 'График',
    hint: 'Линейный тренд по точкам',
    spec: {
      type: 'line',
      title: 'Логины за неделю',
      items: [
        { label: 'Пн', value: 12 },
        { label: 'Вт', value: 18 },
        { label: 'Ср', value: 15 },
        { label: 'Чт', value: 24 },
        { label: 'Пт', value: 21 },
        { label: 'Сб', value: 9 },
        { label: 'Вс', value: 14 },
      ],
      accent: 'blue',
    },
  },
  {
    type: 'pie',
    name: 'Круговая диаграмма',
    hint: 'Доли из нескольких значений',
    spec: {
      type: 'pie',
      title: 'Бюджет месяца',
      unit: 'к',
      donut: true,
      items: [
        { label: 'Разработка', value: 45, color: 'blue' },
        { label: 'Дизайн', value: 20, color: 'violet' },
        { label: 'Инфраструктура', value: 25, color: 'cyan' },
        { label: 'Прочее', value: 10, color: 'amber' },
      ],
    },
  },
  {
    type: 'gauge',
    name: 'Шкала',
    hint: 'Полукруглая шкала 0–100',
    spec: {
      type: 'gauge',
      title: 'Загрузка диска',
      value: 72,
      min: 0,
      max: 100,
      unit: '%',
      label: 'Занято',
      accent: 'amber',
    },
  },
  {
    type: 'heatmap',
    name: 'Активность',
    hint: 'Календарь активности как в GitHub',
    spec: {
      type: 'heatmap',
      title: 'Коммиты',
      weeks: 12,
      to: '2026-12-25',
      items: [
        { date: '2026-12-01', value: 3 },
        { date: '2026-12-02', value: 1 },
        { date: '2026-12-03', value: 5 },
        { date: '2026-12-08', value: 2 },
        { date: '2026-12-11', value: 6 },
        { date: '2026-12-15', value: 4 },
        { date: '2026-12-16', value: 1 },
        { date: '2026-12-18', value: 7 },
        { date: '2026-12-22', value: 2 },
        { date: '2026-12-24', value: 3 },
      ],
      accent: 'green',
    },
  },
  {
    type: 'clock',
    name: 'Часы',
    hint: 'Локальное время и время в других городах',
    spec: {
      type: 'clock',
      title: 'Время',
      seconds: true,
      date: true,
      zones: [
        { label: 'Москва', tz: 'Europe/Moscow' },
        { label: 'Лиссабон', tz: 'Europe/Lisbon' },
        { label: 'Токио', tz: 'Asia/Tokyo' },
      ],
    },
  },
  {
    type: 'table',
    name: 'Таблица',
    hint: 'Компактная таблица со строками и столбцами',
    spec: {
      type: 'table',
      title: 'Сервисы',
      columns: ['Сервис', 'Статус', 'Аптайм'],
      rows: [
        ['API', 'ok', '99.95%'],
        ['База', 'ok', '99.99%'],
        ['Очередь', 'warning', '99.1%'],
      ],
      accent: 'cyan',
    },
  },
  {
    type: 'links',
    name: 'Ссылки',
    hint: 'Список закладок и ссылок',
    spec: {
      type: 'links',
      title: 'Полезное',
      items: [
        { label: 'DeepSeek Harness', url: 'https://github.com/deepseek-ai/deepseek-harness', note: 'DSH' },
        { label: 'Mermaid', url: 'https://mermaid.js.org', note: 'диаграммы' },
        { label: 'Electron', url: 'https://www.electronjs.org' },
      ],
    },
  },
  {
    type: 'image',
    name: 'Картинка',
    hint: 'Изображение по ссылке или 📎 из медиатеки (local:имя)',
    spec: {
      type: 'image',
      title: 'Схема стенда',
      url: 'https://picsum.photos/seed/amadeus/640/360',
      caption: 'Замените url на своё изображение или прикрепите файл кнопкой 📎',
      alt: 'Схема стенда',
    },
  },
  {
    type: 'video',
    name: 'Видео',
    hint: 'Плеер: YouTube, Vimeo, Rutube, VK Видео, файл .mp4 или 📎',
    spec: {
      type: 'video',
      title: 'Видео',
      url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
      caption: 'Замените url на своё видео, прямой файл .mp4/.webm или прикрепите файл (local:имя)',
    },
  },
  {
    type: 'audio',
    name: 'Аудио',
    hint: 'Плеер: трек или плейлист, можно из медиатеки (local:имя)',
    spec: {
      type: 'audio',
      title: 'Плейлист',
      items: [
        { title: 'Трек 1', artist: 'SoundHelix', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3' },
        { title: 'Трек 2', artist: 'SoundHelix', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3' },
      ],
    },
  },
  {
    type: 'rating',
    name: 'Оценка',
    hint: 'Звёзды: клик ставит оценку',
    spec: {
      type: 'rating',
      title: 'Оценка релиза',
      value: 4,
      max: 5,
      label: 'Кликните по звезде',
      accent: 'amber',
    },
  },
  {
    type: 'steps',
    name: 'Этапы',
    hint: 'Таймлайн шагов: пройдено, текущий, дальше',
    spec: {
      type: 'steps',
      title: 'Этапы переезда',
      active: 1,
      items: [
        { text: 'Перенести базу', status: 'done' },
        { text: 'Настроить домены', status: 'active' },
        { text: 'Проверить бэкапы', status: 'todo' },
        { text: 'Переключить трафик', status: 'todo' },
      ],
    },
  },
  {
    type: 'document',
    name: 'Документ',
    hint: 'Файл из медиатеки: Markdown, Mermaid, текст/код, SVG, PDF или ссылка',
    spec: {
      type: 'document',
      title: 'Заметки',
      url: 'local:notes.md',
      maxHeight: 420,
    },
  },
];

/** The ```widget block for an example, ready to paste into a widget body. */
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
    'Виджет amadeus-notes — это карточка, которая что-то отображает. Её тело (body) — Markdown, а блок ```widget с JSON рисуется как наглядная карточка (в DSH и в окне на рабочем столе); у интерактивных типов клик сам обновляет JSON в теле.',
    '',
    'Синтаксис: блок ```widget … ``` (как ```mermaid), внутри — JSON-объект.',
    '',
    'Общие поля:',
    '- type (обязательно): ' + WIDGET_TYPES.join(' | '),
    '- title — заголовок виджета (необязательно)',
    '- accent — violet | blue | cyan | green | amber | rose или "#rrggbb" (по умолчанию цвет виджета)',
    '- style — оформление этой карточки (все поля необязательны): accent — violet | blue | cyan | green | amber | rose | "#rrggbb"; font — "sans" | "mono" | "serif"; scale — 0.85…1.5 (масштаб карточки); surface — "default" | "plain" | "soft" | "glass" | "neon"; radius — 0…28 (скругление, px); align — "left" | "center"',
    '',
    'Оформление виджета целиком (поля виджета, не JSON): theme — minimal | glass | terminal | neon (тема всех карточек виджета), font — sans | mono | serif, scale — 0.85…1.5 (размер текста и карточек). Блок со своим style перебивает тему.',
    '',
    'Примеры style (поле добавляется в JSON любого блока):',
    '- Неон: "style": { "surface": "neon", "radius": 18 }',
    '- Стекло: "style": { "surface": "glass", "accent": "#06b6d4" }',
    '- Терминал: "style": { "surface": "plain", "font": "mono", "radius": 8, "accent": "#22c55e" }',
    '- Минимал по центру: "style": { "surface": "plain", "align": "center", "font": "serif", "scale": 1.15 }',
    '- Крупный акцент: "style": { "accent": "#8b5cf6", "scale": 1.25, "radius": 24 }',
    '',
    'Типы и поля:',
    '- progress — items: [{ "text": "...", "done": true|false }] (или строки "[x] текст"); label, unit (подпись в кольце, по умолчанию "готово")',
    '- checklist — title, items: [{ "text": "...", "done": true|false }]',
    '- counter — value, step (по умолчанию 1), min, max, target, unit, label',
    '- countdown — date ("2027-01-31" или "2027-01-31T18:00"), label',
    '- bars — items: [{ "label": "Пн", "value": 4 }] или объект { "Пн": 4 }, max',
    '- stat — items: [{ "label": "...", "value": 12, "unit"?: "%", "delta"?: 12 }]',
    '- quote — text, author',
    '- line — items: [{ "label": "Пн", "value": 12 }] (или числа / { "Пн": 12 }), unit, min, max',
    '- pie — items: [{ "label": "...", "value": 45, "color"?: "blue" }], unit, donut (по умолчанию true)',
    '- gauge — value, min (0), max (100), unit, label',
    '- heatmap — items: [{ "date": "2026-12-25", "value": 3 }], weeks (12), max, to ("YYYY-MM-DD", по умолчанию сегодня)',
    '- clock — seconds (true), date (true), label, zones: [{ "label": "Москва", "tz": "Europe/Moscow" }]',
    '- table — columns: ["A", "B"], rows: [["a", "b"], …] или [{ "A": "a", "B": "b" }]',
    '- links — items: [{ "label": "Документация", "url": "https://...", "note"?: "..." }] (только http/https/mailto)',
    '- image — url (или src): https://…, data:image/… или local:имя.png; caption, alt, href (ссылка по клику)',
    '- video — url (или src): ссылка YouTube / Vimeo / Rutube / VK Видео / Ok.ru / Дзен, прямой файл .mp4/.webm/.ogv/.mov или local:имя.mp4; poster, caption, ratio ("16:9"), loop, muted, autoplay (всегда без звука), start (секунды), embed (явный iframe-URL с разрешённого хоста), file (true — считать url файлом)',
    '- audio — url (или src) — один трек, или items/tracks: [{ "title": "…", "artist": "…", "url": "https://….mp3", "cover"?: "https://…" }] — плейлист (mp3/ogg/wav/m4a/…, поток или local:имя.mp3); title, artist, cover, loop (повторять плейлист)',
    '- document — url (или src): файл из медиатеки local:имя.md / .mmd / .txt / .json / .svg / .pdf … или https://…; файл показывается по типу: .md/.markdown — Markdown с диаграммами и вложенными блоками ```widget (их можно нажимать — меняется сам файл в медиатеке), .mmd/.mermaid — диаграмма, .svg и картинки — изображение, .txt/.log/.json/.csv/.yml/.xml и код — блок кода, .pdf — ссылка-карточка, остальное — карточка файла со «Скачать»; title, caption, maxHeight (420)',
    '',
    'Локальные медиафайлы:',
    '- local:<имя> — файл из медиатеки плагина (папка ~/.dsh/storages/amadeus-notes/media/). В редакторе это кнопка 📎 или перетаскивание файла: файл загружается в медиатеку и в тело вставляется готовый блок ```widget с "url": "local:<имя>" — картинки, видео и аудио получают свои типы (image/video/audio), остальные файлы — тип document (.md, .mermaid, .txt, .json, .svg, .pdf, код…). Работает в DSH, в окне на рабочем столе и с телефона.',
    '- В окне на рабочем столе можно указать и обычный локальный путь ("url": "C:\\\\видео\\\\клип.mp4" или "file:///C:/видео/клип.mp4"); в DSH такая карточка покажет подсказку. Ссылки file:// из DSH намеренно не читаются.',
    '- rating — value, max (5), min (0), label (клик по звезде ставит оценку)',
    '- steps — items: [{ "text": "...", "status": "done"|"active"|"todo" }], active (номер текущего шага с 0)',
    '',
    'Как править:',
    '- Нажать как мышью: инструмент widgets_action (id, action: toggle / inc / set, block — номер блока ```widget с 0; index для toggle, delta для inc, value для set) меняет только нужный блок и не переписывает остальной текст.',
    '- Отметить пункт: поменять "done" у нужного элемента items (клик в виджете делает это сам и перезаписывает JSON; агент может так же через widgets_action).',
    '- Счётчик: поменять "value" (кнопки − / + в виджете меняют его сами; агент — widgets_action с "inc" и "delta").',
    '- Оценка: поменять "value" (клик по звезде в виджете ставит его сам; агент — widgets_action с "set" и "value").',
    '- Остальные поля просто меняются по смыслу; JSON должен оставаться валидным, блок — начинаться с ```widget и заканчиваться ```.',
    '- В одном виджете может быть несколько блоков ```widget и обычный Markdown вокруг.',
    '- На рабочем столе виджет с блоками ```widget показывает только карточки; в DSH — весь текст.',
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
