# amadeus-notes

Task manager «как в Jira» и заметки с Markdown-разметкой — одним плагином для DeepSeek Harness.

## Что это

Один плагин с двумя половинами:

- **Host (`lib/index.js`)** — same-origin HTTP-маршруты для страницы и 10 инструментов агенту; данные лежат в `~/.dsh/storages/amadeus-notes/{tasks,notes}.json`.
- **Client (`lib/client.js`)** — интерфейс на UI-ките приложения (`@deepseek-ai/dsh-client-ui-primitives` + токены `--dsw-alias-*`):
  - **пункт «Задачи и заметки»** в сайдбаре сразу под **Plugins** (`sidebar.panellist` → панель `main` с ключом `amadeus-notes`);
  - та же страница доступна карточкой **«Задачи и заметки»** в разделе **Plugins** (группа Official);
  - внутри две вкладки — **Задачи** и **Заметки**.

## Вкладка «Задачи»

- Канбан-доска: **К выполнению → В работе → На проверке → Готово**, карточки перетаскиваются мышью.
- Типы: Задача / История / Баг. Приоритеты: Самый низкий … Критический.
- Поля: название, описание (Markdown с предпросмотром), тип, статус, приоритет, метки, срок, исполнитель.
- Панель задачи: редактирование, комментарии, история изменений, удаление с подтверждением.
- Быстрое добавление в колонку (Enter), поиск, фильтры по типу / приоритету / метке, вид «Доска» и «Список».

## Вкладка «Заметки»

- Список заметок (поиск, закреплённые сверху, цветная полоса, дата, теги) и редактор.
- Markdown с панелью форматирования: жирный, курсив, зачёркнутый, H2, списки, чек-лист, цитата, код, блок кода, ссылка, таблица, разделитель.
- Живой предпросмотр со стилями (заголовки, списки, чекбоксы, цитаты, код, таблицы, ссылки).
- Закрепление, цвета, теги, автосохранение (≈0,65 с после последнего ввода).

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

- `GET /amadeus-notes/state` — всё состояние для страницы: `{ ok, tasks, notes, meta }`.
- `GET|POST /amadeus-notes/tasks` — `op`: `create`, `update`, `comment`, `delete`.
- `GET|POST /amadeus-notes/notes` — `op`: `create`, `update`, `delete`.

POST принимает только `application/json`, cross-site запросы (`sec-fetch-site: cross-site`) отклоняются.

## Хранилище

`~/.dsh/storages/amadeus-notes/tasks.json` и `notes.json`, атомарная запись (tmp + rename). Каждое чтение идёт с диска, поэтому агент и страница всегда видят общие изменения.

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
