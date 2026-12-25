# amadeus-plugins — плагины для DeepSeek Harness

Плагины для [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH):

| Плагин | Что делает | Нужна папка runtime |
|---|---|---|
| [`amadeus-live3d`](amadeus-live3d/README.md) | 3D-персонаж VRM на рабочем столе: жесты, эмоции, голос и голосовое управление | runtime |
| `amadeus-live2d` | Live2D-персонаж на рабочем столе, пузырь с ответом агента, голос | runtime |
| `amadeus-orb` | анимированный индикатор состояния агента в шапке чата | нет |
| `amadeus-mascot` | настраиваемый SVG-маскот в шапке чата, выражения и анимационные эффекты | нет |
| [`amadeus-harness`](amadeus-harness/README.md) | Claude Code и Codex как исполнители чата | npm-runtime ставится плагином |
| `amadeus-desktop-use` | инструменты управления Windows и видимый указатель действий агента | нет |
| [`amadeus-notes`](amadeus-notes/README.md) | задачи «как в Jira» и виджеты — карточки с Markdown/Mermaid и интерактивными блоками-виджетами (19 типов, в том числе видео и аудио); виджеты и задачи можно вынести окнами на рабочий стол | runtime (для окон) |

В репозитории хранятся исходники плагинов. Для live2D и live3D отдельный скрипт устанавливает
Electron, окружения Python, модели синтеза и распознавания речи (около 5–6 ГБ) в общую папку
runtime, по умолчанию `W:\amadeus-runtime`. Runtime не входит в git. Из этого же Electron
`amadeus-notes` рисует окна виджетов и задач на рабочем столе — без runtime сам плагин работает,
просто окна не открываются. Остальные плагины используют средства DSH; `amadeus-harness`
устанавливает выбранный исполнитель отдельно из своей вкладки настроек.

---

## Установка

