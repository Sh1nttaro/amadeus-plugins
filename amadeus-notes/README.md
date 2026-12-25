# amadeus-notes

Task manager «как в Jira» и заметки с Markdown-разметкой — одним плагином для DeepSeek Harness. Заметки и задачи можно вынести на рабочий стол Windows отдельными окнами.

## Что это

Один плагин из трёх частей:

- **Host (`lib/index.js`)** — same-origin HTTP-маршруты для страницы и 10 инструментов агенту; данные лежат в `~/.dsh/storages/amadeus-notes/{tasks,notes,desktop}.json`.
- **Client (`lib/client.js`)** — интерфейс на UI-ките приложения (`@deepseek-ai/dsh-client-ui-primitives` + токены `--dsw-alias-*`):
  - **пункт «Задачи и заметки»** в сайдбаре сразу под **Plugins** (`sidebar.panellist` → панель `main` с ключом `amadeus-notes`);
  - та же страница доступна карточкой **«Задачи и заметки»** в разделе **Plugins** (группа Official);
  - внутри две вкладки — **Задачи** и **Заметки**.
- **Companion (`companion/`)** — отдельное Electron-приложение, которое рисует закреплённые элементы как маленькие окна без рамки на рабочем столе (запускается хостом из того же runtime, что и live2d/live3d).

## Вкладка «Задачи»

- Канбан-доска: **К выполнению → В работе → На проверке → Готово**, карточки перетаскиваются мышью.
- Типы: Задача / История / Баг. Приоритеты: Самый низкий … Критический.
- Поля: название, описание (Markdown, в том числе диаграммы Mermaid), тип, статус, приоритет, метки, срок, исполнитель.
- Панель задачи: редактирование, комментарии, история изменений, удаление с подтверждением.
- Быстрое добавление в колонку (Enter), поиск, фильтры по типу / приоритету / метке, вид «Доска» и «Список».
- Кнопка **«На рабочий стол»** в окне задачи; значок монитора на карточке показывает, что задача уже на столе.

## Вкладка «Заметки»

