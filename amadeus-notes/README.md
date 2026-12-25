# amadeus-notes

Task manager «как в Jira» и виджеты — карточки, которые что-то отображают (Markdown, диаграммы Mermaid, интерактивные блоки ```` ```widget ````) — одним плагином для DeepSeek Harness. Виджеты и задачи можно вынести на рабочий стол Windows отдельными окнами.

## Что это

Один плагин из трёх частей:

- **Host (`lib/index.js`)** — same-origin HTTP-маршруты для страницы и 22 инструмента агенту (11 новых имён `widgets_*` и 11 старых `notes_*` как алиасы); данные лежат в `~/.dsh/storages/amadeus-notes/{tasks,widgets,desktop}.json`.
- **Client (`lib/client.js`)** — интерфейс на UI-ките приложения (`@deepseek-ai/dsh-client-ui-primitives` + токены `--dsw-alias-*`):
  - **пункт «Задачи и виджеты»** в сайдбаре сразу под **Plugins** (`sidebar.panellist` → панель `main` с ключом `amadeus-notes`);
  - та же страница доступна карточкой **«Задачи и виджеты»** в разделе **Plugins** (группа Official);
  - внутри две вкладки — **Задачи** и **Виджеты**.
- **Companion (`companion/`)** — отдельное Electron-приложение, которое рисует закреплённые элементы как маленькие окна без рамки на рабочем столе (запускается хостом из того же runtime, что и live2d/live3d).

## Вкладка «Задачи»

- Канбан-доска: **К выполнению → В работе → На проверке → Готово**, карточки перетаскиваются мышью.
- Типы: Задача / История / Баг. Приоритеты: Самый низкий … Критический.
- Поля: название, описание (Markdown, в том числе диаграммы Mermaid), тип, статус, приоритет, метки, срок, исполнитель.
- Панель задачи: редактирование, комментарии, история изменений, удаление с подтверждением.
- Быстрое добавление в колонку (Enter), поиск, фильтры по типу / приоритету / метке, вид «Доска» и «Список».
- Кнопка **«На рабочий стол»** в окне задачи; значок монитора на карточке показывает, что задача уже на столе.

## Вкладка «Виджеты»

Виджет — это карточка, которая что-то отображает: отметки прогресса, график, часы, таблицу, ссылки, картинку, видео, музыку, цитату. Поэтому всё, что раньше называлось «заметкой», теперь называется виджетом: та же карточка с Markdown-разметкой внутри.

- Список виджетов (поиск, закреплённые сверху, цветная полоса, дата, теги; в превью — «3 виджета · текст» по числу блоков ```widget) и редактор.
- **Одно живое поле** вместо «текст + предпросмотр»: содержимое сразу отрисовано со стилями (заголовки, списки, чекбоксы, цитаты, блоки кода, таблицы, ссылки, картинки, **диаграммы Mermaid** и **блоки-виджеты**). Клик по блоку превращает только его в Markdown для правки; Enter / Esc / уход фокуса возвращают рендер. Клик по чекбоксу переключает `[ ]` ↔ `[x]`.
- Панель форматирования работает по активному блоку: жирный, курсив, зачёркнутый, H2, списки, чек-лист, цитата, код, блок кода, **Mermaid**, **Виджет** (меню с примерами всех 19 типов), ссылка, таблица, разделитель.
- Mermaid (`companion/vendor/mermaid.min.js`, MIT) подгружается лениво — только если в тексте есть блок ```mermaid.
- Закрепление, цвета, теги, автосохранение (≈0,65 с после последнего ввода).
- Кнопка **«На рабочий стол»** в редакторе виджета.

## Блоки-виджеты

Внутри `body` виджета может быть сколько угодно блоков ```` ```widget ```` с JSON — каждый рисуется наглядной карточкой. Агент правит её тем же `widgets_update`, что и текст.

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
| `image` | Картинка по ссылке с подписью | `url`, `caption`, `alt`, `href` |
| `video` | Видеоплеер: YouTube / Vimeo / Rutube / VK Видео / Ok.ru / Дзен или прямой файл | `url` (или `src`), `poster`, `caption`, `ratio`, `loop`, `muted`, `autoplay` (без звука), `start`, `embed` (iframe только с разрешённых хостов), `file` |
| `audio` | Аудиоплеер: один трек или плейлист | `url` / `src` или `items: [{ title, artist, url, cover? }]`, `loop` |
| `rating` | Оценка звёздами | `value`, `max` (5), `min` (0), `label` |
| `steps` | Таймлайн этапов | `items: [{ text, status: done\|active\|todo }]`, `active` |