Для всех плагинов нужен установленный DeepSeek Harness и этот репозиторий. `amadeus-live2d`,
`amadeus-live3d` и `amadeus-desktop-use` рассчитаны на Windows 10/11. Для live2D/live3D нужны
[`uv`](https://docs.astral.sh/uv/), интернет на время установки и около 6 ГБ свободного места
для общего runtime. Для `amadeus-harness` нужны Node.js с npm и интернет для установки Claude Code
или Codex из интерфейса плагина. `amadeus-notes` для окон на рабочем столе берёт Electron из того же
runtime (достаточно шага 2); без него работает только страница в DSH. `amadeus-orb` и `amadeus-mascot`
не требуют отдельных сред.

Команды ниже — для PowerShell. В примерах репозиторий клонируется в `W:\plugins-dsh`, профиль
DSH называется `desktop`. Если у вас другой путь или профиль, поправьте `$repo` и `$profileDir`.

### 1. Клонировать

```powershell
git clone https://github.com/Sh1nttaro/amadeus-plugins.git W:\plugins-dsh
```

### 2. Установить общий runtime (для live2D, live3D и окон `amadeus-notes`)

```powershell
winget install astral-sh.uv
```

Откройте новое окно PowerShell (чтобы появился `uv`) и запустите (`-ExecutionPolicy Bypass` —
только для этого запуска: по умолчанию Windows не выполняет скрипты `.ps1`):

```powershell
powershell -ExecutionPolicy Bypass -File W:\plugins-dsh\amadeus-live3d\setup\install-runtime.ps1
```

Скрипт скачивает и ставит в `W:\amadeus-runtime` (Qwen weights занимают несколько ГБ):

| Папка | Что |
|---|---|
| `electron\` | отдельный Electron для окна персонажа (DSH сам не может его открыть) |
| `python\qwen` | Qwen3-TTS с CUDA для синтеза на видеокарте |
| `python\stt` | локальное распознавание речи (faster-whisper) |
| `models\qwen3-tts\cache` | локальная модель Qwen3-TTS 1.7B CustomVoice |
| `models\whisper` | Whisper small — скачается сам при первом локальном распознавании |

Уже установленное скрипт пропускает, так что его можно запускать повторно. Посмотреть, чего
не хватает, ничего не скачивая:

```powershell
powershell -ExecutionPolicy Bypass -File W:\plugins-dsh\amadeus-live3d\setup\install-runtime.ps1 -Check
```

**Нет диска W:?** Поставьте runtime в другую папку и сообщите её плагинам через переменную
окружения пользователя `AMADEUS_RUNTIME` (задать до запуска DSH):

```powershell
powershell -ExecutionPolicy Bypass -File W:\plugins-dsh\amadeus-live3d\setup\install-runtime.ps1 -Runtime D:\amadeus-runtime
```

```powershell
[Environment]::SetEnvironmentVariable('AMADEUS_RUNTIME', 'D:\amadeus-runtime', 'User')
```

### 3. Подключить выбранные плагины к DSH

Закройте DeepSeek Harness (и из трея). Плагин подключается в профиле DSH так: папка
`plugins\<имя>` — ссылка (junction) на папку из клона, `node_modules\<имя>` — ссылка на неё, а в
`package.json` профиля плагин записан в `dependencies` и в `dsh.profile.bundles`. Так `git pull`
сразу обновляет плагины, ничего копировать не нужно.

```powershell
$repo = 'W:\plugins-dsh'
$profileDir = "$env:USERPROFILE\.dsh\profiles\desktop"
# Оставьте здесь только плагины, которые хотите подключить.
$plugins = 'amadeus-live3d', 'amadeus-live2d', 'amadeus-orb', 'amadeus-mascot', 'amadeus-harness', 'amadeus-desktop-use', 'amadeus-notes'

New-Item -ItemType Directory -Force "$profileDir\plugins", "$profileDir\node_modules" | Out-Null
foreach ($p in $plugins) {
  if (Test-Path "$profileDir\plugins\$p") { Write-Warning "plugins\$p уже есть — сначала уберите его (см. ниже)"; continue }
  New-Item -ItemType Junction -Path "$profileDir\plugins\$p" -Target "$repo\$p" | Out-Null
  if (-not (Test-Path "$profileDir\node_modules\$p")) {
    New-Item -ItemType Junction -Path "$profileDir\node_modules\$p" -Target "$profileDir\plugins\$p" | Out-Null
  }
}
```

Затем в `%USERPROFILE%\.dsh\profiles\desktop\package.json` добавьте **те же имена**, что выбрали
в `$plugins`, в `dependencies` и `dsh.profile.bundles`. Пример для всех семи плагинов (при выборе
части удалите лишние строки; остальное содержимое файла сохраните):

```json
{
  "dependencies": {
    "amadeus-live3d": "link:./plugins/amadeus-live3d",
    "amadeus-live2d": "link:./plugins/amadeus-live2d",
    "amadeus-orb": "link:./plugins/amadeus-orb",
    "amadeus-mascot": "link:./plugins/amadeus-mascot",
    "amadeus-harness": "link:./plugins/amadeus-harness",
    "amadeus-desktop-use": "link:./plugins/amadeus-desktop-use",
    "amadeus-notes": "link:./plugins/amadeus-notes"
  },
  "dsh": {
    "profile": {
      "bundles": ["…то, что уже было…", "amadeus-live3d", "amadeus-live2d", "amadeus-orb", "amadeus-mascot", "amadeus-harness", "amadeus-desktop-use", "amadeus-notes"]
    }
  }
}
```

Нужны не все плагины — подключите только нужные (и в ссылках, и в `package.json`).

**Если плагины уже стояли копиями** в `plugins\<имя>`: переименуйте старую папку (например в
`plugins\<имя>.old`), создайте ссылку командами выше и перенесите из старой папки своё: модели
`companion\models\`, анимации `companion\animations\` (live3D), настройки `companion\settings.json`.

### 4. Запустить и проверить

Запустите DeepSeek Harness. Должно получиться:

- **live3D / live2D** — в настройках DSH появляются вкладки персонажей; после импорта модели
  персонаж появляется на рабочем столе. Модели в репозиторий не входят (у них свои лицензии):
  `.vrm` / `.glb` для 3D, архивы Cubism 3–5 для Live2D — через «Добавить модель».
- **Озвучка** (live3D: настройки → «Озвучка ответов») — «▶ Сказать фразу» звучит голосом
  локального Qwen3-TTS. При первой установке скачайте модель через `install-runtime.ps1`.
- **orb** — орб в шапке чата меняется: думает / вызывает инструмент / отвечает.
- **mascot** — настройки → «Облик»: переключение «Точки / Маскот», форма, цвета, выражения по
  состояниям, движения глаз и эффекты из ldrs / react-spinners / react-useanimations.
- **desktop-use** — отдельный прозрачный указатель агента и инструменты снимка экрана, перемещения, клика, прокрутки и ввода.
- **harness** — выбор DSH / Claude Code / Codex в композере чата. Для Claude Code или Codex
  дополнительно подключите провайдера с совместимым API и установите нужный runtime на вкладке «Харнесы».
- **notes** — пункт «Задачи и виджеты» в сайдбаре: канбан задач и виджеты (карточки, которые что-то
  отображают) в одном живом Markdown-поле (в том числе диаграммы Mermaid и блоки ```widget). Кнопка «На рабочий
  стол» открывает виджет или задачу отдельным окном поверх окон.

