# amadeus-notes

Task manager «как в Jira» и виджеты — карточки, которые что-то отображают (Markdown, диаграммы Mermaid, интерактивные блоки ```` ```widget ````) — одним плагином для DeepSeek Harness. Виджеты и задачи можно вынести на рабочий стол Windows отдельными окнами, а на телефон открыть ту же страницу как PWA по QR-коду.

## Что это

Один плагин из трёх частей:

- **Host (`lib/index.js`)** — same-origin HTTP-маршруты для страницы и 25 инструментов агенту (14 новых имён `widgets_*` и 11 старых `notes_*` как алиасы); данные лежат в `~/.dsh/storages/amadeus-notes/{tasks,widgets,desktop}.json`, локальные медиафайлы — в `~/.dsh/storages/amadeus-notes/media/`.
- **Client (`lib/client.js`)** — интерфейс на **MUI 7** (React 18 поставляет shell DSH как seed-модуль, MUI/Emotion собраны в бандл esbuild из `src/`); цвета берутся из токенов `--dsw-alias-*` и следуют светлой/тёмной теме приложения:
  - **пункт «Задачи и виджеты»** в сайдбаре сразу под **Plugins** (`sidebar.panellist` → панель `main` с ключом `amadeus-notes`);
  - та же страница доступна карточкой **«Задачи и виджеты»** в разделе **Plugins** (группа Official);
  - внутри две вкладки — **Задачи** и **Виджеты**; в шапке — кнопка **«Рабочий стол»** (шторка закреплённых окон) и **«С телефоном»** (мобильный доступ и QR-код).
- **Companion (`companion/`)** — отдельное Electron-приложение, которое рисует закреплённые элементы как маленькие окна без рамки на рабочем столе (запускается хостом из того же runtime, что и live2d/live3d).
- **Mobile (`lib/mobile.js` + `mobile/`)** — необязательный HTTP-мост в локальной сети с авторизацией по токену и отдельная standalone-оболочка (PWA) для телефона: тот же бандл `lib/client.js`, те же данные и обработчики API, что у DSH.

## Вкладка «Задачи»

- Канбан-доска: **К выполнению → В работе → На проверке → Готово**, карточки перетаскиваются между колонками и внутри колонки (ручной порядок); колонки сортируются «Вручную / по приоритету / по сроку».
- Меню **⋯** на карточке и в строке списка: смена статуса, на рабочий стол, дублировать, в архив / из архива, удалить (второй клик — подтверждение).
- Типы: Задача / История / Баг. Приоритеты: Самый низкий … Критический.
- Поля: название, описание (Markdown, в том числе диаграммы Mermaid), тип, статус, приоритет, метки, срок, исполнитель.
- **Чек-лист подзадач** `checklist: [{ id, text, done }]`: прогресс (`2/5`) на карточке, в списке и в окне на рабочем столе; правка в модалке; в истории — `чек-лист: 1/2 → 2/2`.
- **Связи задач:** родительская задача (`parent`) и зависимости (`dependsOn`); на карточке и в списке — теги `↳` / `⛔` / `⧗`. При закрытии задачи с незакрытыми зависимостями показывается предупреждение (и в модалке, и в ответе агента). Циклы и ссылки на себя отбрасываются, при удалении задачи ссылки на неё очищаются.
- Список: сортируемый кликом заголовок (стрелки), смена статуса прямо в строке, колонки «Исполнитель» и «Связи», прогресс чек-листа под названием.
- Быстрые фильтры **Просроченные / Сегодня/скоро / Без срока**, фильтр по исполнителю, счётчики **Всего / В работе / Просрочено**, переключатель **Архив (N)**.
- **Архив** (`archived`, `archivedAt`): задачи скрыты из активных списков и доски, возвращаются из архива в один клик.
- **Массовые действия:** чекбоксы на карточках и в таблице (выбрать все), панель выбранных — сменить статус, добавить метки, в архив / из архива, удалить с подтверждением.
- Панель задачи: редактирование, чек-лист, связи, комментарии, история изменений, дублирование, архив, удаление с подтверждением.
- Быстрое добавление в колонку (Enter), поиск (в том числе по чек-листу), фильтры по типу / приоритету / метке, вид «Доска» и «Список».
- Кнопка **«На рабочий стол»** в окне задачи; значок монитора на карточке показывает, что задача уже на столе.

## Вкладка «Виджеты»

Виджет — это карточка, которая что-то отображает: отметки прогресса, график, часы, таблицу, ссылки, картинку, видео, музыку, цитату. Поэтому всё, что раньше называлось «заметкой», теперь называется виджетом: та же карточка с Markdown-разметкой внутри.

- Список виджетов (поиск, закреплённые сверху, цветная полоса, дата, теги; в превью — «3 виджета · текст» по числу блоков ```widget) и редактор.
- **Одно живое поле** вместо «текст + предпросмотр»: содержимое сразу отрисовано со стилями (заголовки, списки, чекбоксы, цитаты, блоки кода, таблицы, ссылки, картинки, **диаграммы Mermaid** и **блоки-виджеты**). Клик по блоку превращает только его в Markdown для правки; Enter / Esc / уход фокуса возвращают рендер. Клик по чекбоксу переключает `[ ]` ↔ `[x]`.
- Панель форматирования работает по активному блоку: жирный, курсив, зачёркнутый, H2, списки, чек-лист, цитата, код, блок кода, **Mermaid**, **Виджет** (меню с примерами всех 19 типов), **📎** (прикрепить файл в медиатеку), ссылка, таблица, разделитель.
- **Медиатека:** кнопка 📎 в панели форматирования или перетаскивание файлов (картинки, видео, аудио) на поле загружает их в `~/.dsh/storages/amadeus-notes/media/` и вставляет готовый блок ```` ```widget ```` с `"url": "local:<имя>"` (тип определяется по файлу). Файл с тем же именем не перезаписывается — получает суффикс `-2`.
- Mermaid (`companion/vendor/mermaid.min.js`, MIT) подгружается лениво — только если в тексте есть блок ```mermaid.
- Закрепление, цвета, теги, автосохранение (≈0,65 с после последнего ввода).
- Кнопка **«На рабочий стол»** в редакторе виджета.