- Общие поля: `title` (заголовок карточки), `accent` (цвет: `violet`, `blue`, `cyan`, `green`, `amber`, `rose` или `#rrggbb`; по умолчанию — цвет виджета). Для списков также принимаются строки `"[x] готово"` и `{ label, checked }`.
- **Интерактивность:** клик по пункту `progress` / `checklist` переключает `done`, клик по − / + у `counter` меняет `value` в пределах `min`…`max`, клик по звезде `rating` ставит оценку. В DSH клик переписывает JSON блока и сохраняет виджет; в окне на рабочем столе клик через IPC (`desktop:action`) атомарно перезаписывает `widgets.json`, а страница подхватывает изменение при опросе. Остальные типы — только отображение (у `video` и `audio` играют встроенные плееры: нативные контролы, переключение треков в плейлисте; JSON они не меняют).
- **Анимации:** кольцо прогресса заполняется, столбцы растут, график прорисовывается, число «набегает», галочка щёлкает, countdown пульсирует, карточка появляется. При изменении данных анимация повторяется; `prefers-reduced-motion` её отключает.
- **Окно виджета на рабочем столе:** если в `body` есть блоки `widget`, окно показывает только эти карточки (без текста и заголовков Markdown) и клики в нём работают; если блоков нет — как раньше, весь Markdown. В задаче виджеты в описании рисуются только для чтения.
- Битый JSON или неизвестный `type` не ломают страницу: вместо карточки показывается сообщение с исходным текстом блока и подсказка по типам.
- Один и тот же рендерер (`companion/renderer/widgetbox.js`) используют и DSH, и окна на рабочем столе; тема берётся из CSS-переменных `--aw-*` (в DSH — из токенов `--dsw-alias-*`, в companion — из цветов окна).
- **Видео и музыка:** `video` принимает ссылки YouTube (`watch`, `youtu.be`, `shorts`, `embed`, `live`), Vimeo, Rutube, VK Видео, Ok.ru и Дзен — они превращаются в embed-URL — или прямой файл `.mp4/.webm/.ogv/.mov`; явный `embed` разрешён только для белого списка хостов (`EMBED_HOSTS`), `javascript:`/`ftp:` и чужие iframe отбрасываются. `audio` — один трек или плейлист до 50 треков (`http(s)`, `data:audio/`), обложка только `http(s)`/`data:image/`. Автоплей в браузере работает только без звука, локальные файлы `file://` не поддерживаются. В companion CSP окна разрешает `media-src` и `frame-src` для `http(s)`, а `update()` не пересоздаёт плеер, пока ссылка/плейлист те же, — воспроизведение не сбрасывается при обновлении данных.
- **Агенту:** инструмент `widgets_guide` (`type` необязателен) возвращает справку и готовые примеры всех 19 типов; в описаниях `widgets_create` / `widgets_update` тоже сказано про ```widget. Примеры — единый источник `lib/widget-examples.js` (его же отдаёт меню «Виджет» и маршрут `/amadeus-notes/widget-examples`).

## Виджеты и задачи на рабочем столе

- Закреплённые окна хранятся в `~/.dsh/storages/amadeus-notes/desktop.json`: `{ version, hidden, widgets: [{ id, kind: "widget"|"task", refId, x, y, w, h, top, hidden, created }] }`.
- **Шторка «Рабочий стол»** — кнопка с монитором в шапке страницы (и в компактной вкладке Plugins) открывает выезжающую панель: общий переключатель «Показывать на рабочем столе» (`hidden` в `desktop.json`) и список закреплённых виджетов и задач с отдельной кнопкой-глазом (скрыть/показать окно) и «×» (убрать с рабочего стола). Esc или клик по затемнению закрывают шторку. Скрытые окна остаются закреплёнными: окна не пересоздаются, companion просто прячет и снова показывает их.
- Companion (`companion/main.js`) — по одному небольшому окну без рамки на каждый закреплённый элемент: перетаскивание за заголовок (позиция сохраняется), авто-высота по содержимому, кнопка «поверх окон» (слева) и «×» — убрать с рабочего стола.
- Окна читают те же `widgets.json` / `tasks.json` (опрос ~0,6 с), поэтому правки в DSH и агентом видны сразу. Удаление виджета/задачи убирает и его окно.
- Companion запускается хостом сам при добавлении окна и при старте DSH, если окна уже есть; выходит, когда закреплённых окон не осталось или DSH закрыт. При выключенной шторке companion остаётся запущенным и держит окна скрытыми, чтобы включение было мгновенным. Нужен общий Electron runtime — как у `amadeus-live2d`/`amadeus-live3d` (`C:\Users\mmilyaev\amadeus-runtime\electron\electron.exe` или `AMADEUS_RUNTIME`). Без runtime закрепление всё равно сохраняется, а страница сообщает об ошибке запуска.
- Свой `userData` (`%TEMP%\amadeus-notes-desktop`), чтобы не конфликтовать с окнами live2d/live3d. Отладка: `AMADEUS_NOTES_DEBUG=1` в окружении хоста.

## Инструменты агента

| Инструмент | Что делает |
| --- | --- |
| `widgets_list_tasks` | Список задач с фильтрами `status`, `type`, `priority`, `label`, `query` |
| `widgets_get_task` | Задача целиком по ключу (`NT-3`) или id |
| `widgets_create_task` | Создать задачу |
| `widgets_update_task` | Изменить поля задачи, добавить комментарий (`comment`) |
| `widgets_delete_task` | Удалить задачу |
| `widgets_list` | Список виджетов (превью, без текста) |
| `widgets_read` | Виджет целиком (Markdown + блоки ```widget) |
| `widgets_create` | Создать виджет (в `body` можно вставлять блоки ```` ```widget ````) |
| `widgets_update` | Изменить виджет (в т.ч. текст блоков-виджетов) |
| `widgets_delete` | Удалить виджет |
| `widgets_guide` | Справка и готовые примеры блоков-виджетов; `type` — показать один тип |

Старые имена `notes_list_tasks`, `notes_get_task`, …, `notes_list_notes`, `notes_read_note`, `notes_create_note`, `notes_update_note`, `notes_delete_note`, `notes_widget_guide` зарегистрированы алиасами и работают так же.

## Маршруты

- `GET /amadeus-notes/state` — всё состояние для страницы: `{ ok, tasks, widgets, desktop, desktopHidden, meta }`.
- `GET|POST /amadeus-notes/tasks` — `op`: `create`, `update`, `comment`, `delete`.
- `GET|POST /amadeus-notes/widgets` — `op`: `create`, `update`, `delete`; ответ — `{ ok, widget }`. Старый путь `/amadeus-notes/notes` оставлен алиасом.
- `GET|POST /amadeus-notes/desktop` — окна рабочего стола: `op`: `add` (`kind: "widget"|"task"`, `refId`), `remove` (`id`), `update` (`id`, `patch`, в т.ч. `hidden`), `visibility` (`hidden: true|false` — общий переключатель шторки); ответ содержит `widgets`, `desktopHidden` и `desktopError`, если окна не удалось запустить.
- `GET /amadeus-notes/assets/mermaid.min.js` — вендоренный Mermaid для страницы (отдаётся same-origin, с кэшем на сутки).
- `GET /amadeus-notes/assets/widgetbox.js` — общий рендерер блоков-виджетов (тот же файл, что и в `companion/renderer/widgetbox.js`; без кэша).
- `GET /amadeus-notes/widget-examples` — `{ ok, examples: [{ type, name, hint, snippet }] }` для меню «Виджет».

POST принимает только `application/json`, cross-site запросы (`sec-fetch-site: cross-site`) отклоняются.

## Хранилище

`~/.dsh/storages/amadeus-notes/tasks.json`, `widgets.json` и `desktop.json`, атомарная запись (tmp + rename). Каждое чтение идёт с диска, поэтому агент, страница и окна на рабочем столе всегда видят общие изменения.

**Миграция со старых версий:** при первом чтении `notes.json` (`{ notes: [...] }`) переписывается в `widgets.json` (`{ widgets: [...] }`), а сам `notes.json` сохраняется рядом как `notes.json.migrated`; в `desktop.json` `kind: "note"` заменяется на `"widget"`. Companion тоже читает оба варианта, если запущен раньше хоста.

## Установка в профиль

```powershell
# 1) скопировать плагин в профиль (или сделать junction)
Copy-Item -Recurse amadeus-notes "$env:USERPROFILE\.dsh\profiles\desktop\plugins\amadeus-notes"
# 2) junction в node_modules профиля
New-Item -ItemType Junction -Path "$env:USERPROFILE\.dsh\profiles\desktop\node_modules\amadeus-notes" -Target "$env:USERPROFILE\.dsh\profiles\desktop\plugins\amadeus-notes"
```

В `.dsh/profiles/desktop/package.json`: добавить `"amadeus-notes": "link:./plugins/amadeus-notes"` в `dependencies` и `"amadeus-notes"` в `dsh.profile.bundles`. После перезапуска DSH в сайдбаре (под **Plugins**) появится пункт «Задачи и виджеты», а в разделе **Plugins** — карточка плагина.

## Тесты

```powershell
node --test amadeus-notes/test/store.test.mjs amadeus-notes/test/widgets.test.mjs
```

`test/store.test.mjs` — хранилище, окна рабочего стола и миграция старых файлов; `test/widgets.test.mjs` — формат ```widget (разбор, клики, примеры, справка агента, рендер Markdown в companion).