## Обновление

```powershell
git -C W:\plugins-dsh pull
```

Затем перезапустите DSH. Если в обновлении менялся состав runtime — ещё раз запустите
`install-runtime.ps1` (он доставит только недостающее).

---

## Голос и микрофон (live3D)

- **Озвучка ответов** — единственный движок Qwen3-TTS 1.7B CustomVoice, работает локально,
  выдаёт фразы по мере генерации ответа; новый вопрос прерывает старый. Можно выбрать один из
  встроенных тембров, включая женские Serena, Vivian, Ono Anna и Sohee. Голоса изначально обучены
  на других языках, поэтому русская речь может иметь акцент. Текст синтеза не отправляется в облако.
  Модель скачивается отдельно и требует несколько ГБ диска и видеопамяти; на NVIDIA используется CUDA.
  В настройках можно задать интонацию и манеру речи через текстовую инструкцию модели.
  Код, JSON и таблицы вслух не читаются.
- **«Алиса, …»** — фраза с именем персонажа уходит агенту (кнопка микрофона на круге в режиме
  пузыря или настройка «Слушать»). Имя меняется в настройках.
- **«Алиса, стоп»** — ровно эта фраза (имя и «стоп») заставляет её замолчать и прерывает работу
  агента, в том числе посреди её речи. Другие слова («хватит», «тихо», «стоп» без имени) ничего не
  останавливают. Отменяется чат, который она читает; если она молчит — её собственный чат или
  последний работающий.
- **Распознавание речи** — локально (Whisper small). Быстрее на своём OpenAI-совместимом сервере:
  настройки → «Слушать» → «Свой сервер распознавания»; туда уходят запись голоса и ключ
  `LITELLM_API_KEY` из DSH. Без адреса ничего никуда не отправляется.

**Выключить персонажа:** переключатель «Показывать персонажа» (live2D / live3D → «На экране») полностью
выгружает его: модель, видеопамять, микрофон и голосовые серверы; процесс завершается и сам не запускается,
пока его не включат. Настройки при этом открываются как обычно.

## Частые проблемы