## Блоки-виджеты

Внутри `body` виджета может быть сколько угодно блоков ```` ```widget ```` с JSON — каждый рисуется наглядной карточкой. Агент правит её тем же `widgets_update`, что и текст, а «нажать» элемент (пункт, счётчик, оценку) может инструментом `widgets_action` — он меняет только нужный блок.

````markdown
```widget
{
  "type": "progress",
  "title": "Переезд на сервер",
  "accent": "cyan",
  "items": [
    { "text": "Перенести базу", "done": true },
    { "text": "Настроить домены", "done": false }
  ]
}
```
````

| Тип | Что показывает | Основные поля |
| --- | --- | --- |
| `progress` | Кольцо прогресса и список пунктов | `items: [{ text, done }]`, `label`, `unit` |
| `checklist` | Полоса выполнения и переключаемый список | `items: [{ text, done }]` |
| `counter` | Большое число с кнопками − / + и целью | `value`, `step`, `min`, `max`, `target`, `unit` |
| `countdown` | Дни : часы : минуты : секунды до даты | `date` (ISO или `YYYY-MM-DDTHH:mm`) |
| `bars` | Столбчатая диаграмма | `items: [{ label, value }]` или `{ "Пн": 4, "Вт": 6 }`, `max` |
| `stat` | Несколько показателей в ряд и изменение | `items: [{ label, value, unit, delta }]` |
| `quote` | Крупная цитата с подписью | `text`, `author` |
| `line` | Линейный график тренда | `items: [{ label, value }]` (или числа / `{ "Пн": 12 }`), `unit`, `min`, `max` |
| `pie` | Круговая / кольцевая диаграмма долей | `items: [{ label, value, color? }]`, `unit`, `donut` |
| `gauge` | Полукруглая шкала | `value`, `min` (0), `max` (100), `unit`, `label` |
| `heatmap` | Календарь активности как в GitHub | `items: [{ date, value }]`, `weeks` (12), `max`, `to` |
| `clock` | Локальное время и часы других городов | `seconds`, `date`, `zones: [{ label, tz }]` |
| `table` | Компактная таблица | `columns`, `rows` (массивы или объекты по столбцам) |
| `links` | Список ссылок и закладок | `items: [{ label, url, note? }]` (только `http`, `https`, `mailto`) |
| `image` | Картинка по ссылке или из медиатеки | `url` (`https://…`, `data:image/…` или `local:<имя>`), `caption`, `alt`, `href` |
| `video` | Видеоплеер: YouTube / Vimeo / Rutube / VK Видео / Ok.ru / Дзен, прямой файл или медиатека | `url` (или `src`): ссылка, прямой файл или `local:<имя>.mp4`; `poster`, `caption`, `ratio`, `loop`, `muted`, `autoplay` (без звука), `start`, `embed` (iframe только с разрешённых хостов), `file` |
| `audio` | Аудиоплеер: один трек или плейлист | `url` / `src` или `items: [{ title, artist, url, cover? }]`, `loop` (ссылка `http(s)`, `data:audio/` или `local:<имя>`) |
| `rating` | Оценка звёздами | `value`, `max` (5), `min` (0), `label` |
| `steps` | Таймлайн этапов | `items: [{ text, status: done\|active\|todo }]`, `active` |

