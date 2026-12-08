window.__ModuleLoader__.load({
	id: "amadeus-mascot",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		var react = require("react");
		var jsx = react.createElement;
		// Badges are real react-spinners components, so the header layer needs its
		// own React root. The host may not expose react-dom (older builds): the
		// legacy CSS dots then stay as a fallback.
		var reactDom = null;
		try { reactDom = require("react-dom"); } catch (error) { reactDom = null; }

		// ---------------------------------------------------------------------
		// Constants
		// ---------------------------------------------------------------------

		var HOST_ID = "amadeus-mascot-host";
		var CSS_ID = "amadeus-mascot-css";
		var STORE_KEY = "amadeus-mascot.v1";
		var ROUTE_BASE = "/amadeus-mascot/expression/";
		var VENDOR_BASE = "/amadeus-mascot/vendor/";

		// The expression SVGs are drawn with this ink colour; swapping it at the
		// string level is how one asset covers every theme and palette.
		var SOURCE_BODY = "#0a0a0c";

		var SHAPES = [
			["cercle", "Круг"], ["galet", "Камень"], ["squircle", "Скруглённый квадрат"],
			["capsule", "Капсула"], ["triangle", "Треугольник"], ["hexagone", "Шестиугольник"],
			["nuage", "Облако"], ["goutte", "Капля"],
		];

		var EXPRESSIONS = [
			["neutre", "Спокойный"], ["attentif", "Внимательный"], ["surpris", "Удивлённый"],
			["excite", "Возбуждённый"], ["heureux", "Радостный"], ["hilare", "Хохочущий"],
			["colere", "Сердитый"], ["triste", "Грустный"], ["effraye", "Испуганный"],
			["mefiant", "Настороженный"], ["confus", "Смущённый"], ["curieux", "Любопытный"],
			["fier", "Гордый"], ["timide", "Застенчивый"], ["blase", "Равнодушный"],
			["somnolent", "Сонный"],
		];

		var MOODS = [
			["idle", "Простой"], ["thinking", "Думает"], ["tool", "Инструмент"],
			["speaking", "Говорит"], ["wait", "Ждёт ответа"], ["done", "Готово"],
			["error", "Ошибка"], ["sleepy", "Давно без дела"],
		];

		// Different from bloub on purpose: bloub has no error state and its map is
		// hard-coded. Here every mood is assigned in the settings section.
		var DEFAULT_MAP = {
			idle: "neutre", thinking: "attentif", tool: "excite", speaking: "heureux",
			wait: "curieux", done: "fier", error: "effraye", sleepy: "somnolent",
		};

		var DEFAULTS = { mode: "dots", shape: "cercle", color: "", eyeColor: "#f9f9f9", size: 112, motion: true, trackCursor: false };
		// Where each decorative layer sits relative to its CSS anchor, measured in
		// fractions of the mascot size so the position survives the size slider.
		var OFFSET_SLOTS = ["ring", "badge", "icon"];
		var OFFSET_LIMIT = 2;
		var DEFAULT_OFFSETS = { ring: { x: 0, y: 0 }, badge: { x: 0, y: 0 }, icon: { x: 0, y: 0 } };
		// Per-project layer style. Empty colour means "inherit the mascot ink",
		// opacity multiplies the whole layer (ring/badge/icon) in header and preview.
		var FX_SLOTS = [
			{ id: "ring", name: "Кольцо", note: "ldrs" },
			{ id: "badge", name: "Бейдж", note: "react-spinners" },
			{ id: "icon", name: "Иконка", note: "react-useanimations" },
		];
		var DEFAULT_FX = {
			ring: { color: "", opacity: 1, size: 1 },
			badge: { color: "", opacity: 1, size: 1 },
			icon: { color: "", opacity: 1, size: 1 },
		};
		var SLEEPY_AFTER_MS = 3 * 60 * 1000;

		// Decorative overlays on top of the expression, three independent slots per
		// mood: a ring around the mascot (ldrs custom elements), a corner badge
		// (react-spinners) and a Lottie icon (react-useanimations).
		//
		// >>> generated: catalogs
		var RINGS = [
			["none", "Нет"],
			["bouncy", "Bouncy"],
			["bouncy-arc", "Bouncy Arc"],
			["cardio", "Cardio"],
			["chaotic-orbit", "Chaotic Orbit"],
			["dot-pulse", "Пульс"],
			["dot-spinner", "Dot Spinner"],
			["dot-stream", "Поток"],
			["dot-wave", "Волна"],
			["grid", "Сетка"],
			["hatch", "Hatch"],
			["helix", "Helix"],
			["hourglass", "Hourglass"],
			["infinity", "Infinity"],
			["jelly", "Jelly"],
			["jelly-triangle", "Jelly Triangle"],
			["leapfrog", "Leapfrog"],
			["line-spinner", "Линия"],
			["line-wobble", "Line Wobble"],
			["metronome", "Metronome"],
			["mirage", "Mirage"],
			["miyagi", "Miyagi"],
			["momentum", "Momentum"],
			["newtons-cradle", "Newtons Cradle"],
			["orbit", "Orbit"],
			["ping", "Ping"],
			["pinwheel", "Pinwheel"],
			["pulsar", "Пульсар"],
			["quantum", "Quantum"],
			["reuleaux", "Reuleaux"],
			["ring", "Кольцо"],
			["ring-2", "Ring 2"],
			["ripples", "Ripples"],
			["spiral", "Spiral"],
			["square", "Square"],
			["squircle", "Squircle"],
			["superballs", "Superballs"],
			["tail-chase", "Tail Chase"],
			["tailspin", "Tailspin"],
			["treadmill", "Treadmill"],
			["trefoil", "Trefoil"],
			["trio", "Трио"],
			["waveform", "Waveform"],
			["wobble", "Wobble"],
			["zoomies", "Zoomies"],
		];
		var BADGES = [
			["none", "Нет"],
			["bar", "Bar"],
			["beat", "Beat"],
			["bounce", "Bounce"],
			["circle", "Circle"],
			["climbing-box", "Climbing Box"],
			["clip", "Клип"],
			["clock", "Clock"],
			["dot", "Точки"],
			["fade", "Fade"],
			["grid", "Grid"],
			["hash", "Hash"],
			["moon", "Moon"],
			["pacman", "Pacman"],
			["propagate", "Propagate"],
			["puff", "Puff"],
			["pulse", "Пульс"],
			["ring", "Ring"],
			["rise", "Rise"],
			["rotate", "Rotate"],
			["scale", "Scale"],
			["skew", "Skew"],
			["square", "Square"],
			["sync", "Sync"],
		];
		var BADGE_COMPONENTS = {
			"bar": "BarLoader",
			"beat": "BeatLoader",
			"bounce": "BounceLoader",
			"circle": "CircleLoader",
			"climbing-box": "ClimbingBoxLoader",
			"clip": "ClipLoader",
			"clock": "ClockLoader",
			"dot": "DotLoader",
			"fade": "FadeLoader",
			"grid": "GridLoader",
			"hash": "HashLoader",
			"moon": "MoonLoader",
			"pacman": "PacmanLoader",
			"propagate": "PropagateLoader",
			"puff": "PuffLoader",
			"pulse": "PulseLoader",
			"ring": "RingLoader",
			"rise": "RiseLoader",
			"rotate": "RotateLoader",
			"scale": "ScaleLoader",
			"skew": "SkewLoader",
			"square": "SquareLoader",
			"sync": "SyncLoader",
		};
		var ICONS = [
			["none", "Нет"],
			["activity", "Активность"],
			["airplay", "AirPlay"],
			["alertCircle", "Внимание"],
			["alertOctagon", "Стоп"],
			["alertTriangle", "Внимание"],
			["alignCenter", "По центру"],
			["alignJustify", "alignJustify"],
			["alignLeft", "По левому краю"],
			["alignRight", "По правому краю"],
			["anchor", "Якорь"],
			["aperture", "Диафрагма"],
			["archive", "Архив"],
			["arrowDown", "Вниз"],
			["arrowDownCircle", "arrowDownCircle"],
			["arrowDownLeft", "arrowDownLeft"],
			["arrowDownRight", "arrowDownRight"],
			["arrowLeft", "Влево"],
			["arrowLeftCircle", "arrowLeftCircle"],
			["arrowRight", "Вправо"],
			["arrowRightCircle", "arrowRightCircle"],
			["arrowUp", "Вверх"],
			["arrowUpCircle", "arrowUpCircle"],
			["arrowUpLeft", "arrowUpLeft"],
			["arrowUpRight", "arrowUpRight"],
			["atSign", "Собака"],
			["award", "Награда"],
			["barChart", "График"],
			["barChart2", "barChart2"],
			["battery", "Батарея"],
			["batteryCharging", "Зарядка"],
			["behance", "Behance"],
			["bluetooth", "Bluetooth"],
			["bold", "Жирный"],
			["book", "Книга"],
			["bookmark", "Закладка"],
			["bookOpen", "Книга открыта"],
			["box", "Коробка"],
			["briefcase", "Портфель"],
			["calendar", "Календарь"],
			["camera", "Камера"],
			["cameraOff", "Камера выкл"],
			["cast", "Трансляция"],
			["check", "Галочка"],
			["checkBox", "Чекбокс"],
			["checkCircle", "Готово"],
			["checkmark", "Галочка"],
			["chevronDown", "Шеврон вниз"],
			["chevronLeft", "Шеврон влево"],
			["chevronRight", "Шеврон вправо"],
			["chevronsDown", "chevronsDown"],
			["chevronsLeft", "chevronsLeft"],
			["chevronsRight", "chevronsRight"],
			["chevronsUp", "chevronsUp"],
			["chevronUp", "Шеврон вверх"],
			["chrome", "Chrome"],
			["circle", "Круг"],
			["clipboard", "Буфер"],
			["clock", "Часы"],
			["cloud", "Облако"],
			["cloudDrizzle", "Морось"],
			["cloudLightning", "Гроза"],
			["cloudOff", "Облако выкл"],
			["cloudRain", "Дождь"],
			["cloudSnow", "Снег"],
			["code", "Код"],
			["codepen", "CodePen"],
			["codesandbox", "CodeSandbox"],
			["coffee", "Кофе"],
			["columns", "Колонки"],
			["command", "Команда"],
			["copy", "Копировать"],
			["cornerDownLeft", "cornerDownLeft"],
			["cornerDownRight", "cornerDownRight"],
			["cornerLeftDown", "cornerLeftDown"],
			["cornerLeftUp", "cornerLeftUp"],
			["cornerRightDown", "cornerRightDown"],
			["cornerRightUp", "cornerRightUp"],
			["cornerUpLeft", "cornerUpLeft"],
			["cornerUpRight", "cornerUpRight"],
			["cpu", "Процессор"],
			["creditCard", "Карта"],
			["crop", "Обрезка"],
			["crosshair", "Прицел"],
			["database", "База"],
			["delete", "Удалить"],
			["disc", "Диск"],
			["discord", "Discord"],
			["divide", "Деление"],
			["divideCircle", "divideCircle"],
			["divideSquare", "divideSquare"],
			["dollarSign", "Доллар"],
			["download", "Скачать"],
			["download2", "Скачать 2"],
			["downloadCloud", "Скачать из облака"],
			["dribbble", "Dribbble"],
			["droplet", "Капля"],
			["edit", "Редактировать"],
			["edit2", "Редактировать 2"],
			["edit3", "Редактировать 3"],
			["error", "Ошибка"],
			["explore", "Компас"],
			["externalLink", "Внешняя ссылка"],
			["facebook", "Facebook"],
			["fastForward", "Вперёд"],
			["figma", "Figma"],
			["file", "Файл"],
			["fileMinus", "Файл −"],
			["filePlus", "Файл +"],
			["fileText", "Текст"],
			["film", "Фильм"],
			["filter", "Фильтр"],
			["flag", "Флаг"],
			["folder", "Папка"],
			["folderMinus", "folderMinus"],
			["folderPlus", "Папка +"],
			["framer", "Framer"],
			["frown", "Грусть"],
			["gift", "Подарок"],
			["gitBranch", "Ветка"],
			["gitCommit", "Коммит"],
			["github", "GitHub"],
			["gitlab", "GitLab"],
			["gitMerge", "Слияние"],
			["gitPullRequest", "PR"],
			["globe", "Глобус"],
			["grid", "Сетка"],
			["hardDrive", "Диск"],
			["hash", "Решётка"],
			["headphones", "Наушники"],
			["heart", "Сердце"],
			["heart2", "heart2"],
			["help", "Помощь"],
			["hexagon", "Шестиугольник"],
			["home", "Дом"],
			["image", "Картинка"],
			["inbox", "Входящие"],
			["infinity", "Бесконечность"],
			["info", "Инфо"],
			["instagram", "Instagram"],
			["italic", "Курсив"],
			["key", "Ключ"],
			["layers", "Слои"],
			["layout", "Макет"],
			["lifeBuoy", "Спасение"],
			["link", "Ссылка"],
			["link2", "Ссылка 2"],
			["linkedin", "LinkedIn"],
			["list", "Список"],
			["loading", "Загрузка"],
			["loading2", "Загрузка 2"],
			["loading3", "Загрузка 3"],
			["loading4", "Загрузка 4"],
			["lock", "Замок"],
			["logIn", "Вход"],
			["logOut", "Выход"],
			["mail", "Почта"],
			["map", "Карта"],
			["mapPin", "Метка"],
			["maximize2", "Развернуть"],
			["maximizeMinimize", "maximizeMinimize"],
			["maximizeMinimize2", "Размер"],
			["meh", "Нейтрально"],
			["menu", "Меню"],
			["menu2", "menu2"],
			["menu3", "menu3"],
			["menu4", "menu4"],
			["messageCircle", "Сообщение"],
			["messageSquare", "Сообщение"],
			["micOff", "Микрофон выкл"],
			["microphone", "Микрофон"],
			["microphone2", "Микрофон 2"],
			["minimize2", "Свернуть"],
			["minus", "Минус"],
			["minusCircle", "Минус"],
			["minusSquare", "minusSquare"],
			["monitor", "Монитор"],
			["moon", "Луна"],
			["moreHorizontal", "Ещё"],
			["moreVertical", "Ещё"],
			["mousePointer", "Курсор"],
			["move", "Переместить"],
			["music", "Музыка"],
			["navigation", "Навигация"],
			["navigation2", "Навигация 2"],
			["notification", "Уведомление"],
			["notification2", "notification2"],
			["notification3", "notification3"],
			["notification4", "notification4"],
			["octagon", "octagon"],
			["package", "Пакет"],
			["paperclip", "Скрепка"],
			["penTool", "Перо"],
			["percent", "Процент"],
			["phone", "Телефон"],
			["phoneCall", "Звонок"],
			["phoneForwarded", "phoneForwarded"],
			["phoneIncoming", "phoneIncoming"],
			["phoneMissed", "phoneMissed"],
			["phoneOff", "Телефон выкл"],
			["phoneOutgoing", "phoneOutgoing"],
			["pieChart", "Диаграмма"],
			["playPause", "Пауза"],
			["playPauseCircle", "Пауза"],
			["plusCircle", "Плюс"],
			["plusSquare", "plusSquare"],
			["plusToX", "plusToX"],
			["pocket", "pocket"],
			["power", "Питание"],
			["printer", "Принтер"],
			["radio", "Радио"],
			["radioButton", "radioButton"],
			["refresh", "Обновление"],
			["refresh2", "Обновление 2"],
			["refreshCcw", "Обновление 3"],
			["repeat", "Повтор"],
			["rewind", "Назад"],
			["rotateCcw", "rotateCcw"],
			["rotateCw", "rotateCw"],
			["rss", "RSS"],
			["save", "Сохранить"],
			["scissors", "Ножницы"],
			["scrollDown", "scrollDown"],
			["searchToX", "Поиск"],
			["send", "Отправить"],
			["server", "Сервер"],
			["settings", "Настройки"],
			["settings2", "Настройки 2"],
			["share", "Поделиться"],
			["shield", "Щит"],
			["shieldOff", "Щит выкл"],
			["shoppingBag", "Сумка"],
			["shoppingCart", "Корзина"],
			["shuffle", "Перемешать"],
			["sidebar", "Панель"],
			["skipBack", "Предыдущий"],
			["skipForward", "Следующий"],
			["slack", "Slack"],
			["slash", "slash"],
			["smartphone", "Смартфон"],
			["smile", "Улыбка"],
			["speaker", "Динамик"],
			["square", "Квадрат"],
			["star", "Звезда"],
			["stopCircle", "Стоп"],
			["sun", "Солнце"],
			["sunrise", "Рассвет"],
			["sunset", "Закат"],
			["table", "Таблица"],
			["tablet", "Планшет"],
			["tag", "Метка"],
			["target", "Цель"],
			["telegram", "Telegram"],
			["terminal", "Терминал"],
			["thermometer", "Термометр"],
			["thumbsDown", "Дизлайк"],
			["thumbUp", "Лайк"],
			["toggle", "Переключатель"],
			["tool", "Инструмент"],
			["trash", "Корзина"],
			["trash2", "Корзина 2"],
			["trello", "Trello"],
			["trendingDown", "Падение"],
			["trendingUp", "Рост"],
			["triangle", "Треугольник"],
			["truck", "truck"],
			["tv", "ТВ"],
			["twitch", "Twitch"],
			["twitter", "Twitter"],
			["twitterX", "X"],
			["type", "Текст"],
			["umbrella", "Зонт"],
			["underline", "Подчёркнутый"],
			["upload", "Загрузить"],
			["uploadCloud", "Загрузить в облако"],
			["user", "Пользователь"],
			["userCheck", "Проверен"],
			["userMinus", "Убрать"],
			["userPlus", "Добавить"],
			["users", "Пользователи"],
			["userX", "Удалить"],
			["video", "Видео"],
			["video2", "video2"],
			["videoOff", "Видео выкл"],
			["visibility", "Показать"],
			["visibility2", "Показать 2"],
			["visibility3", "Показать 3"],
			["voicemail", "Голосовая почта"],
			["volume", "Звук"],
			["watch", "Часы"],
			["wifi", "Wi-Fi"],
			["wifiOff", "Wi-Fi выкл"],
			["wind", "wind"],
			["xOctagon", "Закрыть"],
			["xSquare", "Закрыть"],
			["youtube", "YouTube"],
			["youtube2", "youtube2"],
			["zap", "Молния"],
			["zapOff", "Молния выкл"],
			["zoomIn", "Увеличить"],
			["zoomOut", "Уменьшить"],
		];
		// <<< generated: catalogs

		// ldrs registers every loader under `l-` + the kebab-cased element name,
		// which is exactly the id used for the files in assets/vendor/ldrs.
		function ringTag(id) {
			return "l-" + id;
		}

		var DEFAULT_EFFECTS = {
			idle: { ring: "none", badge: "none", icon: "none" },
			thinking: { ring: "dot-pulse", badge: "none", icon: "none" },
			tool: { ring: "grid", badge: "none", icon: "none" },
			speaking: { ring: "none", badge: "pulse", icon: "none" },
			wait: { ring: "dot-wave", badge: "none", icon: "none" },
			done: { ring: "none", badge: "none", icon: "none" },
			error: { ring: "none", badge: "none", icon: "none" },
			sleepy: { ring: "none", badge: "none", icon: "none" },
		};

		// ---------------------------------------------------------------------
		// Config
		// ---------------------------------------------------------------------

		function findId(list, id, fallback) {
			for (var i = 0; i < list.length; i++) if (list[i][0] === id) return id;
			return fallback;
		}

		function clamp(value, min, max, fallback) {
			var n = Number(value);
			if (!isFinite(n)) return fallback;
			return Math.min(max, Math.max(min, Math.round(n)));
		}

		function normalizeEffects(raw) {
			var source = raw && typeof raw === "object" ? raw : {};
			var out = {};
			for (var i = 0; i < MOODS.length; i++) {
				var key = MOODS[i][0];
				var item = source[key] && typeof source[key] === "object" ? source[key] : {};
				var fallback = DEFAULT_EFFECTS[key] || { ring: "none", badge: "none", icon: "none" };
				var icon = String(item.icon || "");
				out[key] = {
					ring: findId(RINGS, item.ring, fallback.ring),
					badge: findId(BADGES, item.badge, fallback.badge),
					icon: findId(ICONS, icon, fallback.icon),
				};
			}
			return out;
		}

		function clampUnit(value) {
			var n = Number(value);
			if (!isFinite(n)) return 0;
			return Math.max(-OFFSET_LIMIT, Math.min(OFFSET_LIMIT, Math.round(n * 1000) / 1000));
		}

		function normalizeOffsets(raw) {
			var source = raw && typeof raw === "object" ? raw : {};
			var out = {};
			for (var i = 0; i < OFFSET_SLOTS.length; i++) {
				var slot = OFFSET_SLOTS[i];
				var item = source[slot] && typeof source[slot] === "object" ? source[slot] : {};
				out[slot] = { x: clampUnit(item.x), y: clampUnit(item.y) };
			}
			return out;
		}

		// Per-layer style is global, not per state: the same colour and opacity
		// follow a ring/badge/icon wherever it is used. An empty colour inherits
		// the mascot ink, opacity multiplies the whole layer.
		function fxHex(value) {
			return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : "";
		}

		function clampOpacity(value) {
			var n = Number(value);
			if (!isFinite(n)) return 1;
			return Math.max(0, Math.min(1, Math.round(n * 100) / 100));
		}

		// Layer size is a multiplier of the built-in size for that slot: 1 keeps
		// the previous look, 0.4..2.2 lets a ring, badge or icon grow independently.
		function clampScale(value) {
			var n = Number(value);
			if (!isFinite(n) || n <= 0) return 1;
			return Math.max(0.4, Math.min(2.2, Math.round(n * 100) / 100));
		}

		function normalizeFx(raw) {
			var source = raw && typeof raw === "object" ? raw : {};
			var out = {};
			for (var i = 0; i < FX_SLOTS.length; i++) {
				var slot = FX_SLOTS[i].id;
				var item = source[slot] && typeof source[slot] === "object" ? source[slot] : {};
				out[slot] = {
					color: fxHex(item.color),
					opacity: item.opacity == null ? 1 : clampOpacity(item.opacity),
					size: item.size == null ? 1 : clampScale(item.size),
				};
			}
			return out;
		}

		function normalize(raw) {
			var source = raw && typeof raw === "object" ? raw : {};
			var map = {};
			for (var i = 0; i < MOODS.length; i++) {
				var key = MOODS[i][0];
				map[key] = findId(EXPRESSIONS, (source.map || {})[key], DEFAULT_MAP[key]);
			}
			var color = typeof source.color === "string" && /^#[0-9a-f]{6}$/i.test(source.color) ? source.color : "";
			return {
				mode: source.mode === "mascot" ? "mascot" : DEFAULTS.mode,
				shape: findId(SHAPES, source.shape, DEFAULTS.shape),
				color: color,
				eyeColor: fxHex(source.eyeColor) || DEFAULTS.eyeColor,
				motion: source.motion !== false,
				trackCursor: source.trackCursor === true,
				size: clamp(source.size, 48, 132, DEFAULTS.size),
				map: map,
				effects: normalizeEffects(source.effects),
				offsets: normalizeOffsets(source.offsets),
				fx: normalizeFx(source.fx),
			};
		}

		function loadConfig() {
			try {
				var raw = window.localStorage.getItem(STORE_KEY);
				if (raw) return normalize(JSON.parse(raw));
			} catch (error) { /* a broken store must not break the UI */ }
			return normalize({});
		}

		function persist(next) {
			try { window.localStorage.setItem(STORE_KEY, JSON.stringify(next)); } catch (error) {}
		}

		var config = loadConfig();
		var listeners = [];

		function subscribe(listener) {
			listeners.push(listener);
			return function () {
				listeners = listeners.filter(function (item) { return item !== listener; });
			};
		}

		function update(patch) {
			var next = normalize(Object.assign({}, config, patch || {}));
			if (patch && patch.map) next.map = Object.assign({}, config.map, patch.map);
			// One state's effect is patched without touching the other states.
			if (patch && patch.effect && patch.effect.mood) {
				var merged = normalizeEffects(config.effects);
				merged[patch.effect.mood] = Object.assign({}, merged[patch.effect.mood], patch.effect.patch || {});
				next.effects = normalizeEffects(merged);
			}
			// Dragging a layer in the preview patches only that slot; "all" resets.
			if (patch && patch.offset && patch.offset.slot) {
				var offsets = normalizeOffsets(config.offsets);
				if (patch.offset.slot === "all") {
					offsets = normalizeOffsets(DEFAULT_OFFSETS);
				} else if (offsets[patch.offset.slot]) {
					offsets[patch.offset.slot] = { x: clampUnit(patch.offset.x), y: clampUnit(patch.offset.y) };
				}
				next.offsets = offsets;
			}
			// Layer style is patched one slot at a time ("all" resets every slot).
			if (patch && patch.fx && patch.fx.slot) {
				var fx = normalizeFx(config.fx);
				if (patch.fx.slot === "all") {
					fx = normalizeFx(DEFAULT_FX);
				} else if (fx[patch.fx.slot]) {
					fx[patch.fx.slot] = {
						color: patch.fx.color === undefined ? fx[patch.fx.slot].color : fxHex(patch.fx.color),
						opacity: patch.fx.opacity === undefined ? fx[patch.fx.slot].opacity : clampOpacity(patch.fx.opacity),
						size: patch.fx.size === undefined ? fx[patch.fx.slot].size : clampScale(patch.fx.size),
					};
				}
				next.fx = fx;
			}
			config = next;
			persist(next);
			listeners.forEach(function (listener) { try { listener(next); } catch (error) {} });
			render();
			return next;
		}

		// ---------------------------------------------------------------------
		// Assets: fetch once per shape+expression, recolour, cache the data URL
		// ---------------------------------------------------------------------

		var svgCache = {};
		var urlCache = {};

		function loadSvg(shape, expression) {
			var key = shape + "|" + expression;
			if (!svgCache[key]) {
				svgCache[key] = window.fetch(ROUTE_BASE + shape + "/" + expression + ".svg", { credentials: "same-origin" })
					.then(function (response) {
						if (!response.ok) throw new Error("HTTP " + response.status);
						return response.text();
					})
					.then(normalizeSvg)
					.catch(function (error) {
						delete svgCache[key];
						throw error;
					});
			}
			return svgCache[key];
		}

		function toHex(value) {
			var text = String(value || "").trim();
			if (/^#[0-9a-f]{3}$/i.test(text)) {
				return "#" + text.slice(1).split("").map(function (c) { return c + c; }).join("");
			}
			if (/^#[0-9a-f]{6}$/i.test(text)) return text;
			var match = text.match(/rgba?\(([^)]+)\)/i);
			if (match) {
				var parts = match[1].split(",").map(parseFloat);
				if (parts.length >= 3) {
					return "#" + parts.slice(0, 3).map(function (n) {
						return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
					}).join("");
				}
			}
			return "#ededf0";
		}

		function resolveColor() {
			if (config.color) return config.color;
			try {
				var root = getComputedStyle(document.documentElement);
				// Mascot SVGs use the ink as a silhouette and cut the eyes out of it.
				// The primary text colour is white in dark themes, which turns the
				// silhouette into a blank white disk against the SVG's white base.
				// Use the theme accent instead; it stays distinct in both themes.
				var accent = root.getPropertyValue("--dsw-alias-state-business-primary");
				if (accent && accent.trim()) return toHex(accent);
			} catch (error) {}
			return "#8b7cf6";
		}

		// A dark mascot on a dark preview stage disappears: the stage picks a
		// halo in the opposite tone, so the silhouette always has an edge. The
		// cue is the perceived brightness of the ink the mascot is painted with.
		function toneFor(hex) {
			var text = String(hex || "").replace("#", "");
			if (text.length === 3) text = text.charAt(0) + text.charAt(0) + text.charAt(1) + text.charAt(1) + text.charAt(2) + text.charAt(2);
			if (text.length < 6) return "dark";
			var red = parseInt(text.slice(0, 2), 16) / 255;
			var green = parseInt(text.slice(2, 4), 16) / 255;
			var blue = parseInt(text.slice(4, 6), 16) / 255;
			if (isNaN(red) || isNaN(green) || isNaN(blue)) return "dark";
			return 0.2126 * red + 0.7152 * green + 0.0722 * blue < 0.45 ? "dark" : "light";
		}

		// The bloub dump ships the root <svg> with `xmlns` twice. An <img> data
		// URL is parsed as strict XML, where a repeated attribute is fatal and
		// the image silently fails to decode, so collapse it before caching.
		function normalizeSvg(svg) {
			return svg.replace(/<svg\b((?:[^>"']|"[^"]*"|'[^']*')*)>/, function (tag, attrs) {
				var kept = false;
				var next = attrs.replace(/(\s+xmlns\s*=\s*("[^"]*"|'[^']*'))/g, function (attr) {
					if (kept) return "";
					kept = true;
					return attr;
				});
				return "<svg" + next + ">";
			});
		}

		function colorize(svg, bodyHex, eyeHex) {
			if (bodyHex) svg = svg.split(SOURCE_BODY).join(bodyHex).split(SOURCE_BODY.toUpperCase()).join(bodyHex);
			if (eyeHex) svg = svg.split("#f9f9f9").join(eyeHex);
			return svg;
		}

		function pinEyeDrift(svg, name) {
			var match = new RegExp("@(?:-webkit-)?keyframes\\s+" + name + "\\s*\\{").exec(svg);
			if (!match) return svg;
			var open = svg.indexOf("{", match.index);
			var depth = 1;
			var end = open + 1;
			while (end < svg.length && depth) {
				if (svg.charAt(end) === "{") depth++;
				else if (svg.charAt(end) === "}") depth--;
				end++;
			}
			if (depth) return svg;
			var block = svg.slice(open + 1, end - 1);
			var first = /transform:\s*matrix\(([^)]+)\)/.exec(block);
			if (!first) return svg;
			var origin = first[1].split(",").map(function (value) { return value.trim(); });
			if (origin.length !== 6) return svg;
			block = block.replace(/transform:\s*matrix\(([^)]+)\)/g, function (declaration, values) {
				var parts = values.split(",").map(function (value) { return value.trim(); });
				if (parts.length !== 6) return declaration;
				parts[4] = origin[4];
				parts[5] = origin[5];
				return "transform:matrix(" + parts.join(",") + ")";
			});
			return svg.slice(0, open + 1) + block + svg.slice(end - 1);
		}

		// `cercle-neutre` (and the same dump for the other shapes) parks the eye
		// pair in the upper right: on `cercle` the holes sit at (+44,-49) while
		// the body is drawn around 0,0, and the two eyes even rest at different
		// heights. Read as a face, it looks away over its shoulder. Every other
		// expression rests near the middle of the body, so this is that one
		// asset, not a design choice. The mask holes are the eyes (each path is
		// centred on its own origin) and pinEyeDrift has already frozen their
		// drift, so the rest pose can be read from the keyframes and cancelled
		// with a static translate: the pair ends up level and centred.
		var EYE_CLASSES = ["oeil0", "oeil1"];

		function eyeRestCenters(svg) {
			var centers = [];
			for (var i = 0; i < EYE_CLASSES.length; i++) {
				var match = new RegExp("@keyframes\\s+" + EYE_CLASSES[i] + "\\s*\\{[^}]*?transform:matrix\\(([^)]+)\\)").exec(svg);
				if (!match) return null;
				var parts = match[1].split(",");
				if (parts.length !== 6) return null;
				centers.push({ x: parseFloat(parts[4]), y: parseFloat(parts[5]) });
			}
			return centers;
		}

		function straightenEyes(svg) {
			var centers = eyeRestCenters(svg);
			if (!centers) return svg;
			var shiftX = Math.round((centers[0].x + centers[1].x) * -50) / 100;
			for (var i = 0; i < EYE_CLASSES.length; i++) {
				var shiftY = Math.round(centers[i].y * -100) / 100;
				var pattern = new RegExp('<path\\b(?=[^>]*\\bclass="' + EYE_CLASSES[i] + '")[^>]*\\/>');
				svg = svg.replace(pattern, '<g class="ams-eye-fix" transform="translate(' + shiftX + " " + shiftY + ')">$&</g>');
			}
			return svg;
		}

		// The assets already blink on their own: every ~3 s both eyes squash to
		// ~20 % height for a few frames. That is the life; this wrapper only adds
		// the glance, so exactly one writer owns the eyes' transform.
		var GAZE_CSS = ".ams-gaze-eye{transform-box:fill-box;transform-origin:center;transition:transform 180ms ease-out;transform:translate(var(--ams-eye-x,0px),var(--ams-eye-y,0px))}";

		// "Motion off" for the inlined SVG. It must never be a bare `*`: the header
		// and the preview inject this markup into the document, and `*` there kills
		// every animation in the app, not just the mascot. Scoped to the eye groups,
		// which hold the baked blink and drift paths.
		var STILL_CSS = ".ams-gaze-eye,.ams-gaze-eye *{animation:none!important;animation-play-state:paused!important}";

		function gazeSvg(svg, bodyHex, eyeHex, motion, expression) {
			var output = colorize(svg, bodyHex, eyeHex);
			// The source animation keeps its blink, but its wandering translation
			// is pinned: the cursor glance and the idle saccades own the position.
			output = pinEyeDrift(pinEyeDrift(output, "oeil0"), "oeil1");
			// `neutre` is the one asset whose eyes are parked off the face; put
			// them level and centred before the glance wrapper is added.
			if (expression === "neutre") output = straightenEyes(output);
			// One wrapper per eye carries only the cursor glance translate. The
			// blink stays on the paths, so no animation can overwrite this one.
			output = output.replace(/<path\b(?=[^>]*\bclass="oeil0")[^>]*\/>/g, function (path) {
				return '<g class="ams-gaze-eye ams-gaze-eye0">' + path + "</g>";
			}).replace(/<path\b(?=[^>]*\bclass="oeil1")[^>]*\/>/g, function (path) {
				return '<g class="ams-gaze-eye ams-gaze-eye1">' + path + "</g>";
			});
			output = output.replace("</svg>", "<style>" + GAZE_CSS + "</style></svg>");
			// gazeSvg output is injected into the live document (header, preview),
			// so a bare `*` would freeze every animation in the whole UI. Scope it
			// to the eye groups — they carry both the blink and the baked drift.
			if (motion === false) output = output.replace("</svg>", "<style>" + STILL_CSS + "</style></svg>");
			return output;
		}

		function expressionFor(mood) {
			return config.map[mood] || DEFAULT_MAP[mood] || "neutre";
		}

		function expressionUrl(shape, expression, hex, eyeHex, motion) {
			var animate = motion !== false;
			var key = shape + "|" + expression + "|" + hex + "|" + eyeHex + "|" + (animate ? "motion" : "still");
			if (urlCache[key]) return Promise.resolve(urlCache[key]);
			return loadSvg(shape, expression).then(function (svg) {
				var output = colorize(svg, hex, eyeHex);
				// Same straight face as the live one: the settings grid must not
				// show the broken resting pose while the preview shows the fixed one.
				if (expression === "neutre") output = straightenEyes(output);
				// This one becomes a data URL inside <img>: a separate document, so a
				// bare `*` is contained there and is exactly what we want.
				if (!animate) output = output.replace("</svg>", "<style>*{animation:none!important;animation-play-state:paused!important}</style></svg>");
				var url = "data:image/svg+xml," + encodeURIComponent(output);
				urlCache[key] = url;
				return url;
			});
		}

		// ---------------------------------------------------------------------
		// Effects: ldrs rings (custom elements) + corner spinners
		// ---------------------------------------------------------------------

		var ldrsRequested = {};

		// One classic script per ring, served from assets/vendor/ldrs. Elements can
		// be created before the definition arrives: custom elements upgrade in
		// place, so the ring appears as soon as the script lands.
		function ensureLdrs(kind) {
			if (!kind || kind === "none" || ldrsRequested[kind]) return;
			ldrsRequested[kind] = true;
			var script = document.createElement("script");
			script.src = VENDOR_BASE + "ldrs/" + kind + ".js";
			script.async = true;
			if (document.head) document.head.appendChild(script);
		}

		function clearNode(node) {
			while (node && node.firstChild) node.removeChild(node.firstChild);
		}

		function effectsFor(name) {
			return (config.effects && config.effects[name]) || DEFAULT_EFFECTS[name] || { ring: "none", badge: "none", icon: "none" };
		}

		// Offsets are stored as fractions of the mascot size so dragging in the
		// 132px preview matches the header at any size from 48 to 132.
		function offsetPx(slot) {
			var item = (config.offsets && config.offsets[slot]) || { x: 0, y: 0 };
			return { x: Math.round((item.x || 0) * mascotSize()), y: Math.round((item.y || 0) * mascotSize()) };
		}

		function mascotSize() {
			return Math.max(48, Math.round(config.size * 0.88));
		}

		function fxFor(slot) {
			var item = (config.fx && config.fx[slot]) || DEFAULT_FX[slot] || { color: "", opacity: 1, size: 1 };
			return {
				color: item.color || "",
				opacity: item.opacity == null ? 1 : item.opacity,
				size: item.size == null ? 1 : item.size,
			};
		}

		function fxInk(slot, fallback) {
			var style = fxFor(slot);
			return { color: style.color || fallback, opacity: style.opacity, size: style.size };
		}

		function renderRing(effect, hex) {
			if (!ringLayer) return;
			var kind = effect.ring || "none";
			var offset = offsetPx("ring");
			var ink = fxInk("ring", hex);
			var size = Math.max(16, Math.round(mascotSize() * 1.2 * ink.size));
			var key = kind + "|" + size + "|" + ink.color + "|" + offset.x + "," + offset.y + "|" + ink.opacity;
			if (ringLayer.dataset.key === key) return;
			ringLayer.dataset.key = key;
			// The layer is centred by CSS; the drag offset is appended, not replacing.
			ringLayer.style.transform = "translate(-50%,-50%) translate(" + offset.x + "px," + offset.y + "px)";
			ringLayer.style.opacity = String(ink.opacity);
			clearNode(ringLayer);
			if (kind === "none") return;
			var tag = ringTag(kind);
			if (!tag) return;
			ensureLdrs(kind);
			var el = document.createElement(tag);
			el.setAttribute("size", String(size));
			el.setAttribute("stroke", String(Math.max(2, Math.round(size / 26))));
			el.setAttribute("speed", "1.3");
			el.setAttribute("color", ink.color);
			ringLayer.appendChild(el);
		}

		// ---------------------------------------------------------------------
		// Effects: corner badges (react-spinners bundle, vendored)
		// ---------------------------------------------------------------------

		var spinnerApi = null;
		var spinnerLoading = false;
		var spinnerWaiters = [];
		var badgeRoot = null;

		function ensureSpinners() {
			if (spinnerApi || spinnerLoading) return;
			spinnerLoading = true;
			var script = document.createElement("script");
			script.src = VENDOR_BASE + "spinners/bundle.js";
			script.async = true;
			script.onload = function () {
				spinnerLoading = false;
				try {
					spinnerApi = window.__amadeusSpinners(react);
				} catch (error) {
					spinnerApi = null;
				}
				var waiters = spinnerWaiters;
				spinnerWaiters = [];
				waiters.forEach(function (listener) { try { listener(); } catch (error) {} });
				if (badgeLayer) badgeLayer.dataset.key = "";
				render();
			};
			script.onerror = function () { spinnerLoading = false; };
			if (document.head) document.head.appendChild(script);
		}

		function subscribeSpinners(listener) {
			if (spinnerApi) return function () {};
			spinnerWaiters.push(listener);
			return function () {
				spinnerWaiters = spinnerWaiters.filter(function (item) { return item !== listener; });
			};
		}

		function spinnerFor(kind) {
			if (!spinnerApi || !kind || kind === "none") return null;
			var name = BADGE_COMPONENTS[kind];
			return name ? spinnerApi[name] || null : null;
		}

		// Every react-spinners loader takes a different size vocabulary: dots take
		// `size`+`margin`, bars take `width`/`height`, Fade/Scale take `radius`.
		// `px` is the inner size of the chip; multi-dot loaders divide it, single
		// shapes take it whole, so all of them stay inside the same box.
		var MULTI_DOT = { pulse: 1, beat: 1, dot: 1, grid: 1, sync: 1, rise: 1, rotate: 1, propagate: 1 };
		var MARGIN_OK = { pulse: 1, beat: 1, dot: 1, grid: 1, sync: 1, rise: 1, rotate: 1, pacman: 1 };

		function spinnerProps(kind, px, color) {
			var props = { color: color, loading: true };
			if (MULTI_DOT[kind]) {
				props.size = Math.max(2, Math.round(px / 5));
			} else if (kind === "pacman") {
				// PacmanLoader's canvas is 2 × size, unlike the other single loaders.
				props.size = Math.max(8, Math.round(px / 2));
			} else if (kind === "climbing-box") {
				// This loader uses a 7.1em canvas and otherwise escapes the picker cell.
				props.size = Math.max(3, Math.round(px / 7));
				props.cssOverride = { width: px, height: px, overflow: "hidden" };
			} else if (kind === "bar") {
				props.width = px;
				props.height = Math.max(2, Math.round(px / 6));
			} else if (kind === "fade") {
				props.width = Math.max(1, Math.round(px / 6));
				props.height = Math.max(2, Math.round(px / 4));
				props.radius = 1;
			} else if (kind === "scale") {
				props.width = Math.max(1, Math.round(px / 8));
				props.height = Math.max(2, Math.round(px / 3));
				props.radius = 1;
			} else {
				props.size = px;
			}
			// Only the loaders that destructure `margin` get it: the others spread
			// unknown props onto the DOM wrapper, which React reports.
			if (MARGIN_OK[kind]) props.margin = 1;
			return props;
		}

		function renderBadge(effect, hex) {
			if (!badgeLayer) return;
			var kind = effect.badge || "none";
			var offset = offsetPx("badge");
			var ink = fxInk("badge", hex);
			var key = kind + "|" + ink.color + "|" + offset.x + "," + offset.y + "|" + ink.opacity + "|" + ink.size;
			if (badgeLayer.dataset.key === key) return;
			badgeLayer.dataset.key = key;
			badgeLayer.style.display = kind === "none" ? "none" : "flex";
			badgeLayer.style.color = ink.color;
			badgeLayer.style.opacity = String(ink.opacity);
			badgeLayer.style.transform = "translate(" + offset.x + "px," + offset.y + "px) scale(" + ink.size + ")";
			if (kind === "none") {
				if (badgeRoot) badgeRoot.render(null);
				return;
			}
			var Component = spinnerFor(kind);
			if (Component) {
				if (!badgeRoot && reactDom && reactDom.createRoot) {
					clearNode(badgeLayer);
					badgeRoot = reactDom.createRoot(badgeLayer);
				}
				if (badgeRoot) {
					badgeRoot.render(jsx(Component, spinnerProps(kind, 16, ink.color)));
					return;
				}
			}
			// The bundle is still in flight (or react-dom is missing): keep the
			// three hand-written CSS badges so the corner is never empty.
			if (badgeRoot) badgeRoot.render(null);
			clearNode(badgeLayer);
			if (kind === "clip") {
				var clip = document.createElement("span");
				clip.className = "ams-clip";
				badgeLayer.appendChild(clip);
				return;
			}
			if (kind !== "pulse" && kind !== "dot") {
				ensureSpinners();
				return;
			}
			var wrap = document.createElement("span");
			wrap.className = kind === "dot" ? "ams-dots" : "ams-pulse";
			var count = kind === "dot" ? 2 : 3;
			for (var i = 0; i < count; i++) wrap.appendChild(document.createElement("i"));
			badgeLayer.appendChild(wrap);
		}

		// ---------------------------------------------------------------------
		// Effects: Lottie icons (react-useanimations player, vendored)
		// ---------------------------------------------------------------------

		var uaPlayer = null;
		var uaLoading = false;
		var iconCache = {};
		var iconPlayer = null;

		// The player script hands React in at runtime; until it lands the icon
		// slot stays empty and render() runs again on load.
		function ensurePlayer() {
			if (uaPlayer || uaLoading) return;
			uaLoading = true;
			var script = document.createElement("script");
			script.src = VENDOR_BASE + "useanimations/player.js";
			script.async = true;
			script.onload = function () {
				uaLoading = false;
				try {
					uaPlayer = window.__amadeusUseAnimations(react);
				} catch (error) {
					uaPlayer = null;
				}
				if (!uaPlayer) return;
				if (iconLayer) iconLayer.dataset.key = "";
				render();
			};
			script.onerror = function () { uaLoading = false; };
			if (document.head) document.head.appendChild(script);
		}

		function loadIconData(kind) {
			if (!iconCache[kind]) {
				iconCache[kind] = window.fetch(VENDOR_BASE + "useanimations/animations/" + kind + ".json", { credentials: "same-origin" })
					.then(function (response) { return response.json(); })
					.then(function (json) { return json && json.animationData ? json.animationData : json; });
			}
			return iconCache[kind];
		}

		function destroyIcon() {
			if (!iconPlayer) return;
			try { iconPlayer.destroy(); } catch (error) {}
			iconPlayer = null;
		}

		function renderIcon(effect, hex) {
			if (!iconLayer) return;
			var kind = effect.icon || "none";
			var offset = offsetPx("icon");
			var ink = fxInk("icon", hex);
			var px = Math.max(10, Math.round(20 * ink.size));
			var key = kind + "|" + ink.color + "|" + offset.x + "," + offset.y + "|" + ink.opacity + "|" + px;
			if (iconLayer.dataset.key === key) return;
			iconLayer.dataset.key = key;
			destroyIcon();
			clearNode(iconLayer);
			iconLayer.style.display = kind === "none" ? "none" : "block";
			iconLayer.style.color = ink.color;
			iconLayer.style.opacity = String(ink.opacity);
			iconLayer.style.width = px + "px";
			iconLayer.style.height = px + "px";
			iconLayer.style.transform = "translate(" + offset.x + "px," + offset.y + "px)";
			if (kind === "none") return;
			ensurePlayer();
			if (!uaPlayer) return;
			// The player's stylesheet only themes paths inside [data-useanimations].
			iconLayer.setAttribute("data-useanimations", "");
			uaPlayer.injectStyles(iconLayer);
			loadIconData(kind).then(function (data) {
				if (iconLayer.dataset.key !== key) return;
				clearNode(iconLayer);
				try {
					iconPlayer = uaPlayer.loadAnimation({
						container: iconLayer,
						animationData: data,
						loop: true,
						autoplay: true,
					});
				} catch (error) {}
			}).catch(function () {});
		}

		// ---------------------------------------------------------------------
		// Header host
		// ---------------------------------------------------------------------

		var host = null;
		var image = null;
		var ringLayer = null;
		var badgeLayer = null;
		var iconLayer = null;
		var shownKey = "";
		var mood = "idle";
		var lastActiveAt = Date.now();
		var gazeResetTimer = 0;

		var CSS = [
			// Positioned by reposition(): the mascot takes over the header strip that
			// the orb reserves on the left, so left/top are always set inline.
			"#amadeus-mascot-host{position:fixed;top:8px;left:8px;z-index:1;pointer-events:none;display:none;align-items:center;justify-content:center}",
			"#amadeus-mascot-host .ams-face{position:absolute;inset:12px;display:block;box-sizing:border-box;min-width:0;min-height:0;overflow:hidden;transform-origin:50% 55%;transition:transform 220ms cubic-bezier(.16,1,.3,1)}",
			"#amadeus-mascot-host .ams-face>svg{display:block;width:100%;height:100%;max-width:100%;max-height:100%}",
			".ams-stage-inner .ams-preview-face{flex:0 0 180px;box-sizing:border-box;min-width:0;min-height:0;width:180px;height:180px;overflow:hidden;transform-origin:50% 55%}",
			".ams-stage-inner .ams-preview-face>svg{display:block;width:100%;height:100%;max-width:100%;max-height:100%}",
			"#amadeus-mascot-host[data-motion='on'][data-mood='idle'] .ams-face,#amadeus-mascot-host[data-motion='on'][data-mood='sleepy'] .ams-face,.ams-stage-inner[data-motion='on']>[data-mood='idle'],.ams-stage-inner[data-motion='on']>[data-mood='sleepy']{animation:ams-face-idle 5.8s ease-in-out infinite}",
			"#amadeus-mascot-host[data-motion='on'][data-mood='thinking'] .ams-face,#amadeus-mascot-host[data-motion='on'][data-mood='tool'] .ams-face,#amadeus-mascot-host[data-motion='on'][data-mood='speaking'] .ams-face,.ams-stage-inner[data-motion='on']>[data-mood='thinking'],.ams-stage-inner[data-motion='on']>[data-mood='tool'],.ams-stage-inner[data-motion='on']>[data-mood='speaking']{animation:ams-face-think 2.8s ease-in-out infinite}",
			"#amadeus-mascot-host[data-motion='on'][data-mood='done'] .ams-face,.ams-stage-inner[data-motion='on']>[data-mood='done']{animation:ams-face-arrive .42s cubic-bezier(.16,1,.3,1) both}",
			"#amadeus-mascot-host[data-motion='on'][data-mood='error'] .ams-face,.ams-stage-inner[data-motion='on']>[data-mood='error']{animation:ams-face-error .38s ease-out both}",
			"@keyframes ams-face-idle{0%,100%{transform:translate(var(--ams-gaze-x,0px),var(--ams-gaze-y,0px)) translateY(0) rotate(var(--ams-gaze-tilt,0deg))}48%{transform:translate(var(--ams-gaze-x,0px),var(--ams-gaze-y,0px)) translateY(-2px) rotate(calc(var(--ams-gaze-tilt,0deg) - 1deg))}54%{transform:translate(var(--ams-gaze-x,0px),var(--ams-gaze-y,0px)) translateY(-2px) rotate(calc(var(--ams-gaze-tilt,0deg) + 1deg))}60%{transform:translate(var(--ams-gaze-x,0px),var(--ams-gaze-y,0px)) translateY(0) rotate(var(--ams-gaze-tilt,0deg))}}",
			"@keyframes ams-face-think{0%,100%{transform:translate(var(--ams-gaze-x,0px),var(--ams-gaze-y,0px)) translateY(0) rotate(var(--ams-gaze-tilt,0deg)) scale(1)}50%{transform:translate(var(--ams-gaze-x,0px),var(--ams-gaze-y,0px)) translateY(-1px) rotate(calc(var(--ams-gaze-tilt,0deg) - 1deg)) scale(1.015)}}",
			"@keyframes ams-face-arrive{0%{transform:scale(.94)}68%{transform:scale(1.035)}100%{transform:scale(1)}}",
			"@keyframes ams-face-error{0%,100%{transform:translateX(0)}30%{transform:translateX(-2px) rotate(-1deg)}65%{transform:translateX(2px) rotate(1deg)}}",
			"@media (prefers-reduced-motion:reduce){#amadeus-mascot-host img,#amadeus-mascot-host .ams-face,.ams-stage-inner>img[data-mood],.ams-stage-inner>.ams-preview-face{animation:none!important}}",
			".ams-ring{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;pointer-events:none}",
			".ams-badge{position:absolute;right:-3px;bottom:-3px;display:none;align-items:center;justify-content:center;min-width:22px;min-height:22px;padding:3px;border-radius:999px;border:1px solid var(--dsw-alias-border-l3,#ffffff1f);background:var(--dsw-alias-bg-base,#16151b);pointer-events:none;overflow:hidden}",
			".ams-badge-inline{position:static;display:inline-flex;border:none;background:transparent;padding:0}",
			".ams-spinner-viewport{display:inline-flex;align-items:center;justify-content:center;flex:none;overflow:hidden}",
			".ams-icon{position:absolute;right:-4px;top:-4px;display:none;width:20px;height:20px;pointer-events:none;z-index:3}",
			".ams-pulse{display:inline-flex;align-items:center;gap:2px}",
			".ams-pulse i{width:4px;height:4px;border-radius:50%;background:currentColor;animation:ams-pulse 1.1s ease-in-out infinite}",
			".ams-pulse i:nth-child(2){animation-delay:.15s}",
			".ams-pulse i:nth-child(3){animation-delay:.3s}",
			"@keyframes ams-pulse{0%,75%,100%{opacity:.25;transform:scale(.6)}35%{opacity:1;transform:scale(1)}}",
			".ams-dots{position:relative;display:inline-block;width:14px;height:14px;animation:ams-spin 1.1s linear infinite}",
			".ams-dots i{position:absolute;top:0;left:50%;width:5px;height:5px;margin-left:-2.5px;border-radius:50%;background:currentColor}",
			".ams-dots i:nth-child(2){top:auto;bottom:0}",
			"@keyframes ams-spin{to{transform:rotate(360deg)}}",
			".ams-clip{display:inline-block;width:12px;height:12px;border-radius:50%;border:2px solid currentColor;border-top-color:transparent;animation:ams-spin .8s linear infinite}",
			"@media (prefers-reduced-motion:reduce){.ams-pulse i,.ams-dots,.ams-clip{animation-duration:3s}}",
			// The orb keeps its own host and re-shows it on every header mutation,
			// so the mascot mode hides it through an !important rule instead of
			// touching another plugin's inline styles.
			"html.amadeus-mascot-on #amadeus-web-orb{display:none!important}",
			".ams-page{display:flex;flex-direction:column;gap:14px;width:100%;max-width:880px;padding:4px 0 24px;color:var(--dsw-alias-label-primary,#ededf0);font-size:14px}",
			".ams-card{display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l3,#ffffff1f);border-radius:14px;overflow:hidden}",
			".ams-card-head{padding:16px 18px 10px}",
			".ams-card-head h3{margin:0;font-size:15px;font-weight:600;line-height:22px}",
			".ams-card-head p{margin:2px 0 0;font-size:13px;line-height:18px;color:var(--dsw-alias-label-caption,#9a98a3)}",
			".ams-body{display:flex;flex-direction:column;padding:0 18px 8px}",
			".ams-row{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:52px;padding:10px 0;border-top:1px solid var(--dsw-alias-border-l3,#ffffff1f)}",
			".ams-body>.ams-row:first-child{border-top:none}",
			".ams-top>div>.ams-row:first-child{border-top:none}",
			".ams-text{display:flex;flex-direction:column;gap:2px;min-width:0}",
			".ams-label{font-size:14px;line-height:20px}",
			".ams-hint{font-size:12px;line-height:16px;color:var(--dsw-alias-label-caption,#9a98a3)}",
			".ams-control{flex:none;display:flex;align-items:center;justify-content:flex-end;gap:10px;max-width:60%}",
			".ams-seg{display:inline-flex;gap:2px;padding:3px;border:1px solid var(--dsw-alias-border-l3,#ffffff1f);border-radius:10px}",
			".ams-seg button{height:28px;padding:0 14px;border:none;border-radius:7px;background:transparent;color:var(--dsw-alias-label-caption,#9a98a3);font:inherit;font-size:13px;cursor:pointer}",
			".ams-seg button:hover{color:var(--dsw-alias-label-primary,#ededf0);background:var(--dsw-alias-interactive-bg-hover,#ffffff0d)}",
			".ams-seg button[data-active]{background:var(--dsw-alias-state-business-primary,#8b7cf6);color:#fff}",
			".ams-btn{height:30px;padding:0 12px;border:1px solid var(--dsw-alias-border-l3,#ffffff1f);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary,#ededf0);font:inherit;font-size:13px;cursor:pointer}",
			".ams-btn:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff0d)}",
			".ams-select{min-width:190px;max-width:100%;height:34px;padding:0 12px;border-radius:9px;border:1px solid var(--dsw-alias-border-l3,#ffffff1f);background:transparent;color:var(--dsw-alias-label-primary,#ededf0);font:inherit;font-size:13px;cursor:pointer}",
			".ams-select:focus{outline:none;border-color:var(--dsw-alias-state-business-primary,#8b7cf6)}",
			".ams-color{width:40px;height:30px;padding:2px;border:1px solid var(--dsw-alias-border-l3,#ffffff1f);border-radius:8px;background:transparent;cursor:pointer}",
			".ams-range{display:flex;align-items:center;gap:10px}",
			".ams-range input{width:150px;accent-color:var(--dsw-alias-state-business-primary,#8b7cf6)}",
			".ams-range span{min-width:46px;text-align:right;font-variant-numeric:tabular-nums;font-size:13px;color:var(--dsw-alias-label-caption,#9a98a3)}",
			".ams-check{display:inline-flex;align-items:center;gap:8px;font-size:13px;color:var(--dsw-alias-label-caption,#9a98a3);cursor:pointer}",
			".ams-top{display:grid;grid-template-columns:minmax(0,1fr);gap:20px;align-items:start}",
			".ams-stage{position:relative;display:flex;align-items:center;justify-content:center;width:180px;height:180px;margin-left:auto;border-radius:14px;border:1px solid var(--dsw-alias-border-l3,#ffffff1f);background:radial-gradient(circle at 50% 45%,color-mix(in srgb,var(--dsw-alias-label-primary,#fff) 7%,transparent),transparent 70%),var(--dsw-alias-bg-layer-1,#16151b)}",
			// The inner box keeps badge/icon anchors next to the 180px mascot while
			// the outer wide stage gives the layers room to be dragged around.
			".ams-stage-inner{position:relative;display:flex;align-items:center;justify-content:center;width:180px;height:180px;flex:none}",
			".ams-stage-wide{width:100%;height:320px;margin:2px 0 10px}",
			".ams-stage img{width:132px;height:132px;display:block}",
			".ams-stage-empty{font-size:13px;color:var(--dsw-alias-label-caption,#9a98a3)}",
			".ams-row-wide{flex-direction:column;align-items:stretch;gap:8px}",
			".ams-row-wide>.ams-control{max-width:none;width:100%;flex-direction:column;align-items:stretch;justify-content:flex-start}",
			".ams-picker{display:flex;flex-direction:column;gap:8px;width:100%}",
			".ams-pick{display:inline-flex;align-items:center;gap:8px;width:100%;max-width:230px;height:34px;padding:0 10px 0 6px;border:1px solid var(--dsw-alias-border-l3,#ffffff1f);border-radius:9px;background:transparent;color:var(--dsw-alias-label-primary,#ededf0);font:inherit;font-size:13px;cursor:pointer;text-align:left}",
			".ams-pick:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff0d)}",
			".ams-pick img{width:22px;height:22px;flex:none}",
			".ams-pick-caret{margin-left:auto;font-size:10px;color:var(--dsw-alias-label-caption,#9a98a3)}",
			".ams-grid{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:4px;width:100%;padding:8px;border:1px solid var(--dsw-alias-border-l3,#ffffff1f);border-radius:12px;background:var(--dsw-alias-bg-layer-1,#16151b)}",
			".ams-cell{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 2px;border:none;border-radius:9px;background:transparent;color:var(--dsw-alias-label-caption,#9a98a3);font:inherit;font-size:10px;line-height:12px;cursor:pointer;white-space:nowrap}",
			".ams-cell>span:last-child{max-width:100%;overflow:hidden;text-overflow:ellipsis}",
			".ams-cell:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff0d);color:var(--dsw-alias-label-primary,#ededf0)}",
			".ams-cell[data-active]{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#8b7cf6) 16%,transparent);color:var(--dsw-alias-label-primary,#ededf0);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary,#8b7cf6) 55%,transparent)}",
			".ams-cell img{width:38px;height:38px}",
			".ams-stage-fx{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;pointer-events:none;z-index:0}",
			".ams-stage-fx.ams-drag{z-index:2}",
			".ams-stage-tag{position:absolute;left:10px;top:8px;z-index:3;font-size:11px;line-height:14px;color:var(--dsw-alias-label-caption,#9a98a3);pointer-events:none}",
			".ams-drag{pointer-events:auto;cursor:move;touch-action:none}",
			".ams-stage-icon{position:absolute;right:-4px;top:-4px;display:flex;z-index:2;width:26px;height:26px}",
			".ams-stage-icon .ams-icon{position:static;right:auto;top:auto;width:26px;height:26px}",
			".ams-stage-inner>img{position:relative;z-index:1}",
			".ams-stage-badge{position:absolute;right:10px;bottom:10px;display:flex;z-index:2;padding:3px;border-radius:999px;border:1px solid var(--dsw-alias-border-l3,#ffffff1f);background:var(--dsw-alias-bg-layer-1,#16151b)}",
			".ams-cell-art{position:relative;display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;flex:none}",
			".ams-cell-ring{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;pointer-events:none}",
			".ams-pick .ams-cell-art{width:22px;height:22px}",
			".ams-fx-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}",
			".ams-fx{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-caption,#9a98a3)}",
			".ams-fx-picker{flex:1 1 170px;min-width:150px;max-width:230px;width:auto}",
			".ams-fx-caption{font-size:11px;line-height:14px;color:var(--dsw-alias-label-caption,#9a98a3)}",
			".ams-fx-picker>.ams-pick{margin-top:-4px}",
			".ams-fx-picker[data-open]{flex-basis:100%;max-width:none;min-width:0}",
			".ams-fx-style{display:grid;gap:4px;width:100%}",
			".ams-fx-style-item{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:8px 0;border-top:1px solid var(--dsw-alias-border-l3,#ffffff1f)}",
			".ams-fx-style-item:first-child{border-top:none}",
			".ams-fx-style-name{min-width:120px;font-size:12px;line-height:16px;color:var(--dsw-alias-label-primary,#ededf0)}",
			".ams-fx-style-color{display:flex;align-items:center;gap:8px;min-width:86px}",
			".ams-fx-scale{display:flex;align-items:center;gap:8px;flex:1 1 190px;min-width:170px}",
			".ams-fx-range{flex:1 1 80px;min-width:60px;accent-color:var(--dsw-alias-state-business-primary,#8b7cf6)}",
			".ams-fx-mini{font-size:11px;line-height:14px;color:var(--dsw-alias-label-caption,#9a98a3);white-space:nowrap}",
			".ams-fx-style-val{min-width:38px;text-align:right;font-size:12px;line-height:16px;color:var(--dsw-alias-label-caption,#9a98a3);font-variant-numeric:tabular-nums}",
			".ams-fx-style-actions{display:flex;justify-content:flex-end;padding-top:8px}",
			".ams-pick-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".ams-pick[data-open]{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#8b7cf6) 55%,transparent)}",
			".ams-pop{display:flex;flex-direction:column;gap:8px;width:100%;padding:8px;border:1px solid var(--dsw-alias-border-l3,#ffffff1f);border-radius:12px;background:var(--dsw-alias-bg-layer-1,#16151b)}",
			".ams-pop-search{height:30px;padding:0 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l3,#ffffff1f);background:transparent;color:var(--dsw-alias-label-primary,#ededf0);font:inherit;font-size:13px}",
			".ams-pop-search:focus{outline:none;border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#8b7cf6) 60%,transparent)}",
			".ams-pop-grid{display:grid;gap:3px;max-height:264px;overflow:auto;padding-right:2px}",
			".ams-opt{display:flex;flex-direction:column;align-items:center;gap:3px;padding:5px 2px;border:none;border-radius:8px;background:transparent;color:var(--dsw-alias-label-caption,#9a98a3);font:inherit;font-size:10px;line-height:12px;cursor:pointer}",
			".ams-opt:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff0d);color:var(--dsw-alias-label-primary,#ededf0)}",
			".ams-opt[data-active]{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#8b7cf6) 16%,transparent);color:var(--dsw-alias-label-primary,#ededf0);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary,#8b7cf6) 55%,transparent)}",
			".ams-opt-art{position:relative;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;flex:none}",
			".ams-opt-art .ams-icon{right:0;top:0}",
			".ams-pick .ams-cell-art .ams-icon{right:0;top:0}",
			".ams-opt-label{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".ams-select-sm{min-width:0;width:auto;height:30px;padding:0 8px;font-size:12px}",
			".ams-cell-empty{width:38px;height:38px;border-radius:50%;background:var(--dsw-alias-interactive-bg-hover,#ffffff0d)}",
			".ams-pick .ams-cell-empty{width:22px;height:22px}",
			"@media (max-width:760px){.ams-top{grid-template-columns:1fr}.ams-stage{margin:0 auto}.ams-row{flex-direction:column;align-items:stretch;gap:8px}.ams-control{max-width:none;justify-content:flex-start}.ams-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}",
		].join("\n");

		var POLISH_CSS = [
			".ams-page{--ams-accent:#b19aff;max-width:980px;gap:20px;padding:8px 0 28px}",
			".ams-card{border-color:color-mix(in srgb,var(--ams-accent) 15%,var(--dsw-alias-border-l3,#ffffff1f));border-radius:20px;background:linear-gradient(145deg,color-mix(in srgb,var(--ams-accent) 4%,var(--dsw-alias-bg-base,transparent)),transparent 55%)}",
			".ams-card-head{padding:22px 24px 14px}.ams-card-head h3{font-size:18px;line-height:26px;letter-spacing:-.02em}.ams-card-head p{max-width:68ch;line-height:20px}",
			".ams-body{padding:0 24px 20px}.ams-row{min-height:56px;gap:22px;border-top-color:color-mix(in srgb,var(--dsw-alias-label-primary,#ededf0) 12%,transparent)}.ams-label{font-weight:550}.ams-hint{max-width:68ch;line-height:18px}",
			// The stage must never melt into the mascot: the background comes from
			// the theme (not a hardcoded near-black), and a halo in the opposite
			// tone sits behind the face, chosen at render time by toneFor().
			".ams-stage-wide{height:clamp(280px,34vh,380px);margin:8px 0 18px;border-radius:20px;border-color:color-mix(in srgb,var(--ams-accent) 22%,var(--dsw-alias-border-l3,#ffffff1f));background:radial-gradient(ellipse at 50% 52%,color-mix(in srgb,var(--ams-accent) 11%,transparent),transparent 62%),color-mix(in srgb,var(--ams-accent) 6%,var(--dsw-alias-bg-layer-1,#16151b))}",
			".ams-stage-wide .ams-stage-inner::before{content:'';position:absolute;left:50%;top:50%;width:260px;height:260px;transform:translate(-50%,-50%);border-radius:50%;pointer-events:none;z-index:0}",
			// The glow must sit *outside* the silhouette: the face is 180 px, so its
			// edge is ~69% of a 260 px halo. Stops start past 58% — otherwise the
			// bright centre would simply hide behind the mascot.
			".ams-stage-wide[data-tone='dark'] .ams-stage-inner::before{background:radial-gradient(circle at 50% 50%,transparent 58%,#ffffff30 70%,#ffffff14 84%,transparent 100%)}",
			".ams-stage-wide[data-tone='light'] .ams-stage-inner::before{background:radial-gradient(circle at 50% 50%,transparent 58%,#00000042 70%,#0000001c 84%,transparent 100%)}",
			".ams-stage-wide[data-tone='dark'] .ams-preview-face{position:relative;z-index:1;filter:drop-shadow(0 0 13px #ffffff26)}",
			".ams-stage-wide[data-tone='light'] .ams-preview-face{position:relative;z-index:1;filter:drop-shadow(0 10px 26px #00000066)}",
			".ams-seg{gap:4px;padding:4px;border-radius:12px}.ams-seg button{height:32px;padding:0 16px;border-radius:9px}.ams-btn{height:34px;border-radius:10px;transition:background .16s ease,transform .16s ease}.ams-btn:hover{transform:translateY(-1px)}",
			".ams-select,.ams-pick,.ams-pop-search{border-radius:10px}.ams-select:focus-visible,.ams-pick:focus-visible,.ams-btn:focus-visible,.ams-seg button:focus-visible,.ams-cell:focus-visible,.ams-opt:focus-visible,.ams-pop-search:focus-visible{outline:2px solid var(--ams-accent,#b19aff);outline-offset:3px}",
			".ams-grid{gap:5px;padding:10px;border-radius:14px;background:color-mix(in srgb,var(--ams-accent,#b19aff) 4%,var(--dsw-alias-bg-base,#16151b))}.ams-cell,.ams-opt{min-height:56px;border-radius:10px}.ams-cell[data-active],.ams-opt[data-active]{background:color-mix(in srgb,var(--ams-accent,#b19aff) 14%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ams-accent,#b19aff) 46%,transparent)}",
			".ams-pop{border-radius:16px;box-shadow:0 14px 36px #0007}.ams-fx-style-item{gap:10px 16px;padding:12px 0}.ams-fx-style-name{font-size:13px;font-weight:600}",
			".ams-mood{border-top:1px solid color-mix(in srgb,var(--dsw-alias-label-primary,#ededf0) 12%,transparent)}.ams-mood-head{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;padding:8px 0;border:0;background:transparent;color:var(--dsw-alias-label-primary,#ededf0);font:inherit;text-align:left;cursor:pointer}.ams-mood-label{flex:none;min-width:112px;font-size:14px;font-weight:550}.ams-mood-summary{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;color:var(--dsw-alias-label-caption,#9a98a3)}.ams-mood-caret{flex:none;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:8px;color:var(--dsw-alias-label-caption,#9a98a3);font-size:11px;line-height:1;transition:transform .18s ease,background .18s ease}.ams-mood-head:hover .ams-mood-caret{background:var(--dsw-alias-interactive-bg-hover,#ffffff0d);color:var(--dsw-alias-label-primary,#ededf0)}.ams-mood-head:focus-visible{outline:2px solid var(--ams-accent,#b19aff);outline-offset:2px;border-radius:8px}.ams-mood-open .ams-mood-caret{transform:rotate(180deg)}.ams-mood-body{display:flex;flex-direction:column;gap:10px;padding:2px 0 16px}.ams-mood-body .ams-fx-row{gap:8px}",
			".ams-details{border-top:1px solid color-mix(in srgb,var(--dsw-alias-label-primary,#ededf0) 12%,transparent);padding:0}.ams-details>summary{display:flex;align-items:center;justify-content:space-between;gap:14px;min-height:52px;padding:10px 0;cursor:pointer;list-style:none;font-size:14px;font-weight:550;color:var(--dsw-alias-label-primary,#ededf0);user-select:none}.ams-details>summary::-webkit-details-marker{display:none}.ams-details>summary::after{content:\"▾\";display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:8px;color:var(--dsw-alias-label-caption,#9a98a3);font-size:11px;line-height:1;transition:transform .18s ease}.ams-details[open]>summary::after{transform:rotate(180deg)}.ams-details-note{font-size:12.5px;font-weight:400;color:var(--dsw-alias-label-caption,#9a98a3)}.ams-details-plain{border-top:0;width:100%}.ams-details-plain>summary{min-height:0;padding:2px 0 6px;justify-content:flex-start;gap:10px;font-size:13px;font-weight:500;color:var(--dsw-alias-label-caption,#9a98a3)}.ams-details-plain>summary::after{margin-left:auto}",
			".ams-combined{width:100%;max-width:1040px;padding-top:8px}.ams-mode-row{display:flex;align-items:center;justify-content:space-between;gap:16px;margin:0 0 18px;padding:12px 14px;border:1px solid color-mix(in srgb,var(--ams-accent,#b19aff) 24%,var(--dsw-alias-border-l3,#ffffff1f));border-radius:12px;background:color-mix(in srgb,var(--ams-accent,#b19aff) 5%,var(--dsw-alias-bg-base,#1a191e))}.ams-mode-label{color:var(--dsw-alias-label-primary,#ededf0);font-size:13px;font-weight:600}.ams-shutter{appearance:none!important;-webkit-appearance:none!important;display:inline-flex!important;align-items:center!important;justify-content:flex-end!important;gap:10px!important;min-width:94px!important;height:38px!important;padding:0 10px 0 12px!important;border:1px solid var(--dsw-alias-border-l3,#ffffff1f)!important;border-radius:999px!important;background:var(--dsw-alias-bg-base,#1a191e)!important;color:var(--dsw-alias-label-caption,#9a98a3)!important;font:inherit!important;font-size:12px!important;font-weight:600!important;cursor:pointer!important;transition:border-color .16s ease,background .16s ease,color .16s ease!important}.ams-shutter:hover{border-color:color-mix(in srgb,var(--ams-accent,#b19aff) 58%,transparent)!important}.ams-shutter[data-on]{border-color:color-mix(in srgb,var(--ams-accent,#b19aff) 52%,transparent)!important;background:color-mix(in srgb,var(--ams-accent,#b19aff) 12%,var(--dsw-alias-bg-base,#1a191e))!important;color:var(--ams-accent,#b19aff)!important}.ams-shutter:focus-visible{outline:2px solid var(--ams-accent,#b19aff)!important;outline-offset:3px!important}.ams-shutter-track{position:relative;display:inline-flex;align-items:center;flex:none;width:32px;height:18px;padding:2px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-caption,#9a98a3) 34%,transparent);transition:background .16s ease}.ams-shutter[data-on] .ams-shutter-track{background:var(--ams-accent,#b19aff)}.ams-shutter-thumb{display:block;width:14px;height:14px;border-radius:50%;background:#fff;box-shadow:0 1px 3px #0005;transform:translateX(0);transition:transform .16s ease}.ams-shutter[data-on] .ams-shutter-thumb{transform:translateX(14px)}.ams-tab-panel[hidden]{display:none!important}.ams-orb-unavailable{max-width:68ch;padding:18px 0;color:var(--dsw-alias-label-caption,#9a98a3);font-size:13px;line-height:20px}",
			".ams-page ::selection{background:color-mix(in srgb,var(--ams-accent,#b19aff) 38%,transparent);color:var(--dsw-alias-label-primary,#ededf0)}.ams-page ::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--ams-accent,#b19aff) 38%,var(--dsw-alias-border-l3,#ffffff1f));border-radius:10px}",
			// Icons from the mascot's own vendored set, drawn as a single frame.
			".ams-ico:empty{display:none}.ams-ico{display:inline-flex;align-items:center;justify-content:center;flex:none;color:var(--dsw-alias-label-caption,#9a98a3);opacity:.95}.ams-ico svg{display:block;width:100%;height:100%}",
			".ams-card-head h3{display:flex;align-items:center;gap:10px}.ams-card-head h3 .ams-ico{color:var(--ams-accent,#b19aff)}",
			".ams-row .ams-label{display:flex;align-items:center;gap:8px}.ams-mode-label{display:inline-flex;align-items:center;gap:8px}.ams-mode-label .ams-ico{color:var(--ams-accent,#b19aff)}",
			"@media(max-width:760px){.ams-card-head{padding:18px 16px 12px}.ams-body{padding:0 16px 16px}.ams-stage-wide{height:280px}.ams-row{gap:10px}.ams-control{max-width:100%}}",
		].join("\n");

		function injectCss() {
			// Reuse the tag when the panel reloads softly: a stopped old sheet would
			// keep the previous icon and layout rules alive.
			var style = document.getElementById(CSS_ID);
			if (!style) {
				style = document.createElement("style");
				style.id = CSS_ID;
				document.head.appendChild(style);
			}
			style.textContent = CSS + "\n" + POLISH_CSS;
		}

		// The orb owns the left strip of the chat header. Reserve enough space for
		// the chosen mascot size plus a text gap, and park it at header.left + 8.
		// mascot takes that same place, so the layout does not move when the two
		// swap; the reservation is re-applied here because the orb half may be
		// off while the mascot is on.
		var anchorHeader = null;
		var anchorLeft = -1;
		var anchorTop = -1;

		function resolveHeader() {
			if (anchorHeader && anchorHeader.isConnected !== false) return anchorHeader;
			var corner = document.querySelector("[data-conversation-header-corner]");
			anchorHeader = corner && corner.closest ? corner.closest("header") : null;
			return anchorHeader;
		}

		function reposition() {
			if (!host || config.mode !== "mascot") return;
			var header = resolveHeader();
			if (!header) return;
			var size = mascotSize();
			var slotHeight = Math.max(140, size + 24) + "px";
			var slotLeft = Math.max(140, size + 48) + "px";
			if (header.style.minHeight !== slotHeight) header.style.minHeight = slotHeight;
			if (header.style.paddingLeft !== slotLeft) header.style.paddingLeft = slotLeft;
			var rect = header.getBoundingClientRect();
			if (rect.width < 2) return;
			var left = Math.round(rect.left + 8);
			var top = Math.round(rect.top + rect.height / 2 - size / 2);
			if (top < 0) top = 0;
			// Writes only on change: the loop runs every frame while the sidebar
			// slides, and a style write per frame would thrash the chat layout.
			if (left !== anchorLeft) {
				host.style.left = left + "px";
				anchorLeft = left;
			}
			if (top !== anchorTop) {
				host.style.top = top + "px";
				anchorTop = top;
			}
		}

		function resetGaze() {
			if (host) {
				host.style.setProperty("--ams-gaze-x", "0px");
				host.style.setProperty("--ams-gaze-y", "0px");
				host.style.setProperty("--ams-gaze-tilt", "0deg");
			}
			var svg = image && image.querySelector("svg");
			if (svg) {
				svg.style.setProperty("--ams-eye-x", "0px");
				svg.style.setProperty("--ams-eye-y", "0px");
			}
		}

		function gazeOffset(rect, clientX, clientY) {
			var nx = Math.max(-1, Math.min(1, (clientX - rect.left - rect.width / 2) / Math.max(1, rect.width * 1.25)));
			var ny = Math.max(-1, Math.min(1, (clientY - rect.top - rect.height / 2) / Math.max(1, rect.height * 1.25)));
			return {
				x: nx * Math.min(1.2, rect.width * 0.007),
				y: ny * Math.min(0.8, rect.height * 0.005),
			};
		}

		function trackPointer(event) {
			if (!config.trackCursor || !host || document.hidden || !event || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
				if (gazeResetTimer) { window.clearTimeout(gazeResetTimer); gazeResetTimer = 0; }
				resetGaze();
				return;
			}
			var rect = host.getBoundingClientRect();
			var dx = event.clientX - (rect.left + rect.width / 2);
			var dy = event.clientY - (rect.top + rect.height / 2);
			var distance = Math.sqrt(dx * dx + dy * dy);
			if (distance > 280) {
				if (gazeResetTimer) { window.clearTimeout(gazeResetTimer); gazeResetTimer = 0; }
				resetGaze();
				return;
			}
			var offset = gazeOffset(rect, event.clientX, event.clientY);
			var svg = image && image.querySelector("svg");
			if (svg) {
				svg.style.setProperty("--ams-eye-x", offset.x.toFixed(2) + "px");
				svg.style.setProperty("--ams-eye-y", offset.y.toFixed(2) + "px");
			}
			if (gazeResetTimer) window.clearTimeout(gazeResetTimer);
			gazeResetTimer = window.setTimeout(function () {
				gazeResetTimer = 0;
				resetGaze();
			}, 3000);
		}

		// Idle life: the eyes blink (baked into the SVG) and now and then take a
		// short glance of one or two pixels, then come back to the centre. The
		// resting state stays "looking straight ahead" — a glance is an event,
		// not an offset that slowly creeps away.
		var glanceNext = 0;
		var glanceHold = 0;

		function reducedMotion() {
			return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
		}

		// The glance is applied to the eye group *inside* the SVG, so these
		// numbers are view-box units, not screen pixels: the view box is 250
		// units wide while the header draws it at 112 px, so a "2 px" nudge here
		// would be under one real pixel. 4–7 units is 2–3 px in the header and
		// 3–5 px in the settings stage — a visible glance that comes right back.
		function glanceVector() {
			var angle = Math.random() * Math.PI * 2;
			var reach = 4.2 + Math.random() * 2.6;
			return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach * 0.7 };
		}

		function setEyeOffset(x, y) {
			var svg = image && image.querySelector("svg");
			if (!svg) return;
			svg.style.setProperty("--ams-eye-x", x.toFixed(2) + "px");
			svg.style.setProperty("--ams-eye-y", y.toFixed(2) + "px");
		}

		function stopGlance() {
			if (glanceNext) { window.clearTimeout(glanceNext); glanceNext = 0; }
			if (glanceHold) { window.clearTimeout(glanceHold); glanceHold = 0; }
		}

		function scheduleGlance() {
			if (glanceNext) window.clearTimeout(glanceNext);
			glanceNext = window.setTimeout(function () {
				glanceNext = 0;
				// The pointer owns the eyes while the cursor gaze is live.
				if (!host || !image || mood !== "idle" || gazeResetTimer) {
					syncGlance();
					return;
				}
				var step = glanceVector();
				setEyeOffset(step.x, step.y);
				if (glanceHold) window.clearTimeout(glanceHold);
				glanceHold = window.setTimeout(function () {
					glanceHold = 0;
					if (!gazeResetTimer) setEyeOffset(0, 0);
					scheduleGlance();
				}, 520 + Math.random() * 260);
			}, 6000 + Math.random() * 4000);
		}

		function syncGlance() {
			stopGlance();
			if (!host || config.mode !== "mascot" || !config.motion) return;
			if (mood !== "idle" || reducedMotion()) return;
			if (config.trackCursor && gazeResetTimer) return;
			scheduleGlance();
		}

		// The sidebar collapse/expand slides the header over ~200 ms, so a 400 ms
		// timer visibly trails it. Follow the header every frame instead.
		function startAnchor() {
			if (typeof window.requestAnimationFrame === "function") {
				var frame = 0;
				var loop = function () {
					frame = window.requestAnimationFrame(loop);
					reposition();
				};
				frame = window.requestAnimationFrame(loop);
				return function () { window.cancelAnimationFrame(frame); };
			}
			var timer = window.setInterval(reposition, 400);
			return function () { window.clearInterval(timer); };
		}

		function render() {
			if (!host) return;
			var on = config.mode === "mascot";
			var motionOn = config.motion && !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
			host.setAttribute("data-mood", mood);
			host.setAttribute("data-motion", motionOn ? "on" : "off");
			if (!motionOn) {
				host.style.setProperty("--ams-gaze-x", "0px");
				host.style.setProperty("--ams-gaze-y", "0px");
				host.style.setProperty("--ams-gaze-tilt", "0deg");
			}
			if (!config.trackCursor) {
				if (gazeResetTimer) { window.clearTimeout(gazeResetTimer); gazeResetTimer = 0; }
				resetGaze();
			}
			syncGlance();
			document.documentElement.classList.toggle("amadeus-mascot-on", on);
			host.style.width = mascotSize() + "px";
			host.style.height = mascotSize() + "px";
			host.style.display = on ? "flex" : "none";
			if (!on) return;
			reposition();
			ensureLayers();
			var hex = resolveColor();
			var effect = effectsFor(mood);
			renderRing(effect, hex);
			renderBadge(effect, hex);
			renderIcon(effect, hex);
			var expression = expressionFor(mood);
			var eyeHex = config.eyeColor || DEFAULTS.eyeColor;
			var key = config.shape + "|" + expression + "|" + hex + "|" + eyeHex + "|" + (motionOn ? "motion" : "still");
			if (key === shownKey) return;
			shownKey = key;
			loadSvg(config.shape, expression).then(function (svg) {
				if (key !== shownKey || !image) return;
				image.innerHTML = gazeSvg(svg, hex, eyeHex, motionOn, expression);
			}).catch(function () {
				shownKey = "";
			});
		}

		function ensureLayers() {
			if (!host) return;
			if (!ringLayer || ringLayer.parentNode !== host) {
				ringLayer = document.createElement("div");
				ringLayer.className = "ams-ring";
				host.appendChild(ringLayer);
			}
			if (!badgeLayer || badgeLayer.parentNode !== host) {
				badgeLayer = document.createElement("div");
				badgeLayer.className = "ams-badge";
				host.appendChild(badgeLayer);
				badgeRoot = null;
			}
			if (!iconLayer || iconLayer.parentNode !== host) {
				iconLayer = document.createElement("div");
				iconLayer.className = "ams-icon";
				host.appendChild(iconLayer);
			}
		}

		function mount() {
			var existing = document.getElementById(HOST_ID);
			if (existing) {
				host = existing;
				image = existing.querySelector(".ams-face");
				if (!image) {
					image = document.createElement("div");
					image.className = "ams-face";
					host.insertBefore(image, host.firstChild);
				}
				ensureLayers();
				render();
				return;
			}
			host = document.createElement("div");
			host.id = HOST_ID;
			image = document.createElement("div");
			image.className = "ams-face";
			host.appendChild(image);
			if (document.body) document.body.appendChild(host);
			ensureLayers();
			render();
		}

		function setMood(next) {
			lastActiveAt = Date.now();
			if (next === mood) return;
			mood = next;
			render();
		}

		// ---------------------------------------------------------------------
		// Session → mood
		// ---------------------------------------------------------------------

		function driveFromSession(ctx) {
			var uiSession = ctx && ctx.uiSession;
			var uiConversation = ctx && ctx.uiConversation;
			if (!uiSession || !uiSession.sessionStatus) return;

			var status = uiSession.sessionStatus;

			function readTrajectory() {
				try {
					if (!uiConversation || typeof uiConversation.binding !== "function") return null;
					var binding = uiSession.current && uiSession.current.value;
					var sessionId = (binding && binding.props && binding.props.sessionId) || (binding && binding.key);
					if (!sessionId) return null;
					var target = uiConversation.binding(sessionId).target("trajectory");
					if (!target || typeof target.getSnapshot !== "function") return null;
					return target.getSnapshot() || null;
				} catch (error) {
					return null;
				}
			}

			function applySnapshot(snapshot) {
				var running = false;
				var waiting = false;
				var completed = false;
				var failed = false;
				if (snapshot && typeof snapshot.forEach === "function") {
					snapshot.forEach(function (row) {
						if (!row) return;
						if (row.running === true) running = true;
						if (row.pendingInteraction !== undefined) waiting = true;
						if (row.completed === true) completed = true;
						if (row.failed === true || row.error || row.status === "error" || row.status === "failed") failed = true;
					});
				}
				var next = "idle";
				if (failed) {
					next = "error";
				} else if (running) {
					next = "thinking";
					var trajectory = readTrajectory();
					if (trajectory) {
						var calls = trajectory.runningCalls;
						if (calls && calls.length > 0) next = "tool";
						else if (trajectory.partial != null) next = "speaking";
					}
				} else if (waiting) {
					next = "wait";
				} else if (completed) {
					next = "done";
				}
				setMood(next);
			}

			if (typeof status.getSnapshot === "function") applySnapshot(status.getSnapshot());
			if (typeof status.subscribe === "function") status.subscribe(function () {
				applySnapshot(status.getSnapshot());
			});
		}

		function driveSleepy() {
			var timer = window.setInterval(function () {
				if (mood !== "idle") return;
				if (Date.now() - lastActiveAt > SLEEPY_AFTER_MS) setMood("sleepy");
			}, 30000);
			return function () { window.clearInterval(timer); };
		}

		// ---------------------------------------------------------------------
		// Settings section
		// ---------------------------------------------------------------------

		function options(list) {
			return list.map(function (item) {
				return jsx("option", { key: item[0], value: item[0], children: item[1] });
			});
		}

		function labelOf(list, id) {
			for (var i = 0; i < list.length; i++) if (list[i][0] === id) return list[i][1];
			return id;
		}

		function Row(props) {
			var icon = uiIconFor(props.label);
			return jsx("div", { className: props.wide ? "ams-row ams-row-wide" : "ams-row" },
				jsx("div", { className: "ams-text" },
					jsx("div", { className: "ams-label", children: [icon ? jsx(UiIcon, { key: "i", kind: icon, size: 15 }) : null, jsx("span", { key: "t", children: props.label })] }),
					props.hint ? jsx("div", { className: "ams-hint", children: props.hint }) : null),
				jsx("div", { className: "ams-control" }, props.children));
		}

		// Inline copies of the header overlays, so "Облик" shows what a state will
		// actually look like instead of describing it.
		function RingView(props) {
			var tag = props.kind === "none" ? null : ringTag(props.kind);
			react.useEffect(function () {
				if (tag) ensureLdrs(props.kind);
			}, [props.kind]);
			if (!tag) return null;
			var size = props.size || 120;
			return jsx(tag, {
				size: String(size),
				stroke: String(Math.max(2, Math.round(size / 26))),
				speed: "1.3",
				color: props.color,
			});
		}

		function BadgeView(props) {
			var tick = react.useState(0);
			var bump = tick[1];
			react.useEffect(function () {
				ensureSpinners();
				return subscribeSpinners(function () {
					bump(function (value) { return value + 1; });
				});
			}, []);

			var color = props.color;
			var Component = spinnerFor(props.kind);
			if (Component) {
				var size = props.size || 16;
				return jsx("span", { className: "ams-badge-inline", style: { color: color } },
					jsx("span", { className: "ams-spinner-viewport", style: { width: size, height: size } },
						jsx(Component, spinnerProps(props.kind, size, color))));
			}
			// Bundle still loading (or react-dom missing): the three legacy CSS
			// badges keep the preview honest for the ids that shipped before.
			if (props.kind === "clip") {
				return jsx("span", { className: "ams-badge-inline", style: { color: color } },
					jsx("span", { className: "ams-clip" }));
			}
			if (props.kind !== "pulse" && props.kind !== "dot") return null;
			var wrap = props.kind === "dot" ? "ams-dots" : "ams-pulse";
			var count = props.kind === "dot" ? 2 : 3;
			var dots = [];
			for (var i = 0; i < count; i++) dots.push(jsx("i", { key: i }));
			return jsx("span", { className: "ams-badge-inline", style: { color: color } },
				jsx("span", { className: wrap }, dots));
		}

		function IconView(props) {
			var ref = react.useRef(null);
			var size = props.size || 20;
			react.useEffect(function () {
				if (props.kind === "none") return undefined;
				var node = ref.current;
				if (!node) return undefined;
				var alive = true;
				var player = null;
				var wait = function () {
					if (!alive) return;
					if (!uaPlayer) {
						ensurePlayer();
						window.setTimeout(wait, 100);
						return;
					}
					uaPlayer.injectStyles(node);
					loadIconData(props.kind).then(function (data) {
						if (!alive || !node) return;
						try {
							player = uaPlayer.loadAnimation({ container: node, animationData: data, loop: true, autoplay: true });
						} catch (error) {}
					}).catch(function () {});
				};
				wait();
				return function () {
					alive = false;
					if (player) { try { player.destroy(); } catch (error) {} }
				};
			}, [props.kind]);
			if (props.kind === "none") return null;
			return jsx("span", {
				className: "ams-icon",
				ref: ref,
				"data-useanimations": "",
				style: { display: "block", width: size, height: size, color: props.color },
			});
		}

		// A static frame of the same artwork, for the settings chrome: the icon in
		// a row or a card title must not move while the user reads it.
		function UiIcon(props) {
			var ref = react.useRef(null);
			var size = props.size || 15;
			react.useEffect(function () {
				var kind = props.kind;
				if (!kind || kind === "none") return undefined;
				var node = ref.current;
				if (!node) return undefined;
				var alive = true, player = null;
				var draw = function () {
					if (!uaPlayer) { ensurePlayer(); window.setTimeout(draw, 100); return; }
					loadIconData(kind).then(function (data) {
						if (!alive || !node) return;
						try {
							uaPlayer.injectStyles(node);
							player = uaPlayer.loadAnimation({ container: node, animationData: data, loop: false, autoplay: false });
							player.goToAndStop(0);
						} catch (error) {}
					}).catch(function () {});
				};
				draw();
				return function () {
					alive = false;
					if (player) { try { player.destroy(); } catch (error) {} }
				};
			}, [props.kind]);
			return jsx("span", { className: "ams-ico", ref: ref, "data-useanimations": "", "aria-hidden": "true", style: { width: size + "px", height: size + "px" } });
		}

		// One table for cards, rows and labels: the icon follows what the text says.
		var UI_ICON_RULES = [
			[/маскот|персонаж|облик|форма/i, "smile"],
			[/цвет глаз|глаз/i, "aperture"],
			[/цвет|палитр|оттенок|фон/i, "droplet"],
			[/анимаци|движени|клип/i, "film"],
			[/курсор|мыш|взгляд/i, "mousePointer"],
			[/размер|ширин|высот/i, "maximize2"],
			[/положени|перетаск/i, "move"],
			[/слоёв|стиль|оформлени/i, "layers"],
			[/кольц/i, "circle"],
			[/бейдж|значок|нашивк/i, "award"],
			[/иконк/i, "star"],
			[/состояни|настроени|эмоци/i, "heart"],
			[/голос|озвучк|тембр/i, "volume"],
			[/микрофон|слуш/i, "microphone"],
			[/ответ|пузыр|субтитр/i, "messageCircle"],
			[/звук|динамик|громкост/i, "speaker"],
			[/прозрачн|насыщен/i, "droplet"],
			[/редуцирован|эффект/i, "zap"],
			[/сброс|вернуть/i, "refreshCcw"],
			[/удал|очист/i, "trash"],
			[/настро|параметр|опци/i, "settings"],
			[/провер|тест/i, "activity"],
		];
		function uiIconFor(text) {
			if (!text || typeof text !== "string") return "";
			for (var i = 0; i < UI_ICON_RULES.length; i++) if (UI_ICON_RULES[i][0].test(text)) return UI_ICON_RULES[i][1];
			return "";
		}


		// Badge, icon and ring can be dragged right here; the position is stored
		// as a fraction of the mascot size and applied to the header too.
		// The stage follows the state the user last touched, not the live agent
		// state: after three idle minutes the agent is "sleepy", and a preview
		// stuck on it looked empty while the row below showed a ring and a badge.
		// Badge, icon and ring can be dragged right here; the position is stored
		// as a fraction of the mascot size and applied to the header too.
		function Preview(props) {
			var state = react.useState("");
			var svgMarkup = state[0];
			var setSvgMarkup = state[1];
			var dragState = react.useState(null);
			var drag = dragState[0];
			var setDrag = dragState[1];
			var gazeTimer = react.useRef(0);
			var stageRef = react.useRef(null);
			var effect = props.effect || { ring: "none", badge: "none", icon: "none" };
			var color = props.color || resolveColor();
			var tone = toneFor(color);
			var stagePx = 180;

			react.useEffect(function () {
				var alive = true;
				loadSvg(props.shape, props.expression).then(function (svg) {
					if (alive) setSvgMarkup(gazeSvg(svg, props.color || resolveColor(), props.eyeColor || DEFAULTS.eyeColor, props.motion, props.expression));
				}).catch(function () {
					if (alive) setSvgMarkup("");
				});
				return function () { alive = false; };
			}, [props.shape, props.expression, props.color, props.eyeColor, props.motion]);
				react.useEffect(function () {
					return function () { if (gazeTimer.current) window.clearTimeout(gazeTimer.current); };
				}, []);
				react.useEffect(function () {
					if (props.trackCursor) return;
					if (gazeTimer.current) { window.clearTimeout(gazeTimer.current); gazeTimer.current = 0; }
					var face = stageRef.current && stageRef.current.querySelector(".ams-preview-face");
					if (!face) return;
					face.style.setProperty("--ams-gaze-x", "0px");
					face.style.setProperty("--ams-gaze-y", "0px");
					face.style.setProperty("--ams-gaze-tilt", "0deg");
					var svg = face.querySelector("svg");
					if (svg) { svg.style.setProperty("--ams-eye-x", "0px"); svg.style.setProperty("--ams-eye-y", "0px"); }
				}, [props.trackCursor]);

				// The stage is what the user actually stares at, so it lives the
				// same way the header does: a short glance every few seconds, and
				// the eyes back to centre — "idle looks straight ahead".
				react.useEffect(function () {
					if (!props.motion || props.trackCursor) return;
					if (props.mood && props.mood !== "idle") return;
					if (reducedMotion()) return;
					var alive = true;
					var next = 0;
					var hold = 0;
					var eyesOf = function () {
						var face = stageRef.current && stageRef.current.querySelector(".ams-preview-face");
						return face && face.querySelector("svg");
					};
					var look = function (x, y) {
						var svg = eyesOf();
						if (!svg) return;
						svg.style.setProperty("--ams-eye-x", x.toFixed(2) + "px");
						svg.style.setProperty("--ams-eye-y", y.toFixed(2) + "px");
					};
					var schedule = function () {
						if (!alive) return;
						next = window.setTimeout(function () {
							next = 0;
							if (!alive) return;
							var step = glanceVector();
							look(step.x, step.y);
							hold = window.setTimeout(function () {
								hold = 0;
								if (alive) look(0, 0);
								schedule();
							}, 520 + Math.random() * 260);
						}, 6000 + Math.random() * 4000);
					};
					schedule();
					return function () {
						alive = false;
						if (next) window.clearTimeout(next);
						if (hold) window.clearTimeout(hold);
					};
				}, [props.motion, props.trackCursor, props.mood, svgMarkup]);

			var offsetOf = function (slot) {
				if (drag && drag.slot === slot) return { x: drag.x, y: drag.y };
				var item = (props.offsets && props.offsets[slot]) || { x: 0, y: 0 };
				return { x: item.x || 0, y: item.y || 0 };
			};

			// Layer colour/opacity live in the config, not in the effect map; the
			// preview must show exactly what the header will draw.
			var fxOf = function (slot) {
				var item = (props.fx && props.fx[slot]) || { color: "", opacity: 1, size: 1 };
				return {
					color: item.color || color,
					opacity: item.opacity == null ? 1 : item.opacity,
					size: item.size == null ? 1 : item.size,
				};
			};

			var beginDrag = function (slot) {
				return function (event) {
					if (event && event.button != null && event.button !== 0) return;
					var base = offsetOf(slot);
					setDrag({ slot: slot, sx: event.clientX, sy: event.clientY, baseX: base.x, baseY: base.y, x: base.x, y: base.y });
					if (event && event.preventDefault) event.preventDefault();
					if (event && event.stopPropagation) event.stopPropagation();
					if (event.currentTarget && event.currentTarget.setPointerCapture && event.pointerId != null) {
						try { event.currentTarget.setPointerCapture(event.pointerId); } catch (error) {}
					}
				};
			};

			var moveDrag = function (event) {
				var face = event.currentTarget.querySelector(".ams-preview-face");
				if (face && props.trackCursor) {
					var rect = face.getBoundingClientRect();
					var offset = gazeOffset(rect, event.clientX, event.clientY);
					var svg = face.querySelector("svg");
					if (svg) {
						svg.style.setProperty("--ams-eye-x", offset.x.toFixed(2) + "px");
						svg.style.setProperty("--ams-eye-y", offset.y.toFixed(2) + "px");
					}
					if (gazeTimer.current) window.clearTimeout(gazeTimer.current);
					gazeTimer.current = window.setTimeout(function () {
						gazeTimer.current = 0;
						face.style.setProperty("--ams-gaze-x", "0px");
						face.style.setProperty("--ams-gaze-y", "0px");
						face.style.setProperty("--ams-gaze-tilt", "0deg");
						var stillSvg = face.querySelector("svg");
						if (stillSvg) { stillSvg.style.setProperty("--ams-eye-x", "0px"); stillSvg.style.setProperty("--ams-eye-y", "0px"); }
					}, 3000);
				}
				if (!drag) return;
				setDrag({
					slot: drag.slot,
					sx: drag.sx,
					sy: drag.sy,
					baseX: drag.baseX,
					baseY: drag.baseY,
					x: clampUnit(drag.baseX + (event.clientX - drag.sx) / stagePx),
					y: clampUnit(drag.baseY + (event.clientY - drag.sy) / stagePx),
				});
			};

			var endDrag = function () {
				if (!drag) return;
				if (props.onMove) props.onMove(drag.slot, drag.x, drag.y);
				setDrag(null);
			};

			var ringOffset = offsetOf("ring");
			var badgeOffset = offsetOf("badge");
			var iconOffset = offsetOf("icon");
			var ringInk = fxOf("ring");
			var badgeInk = fxOf("badge");
			var iconInk = fxOf("icon");

			return jsx("div", {
				className: "ams-stage ams-stage-wide",
				ref: stageRef,
				"data-tone": tone,
				style: { touchAction: "none", userSelect: "none" },
				onPointerMove: moveDrag,
				onPointerUp: endDrag,
				onPointerCancel: endDrag,
			},
				props.label ? jsx("span", { className: "ams-stage-tag", children: props.label }) : null,
				jsx("div", { className: "ams-stage-inner", "data-motion": props.motion ? "on" : "off" },
					effect.ring !== "none"
						? jsx("span", {
							className: "ams-stage-fx ams-drag",
							onPointerDown: beginDrag("ring"),
							style: {
								transform: "translate(-50%,-50%) translate(" + Math.round(ringOffset.x * stagePx) + "px," + Math.round(ringOffset.y * stagePx) + "px)",
								opacity: ringInk.opacity,
							},
						}, jsx(RingView, { kind: effect.ring, size: Math.round(stagePx * 1.2 * ringInk.size), color: ringInk.color }))
						: null,
					svgMarkup ? jsx("div", { className: "ams-preview-face", "data-mood": props.mood || "idle", dangerouslySetInnerHTML: { __html: svgMarkup } }) : jsx("div", { className: "ams-stage-empty", children: "Загрузка…" }),
					effect.badge !== "none"
						? jsx("span", {
							className: "ams-stage-badge ams-drag",
							onPointerDown: beginDrag("badge"),
							style: {
								transform: "translate(" + Math.round(badgeOffset.x * stagePx) + "px," + Math.round(badgeOffset.y * stagePx) + "px) scale(" + badgeInk.size + ")",
								opacity: badgeInk.opacity,
							},
						}, jsx(BadgeView, { kind: effect.badge, color: badgeInk.color }))
						: null,
					effect.icon !== "none"
						? jsx("span", {
							className: "ams-stage-icon ams-drag",
							onPointerDown: beginDrag("icon"),
							style: {
								transform: "translate(" + Math.round(iconOffset.x * stagePx) + "px," + Math.round(iconOffset.y * stagePx) + "px)",
								opacity: iconInk.opacity,
							},
						}, jsx(IconView, { kind: effect.icon, size: Math.max(12, Math.round(26 * iconInk.size)), color: iconInk.color }))
						: null));
		}

		// A 22-38px expression thumbnail: the same recoloured SVG as the big stage,
		// so the picker shows the mascot itself instead of an abstract label.
		function ExpressionIcon(props) {
			var state = react.useState("");
			var url = state[0];
			var setUrl = state[1];
			react.useEffect(function () {
				var alive = true;
				expressionUrl(props.shape, props.expression, props.color || resolveColor(), props.eyeColor || DEFAULTS.eyeColor).then(function (next) {
					if (alive) setUrl(next);
				}).catch(function () {
					if (alive) setUrl("");
				});
				return function () { alive = false; };
			}, [props.shape, props.expression, props.color, props.eyeColor]);
			return url ? jsx("img", { src: url, alt: "" }) : jsx("span", { className: "ams-cell-empty" });
		}

		function ExpressionPicker(props) {
			var open = react.useState(false);
			var isOpen = open[0];
			var setOpen = open[1];
			var effect = props.effect || { ring: "none", badge: "none" };
			var color = props.color || resolveColor();
			// The grid previews every expression with the state's own effect, so the
			// row reads as "this is how it will look in the header".
			var art = function (expression, plain) {
				return jsx("span", { className: "ams-cell-art" },
					!plain && effect.ring !== "none"
						? jsx("span", { className: "ams-cell-ring" }, jsx(RingView, { kind: effect.ring, size: 46, color: color }))
						: null,
					jsx(ExpressionIcon, { shape: props.shape, expression: expression, color: props.color, eyeColor: props.eyeColor }),
					plain ? null : jsx(IconView, { kind: effect.icon, size: 14, color: color }));
			};
			return jsx("div", { className: "ams-picker" },
				jsx("button", {
					type: "button",
					className: "ams-pick",
					title: props.label,
					onClick: function () { setOpen(!isOpen); },
				},
					art(props.value, true),
					jsx("span", { children: labelOf(EXPRESSIONS, props.value) }),
					jsx("span", { className: "ams-pick-caret", children: isOpen ? "▴" : "▾" })),
				isOpen
					? jsx("div", { className: "ams-grid" }, EXPRESSIONS.map(function (item) {
						var active = item[0] === props.value;
						return jsx("button", {
							key: item[0],
							type: "button",
							className: "ams-cell",
							title: item[1],
							"data-active": active ? "" : undefined,
							onClick: function () { props.onSelect(item[0]); setOpen(false); },
						},
							art(item[0]),
							jsx("span", { children: item[1] }));
					}))
					: null);
		}

		// A searchable grid instead of a <select>: 44 rings, 23 badges and 300
		// icons are unusable in a native dropdown. The panel expands inside the
		// row (the card clips overflow), previews render live, and long lists are
		// capped until the query narrows — 300 simultaneous Lotties would crawl.
		function FxPicker(props) {
			var open = react.useState(false);
			var isOpen = open[0];
			var setOpen = open[1];
			var queryState = react.useState("");
			var query = queryState[0];
			var setQuery = queryState[1];

			var needle = String(query || "").trim().toLowerCase();
			var filtered = needle
				? props.list.filter(function (item) {
					return item[0].toLowerCase().indexOf(needle) >= 0 || String(item[1]).toLowerCase().indexOf(needle) >= 0;
				})
				: props.list;
			var shown = filtered;

			var art = function (id, size) {
				if (id === "none") return jsx("span", { className: "ams-cell-empty", style: { width: size + "px", height: size + "px" } });
				return props.art(id, size);
			};

			return jsx("div", { className: "ams-picker ams-fx-picker", "data-open": isOpen ? "" : undefined },
				jsx("span", { className: "ams-fx-caption", children: props.label }),
				jsx("button", {
					type: "button",
					className: "ams-pick",
					title: props.label + (props.note ? " · " + props.note : "") + ": " + labelOf(props.list, props.value),
					"data-open": isOpen ? "" : undefined,
					onClick: function () { setOpen(!isOpen); if (!isOpen) setQuery(""); },
				},
					jsx("span", { className: "ams-cell-art" }, art(props.value, 22)),
					jsx("span", { className: "ams-pick-name", children: labelOf(props.list, props.value) }),
					jsx("span", { className: "ams-pick-caret", children: isOpen ? "▴" : "▾" })),
				isOpen
					? jsx("div", { className: "ams-pop" },
						jsx("input", {
							className: "ams-pop-search",
							type: "search",
							placeholder: props.search || "Поиск",
							value: query,
							onChange: function (event) { setQuery(event.target.value); },
						}),
						jsx("div", {
							className: "ams-pop-grid",
							style: { gridTemplateColumns: "repeat(" + (props.columns || 6) + ",minmax(0,1fr))" },
						},
							shown.map(function (item) {
								return jsx("button", {
									key: item[0],
									type: "button",
									className: "ams-opt",
									title: item[1],
									"data-active": item[0] === props.value ? "" : undefined,
									onClick: function () { props.onChange(item[0]); setOpen(false); },
								},
									props.lazy && item[0] !== "none"
										? jsx(LazyArt, null, art(item[0], 26))
										: jsx("span", { className: "ams-opt-art" }, art(item[0], 26)),
									jsx("span", { className: "ams-opt-label", children: item[1] }));
							})),
						filtered.length === 0
							? jsx("div", { className: "ams-hint", children: "Ничего не найдено" })
							: null)
					: null);
		}

		// The icon list is the whole package (300 entries): mounting 300 Lottie
		// players at once would stall the settings panel, so a cell starts its
		// preview only when it scrolls into view. Everything is still listed.
		function LazyArt(props) {
			var state = react.useState(false);
			var visible = state[0];
			var setVisible = state[1];
			var ref = react.useRef(null);
			react.useEffect(function () {
				if (visible) return undefined;
				var node = ref.current;
				if (!node || typeof window.IntersectionObserver !== "function") {
					setVisible(true);
					return undefined;
				}
				var observer = new window.IntersectionObserver(function (entries) {
					for (var i = 0; i < entries.length; i++) {
						if (entries[i].isIntersecting) {
							setVisible(true);
							observer.disconnect();
							return;
						}
					}
				}, { rootMargin: "80px" });
				observer.observe(node);
				return function () { observer.disconnect(); };
			}, [visible]);
			return jsx("span", { className: "ams-opt-art", ref: ref }, visible ? props.children : null);
		}

		// One mood = one folded row: the header shows what is chosen, the body opens
		// the expression grid and the three effect slots. Eight moods expanded at
		// once made the section scroll for several screens.
		function MoodRow(props) {
			var item = props.item;
			var key = item[0];
			var current = props.current;
			var effect = props.effect;
			var openState = react.useState(false);
			var open = openState[0];
			var setOpen = openState[1];
			var pick = function (next) {
				var patch = {};
				patch[key] = next;
				props.setPreviewMood(key);
				props.apply({}, patch);
			};
			var summary = [labelOf(EXPRESSIONS, current.map[key])];
			if (effect.ring !== "none") summary.push(labelOf(RINGS, effect.ring));
			if (effect.badge !== "none") summary.push(labelOf(BADGES, effect.badge));
			if (effect.icon !== "none") summary.push(labelOf(ICONS, effect.icon));
			return jsx("div", { className: "ams-mood" + (open ? " ams-mood-open" : "") },
				jsx("button", {
					type: "button",
					className: "ams-mood-head",
					"aria-expanded": open ? "true" : "false",
					onClick: function () { setOpen(!open); },
				},
					jsx("span", { className: "ams-mood-label", children: item[1] }),
					jsx("span", { className: "ams-mood-summary", children: summary.join(" · ") }),
					jsx("span", { className: "ams-mood-caret", "aria-hidden": "true", children: "▾" })),
				open
					? jsx("div", { className: "ams-mood-body" },
						jsx(ExpressionPicker, {
							value: current.map[key],
							shape: current.shape,
							color: current.color,
							eyeColor: current.eyeColor,
							effect: effect,
							label: item[1],
							onSelect: pick,
						}),
						jsx("div", { className: "ams-fx-row" },
							jsx(FxPicker, {
								label: "Кольцо", note: "ldrs", list: RINGS, value: effect.ring,
								columns: 6,
								art: function (id, size) {
									return jsx(RingView, { kind: id, size: size || 26, color: props.fxColorOf("ring") });
								},
								onChange: function (next) { props.setEffect(key, "ring", next); },
							}),
							jsx(FxPicker, {
								label: "Бейдж", note: "react-spinners", list: BADGES, value: effect.badge,
								columns: 6,
								art: function (id, size) {
									return jsx(BadgeView, { kind: id, color: props.fxColorOf("badge"), size: size || 26 });
								},
								onChange: function (next) { props.setEffect(key, "badge", next); },
							}),
							jsx(FxPicker, {
								label: "Иконка", note: "react-useanimations", list: ICONS, value: effect.icon,
								columns: 6, lazy: true,
								art: function (id, size) {
									return jsx(IconView, { kind: id, size: size || 24, color: props.fxColorOf("icon") });
								},
								onChange: function (next) { props.setEffect(key, "icon", next); },
							})))
					: null);
		}

		function MascotSection() {
			var orbPair = react.useState(function () { return window.__amadeusOrbSettingsComponent || null; });
			var OrbSettings = orbPair[0];
			var setOrbSettings = orbPair[1];
			var state = react.useState(config);
			var current = state[0];
			var setCurrent = state[1];
			var previewState = react.useState(mood);
			var previewMood = previewState[0];
			var setPreviewMood = previewState[1];

			react.useEffect(function () {
				return subscribe(setCurrent);
			}, []);

			react.useEffect(function () {
				var syncOrbSettings = function () {
					var component = window.__amadeusOrbSettingsComponent;
					if (component) setOrbSettings(function () { return component; });
				};
				window.addEventListener("amadeus-orb-settings-ready", syncOrbSettings);
				syncOrbSettings();
				return function () { window.removeEventListener("amadeus-orb-settings-ready", syncOrbSettings); };
			}, []);

			var apply = function (patch, mapPatch) {
				var next = update(Object.assign({}, patch, mapPatch ? { map: mapPatch } : {}));
				setCurrent(next);
			};

			var setEffect = function (moodKey, field, value) {
				var patch = {};
				patch[field] = value;
				setPreviewMood(moodKey);
				setCurrent(update({ effect: { mood: moodKey, patch: patch } }));
			};

			var applyOffset = function (slot, x, y) {
				setCurrent(update({ offset: { slot: slot, x: x, y: y } }));
			};

			var resetOffsets = function () {
				setCurrent(update({ offset: { slot: "all" } }));
			};

			// Colour and opacity are global per layer, so one patch touches every
			// state that shows that layer.
			var setFx = function (slot, patch) {
				setCurrent(update({ fx: Object.assign({ slot: slot }, patch) }));
			};

			var resetFx = function () {
				setCurrent(update({ fx: { slot: "all" } }));
			};

			var previewExpression = current.map[previewMood] || expressionFor(previewMood);
			var fxColor = current.color || resolveColor();
			var fxColorOf = function (slot) {
				var item = current.fx && current.fx[slot];
				return (item && item.color) || fxColor;
			};

			var mascotEnabled = current.mode === "mascot";
			return jsx("div", { className: "ams-combined" },
				jsx("div", { className: "ams-mode-row" }, [
					jsx("span", { className: "ams-mode-label", children: [jsx(UiIcon, { key: "i", kind: "smile", size: 14 }), jsx("span", { key: "t", children: "Маскот" })] }),
					jsx("button", {
						type: "button",
						className: "ams-shutter",
						role: "switch",
						"aria-label": "Маскот вместо орб-точек",
						"aria-checked": mascotEnabled,
						"data-on": mascotEnabled ? "" : undefined,
						onClick: function () { apply({ mode: mascotEnabled ? "dots" : "mascot" }); },
						children: [jsx("span", { key: "status", className: "ams-shutter-status", children: mascotEnabled ? "Вкл" : "Выкл" }), jsx("span", { key: "track", className: "ams-shutter-track", "aria-hidden": "true" }, jsx("span", { className: "ams-shutter-thumb" }))],
					})
				]),
				jsx("div", { id: "ams-appearance-panel", className: "ams-tab-panel", hidden: !mascotEnabled },
				jsx("div", { className: "ams-page" },
				jsx("div", { className: "ams-card" },
					jsx("div", { className: "ams-card-head" },
						jsx("h3", { children: [jsx(UiIcon, { key: "i", kind: "smile", size: 18 }), jsx("span", { key: "t", children: "Маскот" })] }),
						jsx("p", { children: "Персонаж отображается в шапке чата. Выражение меняется по состоянию агента." })),
					jsx("div", { className: "ams-body" },
						jsx(Preview, {
							shape: current.shape,
							expression: previewExpression,
							mood: previewMood,
							motion: current.motion && !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches),
							trackCursor: current.trackCursor,
							color: current.color,
							eyeColor: current.eyeColor,
							effect: current.effects[previewMood],
							offsets: current.offsets,
							fx: current.fx,
							onMove: applyOffset,
							label: "Превью: " + labelOf(MOODS, previewMood),
						}),
						jsx("div", { className: "ams-top" },
							jsx("div", null,
								jsx(Row, { label: "Форма" },
									jsx("select", {
										className: "ams-select",
										value: current.shape,
										onChange: function (event) { apply({ shape: event.target.value }); },
										children: options(SHAPES),
									})),
								jsx(Row, { label: "Цвет", hint: "«Авто» — акцентный цвет темы" },
									jsx("label", { className: "ams-check" },
										jsx("input", {
											type: "checkbox",
											checked: !current.color,
											onChange: function (event) {
												apply({ color: event.target.checked ? "" : resolveColor() });
											},
										}),
										"Авто"),
									current.color ? jsx("input", {
										type: "color",
										className: "ams-color",
										value: current.color,
										onChange: function (event) { apply({ color: event.target.value }); },
									}) : null),
								jsx(Row, { label: "Цвет глаз", hint: "Цвет светлых участков лица" },
									jsx("input", {
										type: "color",
										className: "ams-color",
										value: current.eyeColor,
										onChange: function (event) { apply({ eyeColor: event.target.value }); },
									})),
								jsx(Row, { label: "Анимация", hint: "Моргание встроено в SVG; здесь настраиваются движения по состоянию агента" },
									jsx("label", { className: "ams-check" },
										jsx("input", {
											type: "checkbox",
											checked: current.motion,
											onChange: function (event) { apply({ motion: event.target.checked }); },
										}),
										"Включена")),
								jsx(Row, { label: "Следить за курсором", hint: "Взгляд следует за движущимся курсором и возвращается вперёд через 3 секунды без движения" },
									jsx("label", { className: "ams-check" },
										jsx("input", {
											type: "checkbox",
											checked: current.trackCursor,
											onChange: function (event) { apply({ trackCursor: event.target.checked }); },
										}),
										"Включено")),
								jsx(Row, { label: "Размер" },
									jsx("div", { className: "ams-range" },
										jsx("input", {
											type: "range", min: 48, max: 132, step: 4,
											value: current.size,
											onChange: function (event) { apply({ size: Number(event.target.value) }); },
										}),
										jsx("span", { children: current.size + " px" }))),
								jsx(Row, { label: "Положение", hint: "Кольцо, бейдж и иконку можно перетаскивать прямо в превью по всему периметру" },
									jsx("button", { type: "button", className: "ams-btn", onClick: resetOffsets, children: "Сбросить" })),
							jsx(Row, { label: "Стиль слоёв", hint: "Кольцо, бейдж и иконка: свой цвет, размер и прозрачность. Пустой цвет наследует цвет маскота", wide: true },
								jsx("details", { className: "ams-details ams-details-plain" },
									jsx("summary", { children: "Цвет, размер и прозрачность" }),
								jsx("div", { className: "ams-fx-style" },
									FX_SLOTS.map(function (slot) {
										var item = current.fx[slot.id];
										var pct = Math.round(item.opacity * 100);
										var scalePct = Math.round(item.size * 100);
										return jsx("div", { className: "ams-fx-style-item", key: slot.id },
											jsx("span", { className: "ams-fx-style-name", title: slot.note, children: slot.name }),
											jsx("div", { className: "ams-fx-style-color" },
												jsx("label", { className: "ams-check" },
													jsx("input", {
														type: "checkbox",
														checked: !item.color,
														onChange: function (event) {
															setFx(slot.id, { color: event.target.checked ? "" : toHex(getComputedStyle(document.body).color) });
														},
													}),
													"Авто"),
												item.color ? jsx("input", {
													type: "color",
													className: "ams-color",
													value: item.color,
													onChange: function (event) { setFx(slot.id, { color: event.target.value }); },
												}) : null),
											jsx("label", { className: "ams-fx-scale" },
												jsx("span", { className: "ams-fx-mini", children: "размер" }),
												jsx("input", {
													type: "range",
													className: "ams-fx-range",
													min: 40, max: 220, step: 10,
													value: scalePct,
													onChange: function (event) { setFx(slot.id, { size: Number(event.target.value) / 100 }); },
												}),
												jsx("span", { className: "ams-fx-style-val", children: scalePct + "%" })),
											jsx("label", { className: "ams-fx-scale" },
												jsx("span", { className: "ams-fx-mini", children: "прозрачность" }),
												jsx("input", {
													type: "range",
													className: "ams-fx-range",
													min: 0, max: 100, step: 5,
													value: pct,
													onChange: function (event) { setFx(slot.id, { opacity: Number(event.target.value) / 100 }); },
												}),
												jsx("span", { className: "ams-fx-style-val", children: pct + "%" })));
									})),
								jsx("div", { className: "ams-fx-style-actions" },
									jsx("button", { type: "button", className: "ams-btn", onClick: resetFx, children: "Сбросить стиль" })))))),
						jsx("div", { className: "ams-hint", style: { padding: "4px 0 12px" }, children: "Выражение по состоянию — раскройте строку и выберите из 16 выражений. У каждого состояния свои кольцо, бейдж и иконка: 44 кольца, 23 бейджа, 300 анимированных иконок с поиском и превью." }),
						MOODS.map(function (item) {
							var key = item[0];
							return jsx(MoodRow, {
								key: key,
								item: item,
								current: current,
								effect: current.effects[key],
								setPreviewMood: setPreviewMood,
								apply: apply,
								setEffect: setEffect,
								fxColorOf: fxColorOf,
							});
						}))),
				jsx("div", { className: "ams-hint", children: "Настройки маскота сохраняются в этом браузере." }))),
				jsx("div", { id: "ams-dots-panel", className: "ams-tab-panel", hidden: mascotEnabled },
					OrbSettings ? jsx(OrbSettings, {}) : jsx("div", { className: "ams-orb-unavailable", role: "status", children: "Подключаю настройки Orb. Убедитесь, что плагин Orb включён." })
				)
			);
		}

		function registerSection(ctx) {
			if (!ctx || !ctx.slots) return;
			ctx.slots.inject("settings.section", function () {
				return ctx.slots.register({ name: "settings.section", id: "mascot", order: 92, label: function () { return "Маскот"; } }, MascotSection);
			});
		}

		// ---------------------------------------------------------------------
		// Plugin entry
		// ---------------------------------------------------------------------

		var inject = ["slots", "uiSession", "uiConversation"];

		function apply(ctx) {
			window.__amadeusMascotPluginActive = true;
			injectCss();
			registerSection(ctx);
			var motionPreference = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
			var onMotionPreference = function () { render(); };
			if (motionPreference) {
				if (motionPreference.addEventListener) motionPreference.addEventListener("change", onMotionPreference);
				else if (motionPreference.addListener) motionPreference.addListener(onMotionPreference);
			}
			var run = function () {
				mount();
				driveFromSession(ctx);
			};
			if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
			else run();

			var stopSleepy = driveSleepy();

			// The header is re-laid-out by the chat UI (and by the orb, which keeps
			// its own padding), so the mascot re-anchors every frame while the
			// sidebar animates.
			var stopAnchor = startAnchor();
			window.addEventListener("resize", reposition);
			window.addEventListener("pointermove", trackPointer, { passive: true });

			window.amadeusMascot = {
				set: function (next) { setMood(next); },
				update: function (patch) { return update(patch); },
				config: function () { return normalize(config); },
				anchor: function () { reposition(); },
				catalogs: function () { return { rings: RINGS, badges: BADGES, icons: ICONS }; },
				// Anchor diagnostics: the header rect the mascot follows vs where
				// the mascot actually sits (console: window.amadeusMascot.rects()).
				rects: function () {
					var header = resolveHeader();
					if (!header) return null;
					var rect = header.getBoundingClientRect();
					return {
						header: { left: Math.round(rect.left), top: Math.round(rect.top), width: Math.round(rect.width), height: Math.round(rect.height) },
						host: { left: host ? host.style.left : "", top: host ? host.style.top : "" },
					};
				},
			};

			ctx.effect(function () {
				return function () {
					stopSleepy();
					stopAnchor();
					stopGlance();
					window.removeEventListener("resize", reposition);
					window.removeEventListener("pointermove", trackPointer);
					if (motionPreference) {
						if (motionPreference.removeEventListener) motionPreference.removeEventListener("change", onMotionPreference);
						else if (motionPreference.removeListener) motionPreference.removeListener(onMotionPreference);
					}
					document.documentElement.classList.remove("amadeus-mascot-on");
					destroyIcon();
					if (badgeRoot) { try { badgeRoot.unmount(); } catch (error) {} badgeRoot = null; }
					var node = document.getElementById(HOST_ID);
					if (node && node.parentNode) node.parentNode.removeChild(node);
					host = null;
					image = null;
					iconLayer = null;
					delete window.amadeusMascot;
				};
			}, "amadeus-mascot: teardown");
		}

		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	},
});