| Что | Почему / что делать |
|---|---|
| Персонаж не появляется | нет Electron в runtime → `install-runtime.ps1 -Check` |
| Виджет не появляется на рабочем столе | нет Electron в runtime (шаг 2) → `install-runtime.ps1 -Check` или задайте `AMADEUS_RUNTIME` и перезапустите DSH |
| Нет голоса | установите runtime: `install-runtime.ps1`; для Qwen нужны CUDA PyTorch и модель |
| Runtime не на `W:` | задайте `AMADEUS_RUNTIME` (шаг 2) и перезапустите DSH |
| Плагин не появился в DSH | проверьте ссылки в `plugins\` и `node_modules\` и обе записи в `package.json`; перезапустите DSH полностью (из трея тоже) |

---

## Плагины подробнее

### `amadeus-live3d` — 3D-персонаж

Прозрачное окно поверх рабочего стола (отдельный Electron-процесс `companion/`), управляется
агентом через инструменты: `load_3d_model`, `list_bones_3d`, `set_pose_3d`, `reset_pose_3d`,
`gesture_3d`, `set_emotion_3d`, `set_expression_3d`, `list_expressions_3d`, `sleep_3d`, `talk_3d`.
Модели `.vrm / .glb / .gltf / .fbx / .obj`, анимации `.vrma / .vmd / .fbx`. Режим пузыря
(круглый портрет в углу), субтитры, реакции на касания. Подробнее —
[`amadeus-live3d/README.md`](amadeus-live3d/README.md).

### `amadeus-live2d` — Live2D-персонаж

Персонаж Live2D в прозрачном окне (`companion/`), пузырь с ответом агента (орб + точки + текст с
прокруткой, автоскрытие), голос, меню по правому клику. Инструменты агента:
`list_live2d_characters`, `load_live2d_model`, `live2d_act` (эмоция, движение, жест, взгляд или покой одним
вызовом), `list_live2d_actions`, `live2d_speak`, `list_live2d_props`, `live2d_wear`. Эмоции и движения
показываются только по вызову агента или из интерфейса — фоновых переключений нет. Взгляд живёт сам:
голова и зрачки идут за курсором, а когда он замирает на 3 секунды — на активное окно; её собственные
окна и окно DSH не считаются. Агент переводит взгляд через `look` в `live2d_act`: `window`, `cursor`
или `front`.
Если её закрывает чужая программа на весь экран (игра, видео, развёрнутое окно), она сама
становится пузырём в углу (`Вид` → «Сворачивать на полном экране»); полный экран кончился —
снова в полный рост и на прежнее место. Само окно DSH полным экраном не считается.

Импорт моделей: вкладка live2D → «Персонажи» → «Добавить модель» (архив, папка или файл из
«Загрузок»). Поддерживаются `.zip` (в том числе имена в Shift_JIS / GBK / Big5), `.rar` / `.7z`,
вложенные архивы и папки; все модели Cubism 3–5 в архиве; неподключённые движения и эмоции
подключаются сами; названия из VTube Studio и словаря переводятся на русский; превью рендерится с
модели; повторный импорт распознаётся как дубль. Cubism 2, проекты редактора, PSD и запароленные
архивы — с понятным объяснением.

**Аксессуары и жесты:** вкладка live2D → «Аксессуары». Картинки PNG / WebP / GIF / JPEG или архив с ними
(например, с BOOTH) надеваются на любую модель: лицо находится по движению стандартных параметров (веки,
зрачки), предмет следует за головой или телом, положение своё для каждой модели (ползунками или мышкой:
колесо — размер, Shift + колесо — поворот). Пары front / back и left / right собираются в один предмет.
Жесты появляются на пару секунд: по событию (принял задачу, думает, инструмент, ответ, ошибка, клик) или
по команде агента. Live2D-предметы (`.moc3` с `.model3.json`) поворачиваются вместе с головой
и показывают свои выражения; капюшон с вырезом сам садится вырезом на лицо; пронумерованные картинки
«щелчка» или «тсс» становятся кадрами одного жеста. Исходники (`.cmo3`, `.psd`) не поддерживаются. Картинки
лежат в `companion/props` и в репозиторий не попадают; их условия использования — у авторов.

### `amadeus-orb` — орб состояния агента

Анимированный орб в шапке чата, сам подписывается на состояние агента: `idle` / `thinking` /
`tool` / `speaking`. Для отладки: `window.amadeusOrb.set(state)`, `.setColors()`, `.setStyle()`.
Пересборка после правки `lib/agent-visuals.js`: `node amadeus-orb/build.cjs`.

### `amadeus-mascot` — SVG-маскот в шапке

Занимает ту же область, что и орб: персонаж (128 SVG-выражений, 8 форм) меняет выражение по
состоянию агента. Кольцо `ldrs`, бейдж `react-spinners` и Lottie-иконка `react-useanimations`
настраиваются отдельно для каждого состояния. Можно менять форму, цвета, взгляд и параметры
эффектов; режим «Точки» показывает орб. Библиотеки лежат в `assets/vendor` и отдаются по HTTP, в профиль не
ставятся. Подробнее — [`amadeus-mascot/README.md`](amadeus-mascot/README.md).

### `amadeus-notes` — задачи и виджеты

Задачи «как в Jira» (канбан и список, типы, приоритеты, метки, сроки, исполнители, комментарии,
история, чек-лист подзадач с прогрессом, связи «родитель / зависит от» с предупреждением при закрытии
заблокированной задачи, архив, дубликаты, массовые действия над выбранными, быстрые фильтры
«Просроченные / Сегодня/скоро / Без срока» и счётчики) и виджеты
в одном плагине: вкладка «Задачи» и вкладка «Виджеты» в сайдбаре и в разделе Plugins. Виджет — это
карточка, которая что-то отображает, с одним живым Markdown-полем: текст сразу отрисован со стилями
(заголовки, списки, чекбоксы, цитаты, код, таблицы, ссылки, картинки, диаграммы Mermaid), а клик по
блоку превращает только его в Markdown для правки. Блок ```widget рисует наглядную карточку — 19 типов:
прогресс, чек-лист, счётчик, countdown, столбцы, показатели, цитата, линейный график, круговая
диаграмма, шкала, календарь активности, часы, таблица, ссылки, картинка, видео (YouTube, Vimeo,
Rutube, VK Видео или файл), аудио (трек или плейлист), оценка звёздами, этапы;
с анимациями и кликами, которые переписывают JSON прямо в тексте (то же умеет и окно на рабочем
столе); агент получает справку инструментом `widgets_guide`, а нажимать пункты, счётчики и оценки умеет
инструментом `widgets_action`. Свои картинки, видео и музыку можно
прикрепить кнопкой 📎 или перетащить в поле: файл попадает в медиатеку
`~/.dsh/storages/amadeus-notes/media/`, а в блоке появляется `"url": "local:<имя>"` — играет и в DSH,
и в окне на рабочем столе (в окне можно указать и обычный путь `C:\…` или `file:///…`). Кнопка «На рабочий стол» выносит виджет
или задачу отдельным окном без рамки (поверх окон, перетаскивание за заголовок, авто-высота). Шторка
«Рабочий стол» в шапке страницы включает и выключает показ всех окон сразу, а также скрывает и убирает
их по одному, не снимая закрепление. Окна рисует отдельный Electron-процесс `companion/`, который
запускает хост и который читает те же JSON-файлы. Данные: `~/.dsh/storages/amadeus-notes/{tasks,widgets,desktop}.json`
(старый `notes.json` мигрирует сам). Агенту доступны 25 инструментов `widgets_*` (старые `notes_*` — алиасы);
для задач есть `widgets_create_task` / `widgets_update_task` (чек-лист, `parent`, `dependsOn`, `archived`),
`widgets_checklist_action` (отметить/добавить/удалить пункт чек-листа) и `widgets_duplicate_task`.
Подробнее — [`amadeus-notes/README.md`](amadeus-notes/README.md).