- Список заметок (поиск, закреплённые сверху, цветная полоса, дата, теги) и редактор.
- **Одно живое поле** вместо «текст + предпросмотр»: заметка сразу отрисована со стилями (заголовки, списки, чекбоксы, цитаты, блоки кода, таблицы, ссылки, картинки и **диаграммы Mermaid**). Клик по блоку превращает только его в Markdown для правки; Enter / Esc / уход фокуса возвращают рендер. Клик по чекбоксу переключает `[ ]` ↔ `[x]`.
- Панель форматирования работает по активному блоку: жирный, курсив, зачёркнутый, H2, списки, чек-лист, цитата, код, блок кода, **Mermaid**, ссылка, таблица, разделитель.
- Mermaid (`companion/vendor/mermaid.min.js`, MIT) подгружается лениво — только если в тексте есть блок ```mermaid.
- Закрепление, цвета, теги, автосохранение (≈0,65 с после последнего ввода).
- Кнопка **«На рабочий стол»** в редакторе заметки.

## Заметки и задачи на рабочем столе

- Закреплённые элементы хранятся в `~/.dsh/storages/amadeus-notes/desktop.json`: `{ version, hidden, widgets: [{ id, kind: "note"|"task", refId, x, y, w, h, top, hidden, created }] }`.
- **Шторка «Рабочий стол»** — кнопка с монитором в шапке страницы (и в компактной вкладке Plugins) открывает выезжающую панель: общий переключатель «Показывать на рабочем столе» (`hidden` в `desktop.json`) и список закреплённых заметок и задач с отдельной кнопкой-глазом (скрыть/показать виджет) и «×» (убрать с рабочего стола). Esc или клик по затемнению закрывают шторку. Скрытые виджеты остаются закреплёнными: окна не пересоздаются, companion просто прячет и снова показывает их.
- Companion (`companion/main.js`) — по одному небольшому окну без рамки на каждый виджет: перетаскивание за заголовок (позиция сохраняется), авто-высота по содержимому, кнопка «поверх окон» (слева) и «×» — убрать с рабочего стола.
- Окна читают те же `notes.json` / `tasks.json` (опрос ~0,6 с), поэтому правки в DSH и агентом видны сразу. Удаление заметки/задачи убирает и её окно.
- Companion запускается хостом сам при добавлении виджета и при старте DSH, если виджеты уже есть; выходит, когда виджетов не осталось или DSH закрыт. При выключенной шторке companion остаётся запущенным и держит окна скрытыми, чтобы включение было мгновенным. Нужен общий Electron runtime — как у `amadeus-live2d`/`amadeus-live3d` (`C:\Users\mmilyaev\amadeus-runtime\electron\electron.exe` или `AMADEUS_RUNTIME`). Без runtime виджет всё равно сохраняется, а страница сообщает об ошибке запуска.
- Свой `userData` (`%TEMP%\amadeus-notes-desktop`), чтобы не конфликтовать с окнами live2d/live3d. Отладка: `AMADEUS_NOTES_DEBUG=1` в окружении хоста.

## Инструменты агента

| Инструмент | Что делает |
| --- | --- |
| `notes_list_tasks` | Список задач с фильтрами `status`, `type`, `priority`, `label`, `query` |
| `notes_get_task` | Задача целиком по ключу (`NT-3`) или id |
| `notes_create_task` | Создать задачу |
| `notes_update_task` | Изменить поля задачи, добавить комментарий (`comment`) |
| `notes_delete_task` | Удалить задачу |
| `notes_list_notes` | Список заметок (превью, без текста) |
| `notes_read_note` | Заметка целиком (Markdown) |
| `notes_create_note` | Создать заметку |
| `notes_update_note` | Изменить заметку |
| `notes_delete_note` | Удалить заметку |

## Маршруты

- `GET /amadeus-notes/state` — всё состояние для страницы: `{ ok, tasks, notes, desktop, desktopHidden, meta }`.
- `GET|POST /amadeus-notes/tasks` — `op`: `create`, `update`, `comment`, `delete`.
- `GET|POST /amadeus-notes/notes` — `op`: `create`, `update`, `delete`.
- `GET|POST /amadeus-notes/desktop` — виджеты рабочего стола: `op`: `add` (`kind`, `refId`), `remove` (`id`), `update` (`id`, `patch`, в т.ч. `hidden`), `visibility` (`hidden: true|false` — общий переключатель шторки); ответ содержит `widgets`, `desktopHidden` и `desktopError`, если окна не удалось запустить.
- `GET /amadeus-notes/assets/mermaid.min.js` — вендоренный Mermaid для страницы (отдаётся same-origin, с кэшем на сутки).

POST принимает только `application/json`, cross-site запросы (`sec-fetch-site: cross-site`) отклоняются.

## Хранилище

`~/.dsh/storages/amadeus-notes/tasks.json`, `notes.json` и `desktop.json`, атомарная запись (tmp + rename). Каждое чтение идёт с диска, поэтому агент, страница и окна на рабочем столе всегда видят общие изменения.

## Установка в профиль

```powershell
# 1) скопировать плагин в профиль (или сделать junction)
Copy-Item -Recurse amadeus-notes "$env:USERPROFILE\.dsh\profiles\desktop\plugins\amadeus-notes"
# 2) junction в node_modules профиля
New-Item -ItemType Junction -Path "$env:USERPROFILE\.dsh\profiles\desktop\node_modules\amadeus-notes" -Target "$env:USERPROFILE\.dsh\profiles\desktop\plugins\amadeus-notes"
```

В `.dsh/profiles/desktop/package.json`: добавить `"amadeus-notes": "link:./plugins/amadeus-notes"` в `dependencies` и `"amadeus-notes"` в `dsh.profile.bundles`. После перезапуска DSH в сайдбаре (под **Plugins**) появится пункт «Задачи и заметки», а в разделе **Plugins** — карточка плагина.

## Тесты

```powershell
node --test amadeus-notes/test/
```