- Общие поля: `title` (заголовок карточки), `accent` (цвет: `violet`, `blue`, `cyan`, `green`, `amber`, `rose` или `#rrggbb`; по умолчанию — цвет виджета). Для списков также принимаются строки `"[x] готово"` и `{ label, checked }`.
- **Интерактивность:** клик по пункту `progress` / `checklist` переключает `done`, клик по − / + у `counter` меняет `value` в пределах `min`…`max`, клик по звезде `rating` ставит оценку. В DSH клик переписывает JSON блока и сохраняет виджет; в окне на рабочем столе клик через IPC (`desktop:action`) атомарно перезаписывает `widgets.json`, а страница подхватывает изменение при опросе. То же самое умеет агент инструментом `widgets_action` (`toggle` / `inc` / `set` с номером блока `block`): он переписывает только выбранный блок, остальной текст виджета не трогает. Остальные типы — только отображение (у `video` и `audio` играют встроенные плееры: нативные контролы, переключение треков в плейлисте; JSON они не меняют).
- **Анимации:** кольцо прогресса заполняется, столбцы растут, график прорисовывается, число «набегает», галочка щёлкает, countdown пульсирует, карточка появляется. При изменении данных анимация повторяется; `prefers-reduced-motion` её отключает.
- **Окно виджета на рабочем столе:** если в `body` есть блоки `widget`, окно показывает только эти карточки (без текста и заголовков Markdown) и клики в нём работают; если блоков нет — как раньше, весь Markdown. В задаче виджеты в описании рисуются только для чтения.
- Битый JSON или неизвестный `type` не ломают страницу: вместо карточки показывается сообщение с исходным текстом блока и подсказка по типам.
- Один и тот же рендерер (`companion/renderer/widgetbox.js`) используют и DSH, и окна на рабочем столе; тема берётся из CSS-переменных `--aw-*` (в DSH — из токенов `--dsw-alias-*`, в companion — из цветов окна).
- **Видео и музыка:** `video` принимает ссылки YouTube (`watch`, `youtu.be`, `shorts`, `embed`, `live`), Vimeo, Rutube, VK Видео, Ok.ru и Дзен — они превращаются в embed-URL — или прямой файл `.mp4/.webm/.ogv/.mov`; явный `embed` разрешён только для белого списка хостов (`EMBED_HOSTS`), `javascript:`/`ftp:` и чужие iframe отбрасываются. `audio` — один трек или плейлист до 50 треков (`http(s)`, `data:audio/`, `local:`), обложка — `http(s)`/`data:image/`/`local:`. Автоплей в браузере работает только без звука. В companion CSP окна разрешает `media-src` и `frame-src` для `http(s)` и `file:` (для медиатеки и локальных путей), а `update()` не пересоздаёт плеер, пока ссылка/плейлист те же, — воспроизведение не сбрасывается при обновлении данных.
- **Локальные медиафайлы:** JSON виджета никогда не хранит путей — только `local:<имя>` из медиатеки `~/.dsh/storages/amadeus-notes/media/` (имя санитайзится: без папок, `..` и управляющих символов, обход каталога невозможен). В DSH такой файл отдаёт маршрут `/amadeus-notes/media/<имя>` с поддержкой `Range` (перемотка видео и аудио работает), поэтому картинки, видео и музыка играют и в DSH, и в окне на рабочем столе (окно читает тот же файл через `file://`). Дополнительно **только в окне на рабочем столе** можно указать обычный локальный путь — `C:\видео\клип.mp4`, `\\сервер\шара\клип.mp4` или `file:///C:/видео/клип.mp4`; в DSH на месте такой карточки показывается подсказка «локальный файл откроется только в окне на рабочем столе», а `file://` из DSH намеренно не читается.
- **Агенту:** инструмент `widgets_guide` (`type` необязателен) возвращает справку и готовые примеры всех 19 типов; в описаниях `widgets_create` / `widgets_update` тоже сказано про ```widget. `widgets_action` «нажимает» элемент блока: `toggle` + `index` (пункт), `inc` + `delta` (счётчик), `set` + `value` (оценка/значение); номер блока `block` — с 0. Примеры — единый источник `lib/widget-examples.js` (его же отдаёт меню «Виджет» и маршрут `/amadeus-notes/widget-examples`).

## Виджеты и задачи на рабочем столе

- Закреплённые окна хранятся в `~/.dsh/storages/amadeus-notes/desktop.json`: `{ version, hidden, widgets: [{ id, kind: "widget"|"task", refId, x, y, w, h, top, hidden, created }] }`.
- **Шторка «Рабочий стол»** — кнопка с монитором в шапке страницы (и в компактной вкладке Plugins) открывает выезжающую панель: общий переключатель «Показывать на рабочем столе» (`hidden` в `desktop.json`) и список закреплённых виджетов и задач с отдельной кнопкой-глазом (скрыть/показать окно) и «×» (убрать с рабочего стола). Esc или клик по затемнению закрывают шторку. Скрытые окна остаются закреплёнными: окна не пересоздаются, companion просто прячет и снова показывает их.
- Companion (`companion/main.js`) — по одному небольшому окну без рамки на каждый закреплённый элемент: перетаскивание за заголовок (позиция сохраняется), авто-высота по содержимому, кнопка «поверх окон» (слева) и «×» — убрать с рабочего стола.
- Окна читают те же `widgets.json` / `tasks.json` (опрос ~0,6 с), поэтому правки в DSH и агентом видны сразу. Удаление виджета/задачи убирает и его окно.
- Companion запускается хостом сам при добавлении окна и при старте DSH, если окна уже есть; выходит, когда закреплённых окон не осталось или DSH закрыт. При выключенной шторке companion остаётся запущенным и держит окна скрытыми, чтобы включение было мгновенным. Нужен общий Electron runtime — как у `amadeus-live2d`/`amadeus-live3d` (`C:\Users\mmilyaev\amadeus-runtime\electron\electron.exe` или `AMADEUS_RUNTIME`). Без runtime закрепление всё равно сохраняется, а страница сообщает об ошибке запуска.
- Свой `userData` (`%TEMP%\amadeus-notes-desktop`), чтобы не конфликтовать с окнами live2d/live3d. Отладка: `AMADEUS_NOTES_DEBUG=1` в окружении хоста.

## Доступ с телефона (PWA)

- Кнопка **«С телефоном»** в шапке страницы открывает диалог: переключатель **«Доступ с телефона»**, QR-код, список адресов (с метками «Локальная сеть» / «Tailscale»), поле порта, «Пересоздать токен». На узком экране кнопка сворачивается в иконку.
- Мост **выключен по умолчанию**. Включение поднимает отдельный HTTP-сервер (`lib/mobile.js`) на `0.0.0.0:<порт>` (по умолчанию `19390`, порт 1024–65535 можно менять на лету; занятый порт — ошибка «Порт N уже занят», настройки откатываются). Конфиг — `~/.dsh/storages/amadeus-notes/mobile.json` `{ enabled, port, token }`; при старте DSH включённый мост поднимается сам (`restore()`), настройки живут в том же хранилище.
- Вход по ссылке из QR: `GET /m/<token>` → `302` на `/` + `set-cookie: an-mobile=<token>; Path=/; HttpOnly; SameSite=Lax; Max-Age=1 год`. Токен (`randomBytes(24).toString('base64url')`) сравнивается timing-safe; без cookie (или заголовка `x-an-token`) API отвечает `401`, а HTML-запрос — страницей-подсказкой. «Пересоздать токен» мгновенно отключает старые ссылки и cookie; «выключить» останавливает сервер.
- За мостом — **те же обработчики маршрутов**, что у DSH (`buildRoutes()` в `lib/index.js`): `/amadeus-notes/state|tasks|widgets|notes|desktop|widget-examples|media|assets/*`, с теми же правилами CSRF (`sec-fetch-site: cross-site` → `403`, POST только `application/json`, кроме сырой загрузки `/media`). Данные не копируются: телефон, DSH, агент и окна рабочего стола пишут в `tasks.json`, `widgets.json`, `desktop.json`, `media/`.
- Оболочка телефона: `mobile/index.html` (viewport, manifest, theme-color, светлая/тёмная тема по `prefers-color-scheme`), `mobile/boot.js` (шим `__ModuleLoader__` и слота `main`), `mobile/jsx-runtime.js`, `mobile/loader.js`, `mobile/sw.js` (pass-through service worker — нужен только для установки как PWA), `mobile/manifest.webmanifest`, иконки `mobile/icon-192.png`/`icon-512.png` (генерируются `npm run build:icons`), вендоренные React 18 UMD в `mobile/vendor/`. Статика раздаётся мостом по путям `/`, `/manifest.webmanifest`, `/sw.js`, `/icons/*`, `/vendor/{react,react-dom,jsx-runtime,loader,boot,client}.js`; в профиле DSH `node_modules` нет, поэтому React для оболочки лежит в `mobile/vendor/`.
- Адаптив (только `sx`-брейкпоинты): доска задач на `xs` — горизонтальный скролл со snap по колонкам, модалка задачи — почти full-screen, шапка компактнее (кнопки-иконки), сайдбар виджетов ограничен по высоте.
- **Установка на телефон:** открыть ссылку из QR в браузере (Android Chrome / iOS Safari) → «Установить приложение» / «Поделиться → На экран „Домой“». Вне дома нужен Tailscale на ПК и телефоне (адрес `100.64.0.0/10` подписывается «Tailscale»); в домашней Wi-Fi — адрес «Локальная сеть». Ссылка работает, пока запущен DSH. Отдельного APK с нативным home-screen виджетом Android здесь нет (PWA даёт иконку на домашнем экране, но не системный виджет).

## Инструменты агента

| Инструмент | Что делает |
| --- | --- |
| `widgets_list_tasks` | Список задач с фильтрами `status`, `type`, `priority`, `label`, `assignee`, `overdue`, `archived` (по умолчанию архив скрыт), `query` |
| `widgets_get_task` | Задача целиком по ключу (`NT-3`) или id |
| `widgets_create_task` | Создать задачу; можно сразу `checklist` (по строке на пункт, `[x]` — готов), `parent`, `dependsOn` (ключи или id) |
| `widgets_update_task` | Изменить поля задачи, добавить комментарий (`comment`), `checklist` целиком, `parent` / `dependsOn`, `archived: true/false`; при закрытии заблокированной задачи возвращает `warning` |
| `widgets_checklist_action` | Один пункт чек-листа: `toggle`, `set` (`done`), `add` (`text`), `remove`, `clear`; `index` с 0 |
| `widgets_duplicate_task` | Копия задачи: новый ключ, `todo`, без связей/комментариев/архива, чек-лист неотмечен |
| `widgets_delete_task` | Удалить задачу; ссылки на неё в других задачах очищаются |
| `widgets_list` | Список виджетов (превью, без текста) |
| `widgets_read` | Виджет целиком (Markdown + блоки ```widget) |
| `widgets_create` | Создать виджет (в `body` можно вставлять блоки ```` ```widget ````) |
| `widgets_update` | Изменить виджет (в т.ч. текст блоков-виджетов) |
| `widgets_action` | «Нажать» элемент блока: `toggle` (`index`), `inc` (`delta`), `set` (`value`); `block` — номер блока с 0; остальной текст не трогает |
| `widgets_delete` | Удалить виджет |
| `widgets_guide` | Справка и готовые примеры блоков-виджетов; `type` — показать один тип |

Старые имена `notes_list_tasks`, `notes_get_task`, …, `notes_list_notes`, `notes_read_note`, `notes_create_note`, `notes_update_note`, `notes_delete_note`, `notes_widget_guide` зарегистрированы алиасами и работают так же.

## Маршруты

- `GET /amadeus-notes/state` — всё состояние для страницы: `{ ok, tasks, widgets, desktop, desktopHidden, meta }`.
- `GET|POST /amadeus-notes/mobile` — управление мобильным мостом (только на сервере DSH, в мобильный мост не попадает): `GET` — `{ ok, enabled, running, port, token, urls: [{ label, ip, url }], error }`; `POST` — `op`: `enable` (`port`), `disable`, `rotate`, `port` (`port`); ответ — тот же статус (`ok: false` + `error` при ошибке).
- `GET|POST /amadeus-notes/tasks` — `op`: `create`, `update`, `comment`, `delete`, `duplicate`, `bulk` (`ids` + `patch` / `addLabels` / `delete: true`), `reorder` (`ids`, `status`, `moveId`); ответ на изменение может содержать `warning` / `warnings`.
- `GET|POST /amadeus-notes/widgets` — `op`: `create`, `update`, `delete`; ответ — `{ ok, widget }`. Старый путь `/amadeus-notes/notes` оставлен алиасом.
- `GET|POST /amadeus-notes/desktop` — окна рабочего стола: `op`: `add` (`kind: "widget"|"task"`, `refId`), `remove` (`id`), `update` (`id`, `patch`, в т.ч. `hidden`), `visibility` (`hidden: true|false` — общий переключатель шторки); ответ содержит `widgets`, `desktopHidden` и `desktopError`, если окна не удалось запустить.
- `GET /amadeus-notes/assets/mermaid.min.js` — вендоренный Mermaid для страницы (отдаётся same-origin, с кэшем на сутки).
- `GET /amadeus-notes/assets/widgetbox.js` — общий рендерер блоков-виджетов (тот же файл, что и в `companion/renderer/widgetbox.js`; без кэша).
- `GET /amadeus-notes/widget-examples` — `{ ok, examples: [{ type, name, hint, snippet }] }` для меню «Виджет».
- `GET /amadeus-notes/media` — список файлов медиатеки: `{ ok, files: [{ name, size, mtime, mime, url: "local:<имя>" }] }` (свежие сверху).
- `GET|HEAD /amadeus-notes/media/<имя>` — файл медиатеки с `Content-Type` по расширению, `Accept-Ranges: bytes` и `Range` (`206` + `Content-Range`; неверный диапазон — `416`). Имя проверяется: что-то кроме имени файла (`..`, `/`, `\`) — `400`, нет файла — `404`.
- `POST /amadeus-notes/media` — загрузка (тело запроса — сам файл, не JSON): имя в заголовке `x-media-name` (`encodeURIComponent`), `Content-Type` — тип файла. Ответ: `{ ok, name, url: "local:<имя>", size }`; имя санитайзится, занятое имя получает суффикс `-2`, лимит 2 ГБ (`413`).

POST к `/tasks`, `/widgets`, `/desktop` принимает только `application/json`, cross-site запросы (`sec-fetch-site: cross-site`) отклоняются для всех маршрутов; `/media` дополнительно требует cookie-аутентификацию, как и остальные.

## Хранилище

`~/.dsh/storages/amadeus-notes/tasks.json`, `widgets.json`, `desktop.json` и `mobile.json` (настройки мобильного моста), атомарная запись (tmp + rename). Каждое чтение идёт с диска, поэтому агент, страница и окна на рабочем столе всегда видят общие изменения. Медиатека — папка `~/.dsh/storages/amadeus-notes/media/` (загрузки пишутся во временный `.upload-*.tmp` и переименовываются по завершении).

**Миграция со старых версий:** при первом чтении `notes.json` (`{ notes: [...] }`) переписывается в `widgets.json` (`{ widgets: [...] }`), а сам `notes.json` сохраняется рядом как `notes.json.migrated`; в `desktop.json` `kind: "note"` заменяется на `"widget"`. Companion тоже читает оба варианта, если запущен раньше хоста.

## Сборка клиента

Исходники интерфейса лежат в `src/` (`main.jsx` — точка входа, `App.jsx`, `tasks.jsx`, `widgets.jsx`, `desktop-drawer.jsx`, `mobile-dialog.jsx`, `markdown-field.jsx`, `markdown.jsx`, `theme.js`, `styles.js`, `components.jsx`, `utils.js`, `api.js`, `constants.js`). В репозитории уже лежит собранный `lib/client.js`, поэтому DSH и копия профиля работают без сборки; пересобирать нужно только после правок `src/`.

```powershell
cd amadeus-notes
npm install          # devDependencies: esbuild, @mui/material, @mui/icons-material, @emotion/*, react, react-dom, jsdom, qrcode-generator
npm run build:client # scripts/build-client.mjs -> lib/client.js
npm run build:icons  # scripts/make-mobile-icons.mjs -> mobile/icon-192.png, mobile/icon-512.png (чистый zlib PNG)
```

QR-код в диалоге «С телефоном» рисуется пакетом `qrcode-generator` (SVG из `getModuleCount()/isDark()`, без canvas — работает и в jsdom-тесте). Мобильная оболочка в `mobile/` (`index.html`, `boot.js`, `jsx-runtime.js`, `loader.js`, `sw.js`, `manifest.webmanifest`, иконки, `vendor/react*.production.min.js`) — статика, собирать её не нужно; `vendor/` с React UMD обновляется копированием из `node_modules/react/umd` и `node_modules/react-dom/umd`.

`scripts/build-client.mjs` собирает один браузерный CJS-бандл (`format: "cjs"`, `platform: "browser"`, `jsx: "automatic"`) в обёртке `window.__ModuleLoader__.load({ id: "amadeus-notes", factory })`; `react`, `react/jsx-runtime`, `react-dom`, `react-dom/client` оставлены внешними — DSH передаёт их в `factory(require)` как seed-модули.

Тема строится в `src/theme.js` из CSS-токенов shell (`--dsw-alias-*` на `body`, значения светлой и тёмной темы продублированы как fallback) и пересобирается при переключении `body[data-ds-dark-theme]` через `MutationObserver`; `CssBaseline` не используется, шрифт наследуется от приложения.

`node_modules/` не коммитится и не копируется в профиль DSH: при синхронизации профиля исключайте его (`/XD node_modules`), а при обновлении копии используйте `/MIR`:

```powershell
robocopy amadeus-notes "$env:USERPROFILE\.dsh\profiles\desktop\plugins\amadeus-notes" /MIR /XD node_modules
```

## Установка в профиль

```powershell
# 1) скопировать плагин в профиль (без node_modules; или сделать junction)
robocopy amadeus-notes "$env:USERPROFILE\.dsh\profiles\desktop\plugins\amadeus-notes" /MIR /XD node_modules
# 2) junction в node_modules профиля
New-Item -ItemType Junction -Path "$env:USERPROFILE\.dsh\profiles\desktop\node_modules\amadeus-notes" -Target "$env:USERPROFILE\.dsh\profiles\desktop\plugins\amadeus-notes"
```

В `.dsh/profiles/desktop/package.json`: добавить `"amadeus-notes": "link:./plugins/amadeus-notes"` в `dependencies` и `"amadeus-notes"` в `dsh.profile.bundles`. После перезапуска DSH в сайдбаре (под **Plugins**) появится пункт «Задачи и виджеты», а в разделе **Plugins** — карточка плагина. Для `robocopy` коды возврата 0–7 — норма (не ошибка).

## Тесты

```powershell
cd amadeus-notes
npm test
# или: node --test test/store.test.mjs test/widgets.test.mjs test/client-dom.test.cjs test/mobile.test.mjs
```

`test/store.test.mjs` — хранилище, чек-лист (`lib/task-action.js`), связи и циклы, дубликаты, архив, массовые действия, порядок в колонках, медиатека (имена, MIME, список), окна рабочего стола и миграция старых файлов; `test/widgets.test.mjs` — формат ```widget (разбор, клики, действия агента `widgets_action`, примеры, справка агента, локальные медиа-ссылки, рендер Markdown в companion); `test/client-dom.test.cjs` — DOM-стенд клиента на jsdom с настоящими React 18 и MUI: вкладка «Задачи» (доска, фильтры, меню карточки, массовые действия, архив, диалог задачи с историей/чек-листом/связями, таблица, шторка «Рабочий стол»), редактор виджетов (живое поле, блоки ```widget, форматирование, чек-листы, меню примеров, автосохранение 650 мс, закрепление, создание/удаление), медиатека (📎 и drag-and-drop) и диалог «С телефоном» (включение моста, QR, ссылки, порт, пересоздание токена, выключение); `test/mobile.test.mjs` — мобильный мост (`lib/mobile.js`) на настоящих HTTP-сокетах: нормализация конфига и адресов (LAN/Tailscale), вход по `/m/<token>` и HttpOnly-cookie, `401` без токена, статика оболочки, CRUD через мост с теми же правилами CSRF/JSON, `rotate`/`disable`/`port` с откатом при занятом порте, `restore()` после «перезапуска», контрольный маршрут `/amadeus-notes/mobile`. DOM-тесту нужны установленные devDependencies (`npm install`).