### `amadeus-harness`

См. [`amadeus-harness/README.md`](amadeus-harness/README.md).

## Источники моделей и анимаций

Сами модели и анимации в репозиторий **не входят** (они защищены авторским правом; папки `models/` и
`animations/` в `.gitignore`). Ниже: что использовалось при разработке и откуда оно взято. Где источник
в файлах не записан, так и сказано. Условия использования смотрите на странице источника.

**Live2D-модели** (импортированы из архивов через «Добавить модель»)

| Модель | Автор / источник |
|---|---|
| Komi | <https://shiranui-bzw-live2d.carrd.co/> (страница из READ_ME модели; модель для VTube Studio) |
| Фрирен | архив `Frieren.zip`; скорее всего оттуда же, откуда остальные (см. ниже) |
| March 7th, Kamiya Hakuko, TUBASA 014, 白发天使, 11月椿, 八千代辉夜姬, 长离, 云汐 | бесплатные модели с BOOTH, ссылки в архивах нет |

Основной источник бесплатных Live2D-моделей (а также 3D-моделей и анимаций): BOOTH, поиск <https://booth.pm/en/search/free%20live2d>.

Среда отрисовки Live2D — **Live2D Cubism Core** (`live2dcubismcore.min.js`, проприетарная, по лицензии
Live2D Inc.) и открытые обёртки вокруг неё.

**3D-модели**

| Модель | Автор / источник |
|---|---|
| Captain (`.vrm`, VRM 1.0) | VRoid Hub: <https://hub.vroid.com/en/characters/5372173277651989086/models/6729427563433839515>; лицензия из метаданных: только автор, личное некоммерческое использование, без перераспространения |

**3D-анимации** (лежат в `amadeus-live3d/companion/animations/`)

| Файлы | Откуда |
|---|---|
| `VRMA_01` … `VRMA_06` (`.vrma`) | «VRMアニメーション7種セット» (VRoid Project), бесплатно: <https://vroid.booth.pm/items/5512385>; описание формата: <https://vrm.dev/en/vrma/> |
| `Idle_*_MIXAMO_*.fbx` (разговор, оглядывание, музыка и т.п.) | Mixamo (Adobe): <https://www.mixamo.com> (нужен бесплатный аккаунт Adobe; скачивать как FBX); `Jump`, `Walking`, `Falling_*`, `Idle_Bored` лежат рядом, источник у них не записан |
| `UAL1_Standard.glb` | Universal Animation Library (Standard, CC0): <https://quaternius.itch.io/universal-animation-library>, страница пака: <https://quaternius.com/packs/universalanimationlibrary.html> |
| `Rig_Medium_General / MovementBasic / Simulation.glb` | KayKit Character Animations (CC0): <https://kaylousberg.itch.io/kaykit-character-animations> (набор Rig_Medium; точные имена файлов в пакете не проверены) |
| `foxsay`, `jikan`, `neko`, `shakeit`, `tokino`, `test_motion` (`.vmd`) | танцы в формате MMD, ссылка не записана |
| `Mew_Pose_Ver.0 - St*.uanim.json` | позы из Unity (`.anim`), конвертированные в json; ссылка не записана |

Ссылки на Quaternius, KayKit и VRoid Project подобраны по именам файлов и проверены поиском; лицензию
смотрите в самом скачанном пакете. Где ссылки нет, источник в файлах не записан.

**Где искать дальше (каталоги, откуда можно пополнять свои папки):**

- Live2D: <https://booth.pm> (поиск «Live2D モデル»), <https://nizima.com>; модели для VTube Studio — на страницах, откуда их скачивают.
- VRM-модели: <https://hub.vroid.com> (VRoid Hub, условия у каждой модели свои), <https://booth.pm> (поиск «VRM»).
- Анимации: <https://www.mixamo.com>, <https://quaternius.com/packs.html>, <https://kaylousberg.itch.io>, образцы `.vrma` на BOOTH выше.

**Библиотеки внутри плагинов:** three.js (MIT), @pixiv/three-vrm и three-vrm-animation (MIT, pixiv Inc.,
текст лицензии в `amadeus-live3d/companion/renderer/vendor/three-vrm.LICENSE`), ldrs,
react-spinners и react-useanimations (MIT, тексты в `amadeus-mascot/assets/vendor/NOTICE.md`),
Mermaid (MIT, `amadeus-notes/companion/vendor/mermaid.min.js`).

## Для разработчиков

- Тесты live3D: `node --test amadeus-live3d/test/voice.test.mjs` и
  `python -m unittest discover amadeus-live3d/test`.
- `build-clients.cjs` пересобирает `lib/client.js` live2D / live3D из исходников amadeus-v2 —
  нужен только тому, у кого есть его исходники; плагинам для работы не нужен.
- Тесты live2D: `node --test amadeus-live2d/test/live2d.test.mjs amadeus-live2d/test/props.test.mjs`.
- Тесты маскота: `node amadeus-mascot/test/smoke.cjs` (и `rings.cjs`, `spinners.cjs`, `route.mjs`,
  `assets.cjs`, `player.cjs`).
- live2D рисует на видеокарте; если она дважды подвела (зависла при загрузке модели, теряет картинку),
  сам переходит на программный рендер (до двух ядер процессора). `AMADEUS_LIVE2D_SWIFTSHADER=1` —
  всегда программный, `=0` — всегда видеокарта; `companion/gpu.json` можно удалить, чтобы попробовать снова.
- Плагины используют скоуп `@deepseek-ai/*` ванильного DSH (`cordis`, `dsh-tools` — peer-зависимости,
  их даёт сам DSH); своих npm-зависимостей у плагинов нет.
