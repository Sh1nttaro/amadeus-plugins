// Builds every vendored asset the mascot can offer: all 44 ldrs loaders and all
// 300 react-useanimations icons.
//
// Why a build step: ldrs ships ES modules that import a shared base class, and
// the plugin's client bundle is a classic script with no module graph, so each
// loader is flattened into one self-contained IIFE. Everything else is copying:
// the icons are plain Lottie JSON with no React.
//
// Usage:
//   node scripts/build-vendor.mjs [--vendor <dir>] [--no-client]
// The catalogs block inside lib/client.js is regenerated too, so the settings
// lists can never drift from the files on disk.
import { readFile, writeFile, mkdir, readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, "..");
const args = process.argv.slice(2);
const vendorFlag = args.indexOf("--vendor");
const VENDOR = vendorFlag >= 0 ? args[vendorFlag + 1] : (process.env.AMADEUS_VENDOR || "C:/Users/mmilyaev/Documents/amadeus-vendor");
const NM = path.join(VENDOR, "node_modules");
const LDRS = path.join(NM, "ldrs/dist");
const UA = path.join(NM, "react-useanimations");
const SPINNERS = path.join(NM, "react-spinners");

const kebab = (name) => name.replace(/[A-Z]/g, (c, index) => `${index ? "-" : ""}${c.toLowerCase()}`);
const words = (id) => id.split("-").map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part)).join(" ");

// Russian names for the loaders and icons that shipped before the full set, so
// existing configs keep reading naturally; everything else uses its package name.
const RING_RU = {
	ring: "Кольцо", "dot-pulse": "Пульс", "dot-wave": "Волна", grid: "Сетка",
	pulsar: "Пульсар", trio: "Трио", "line-spinner": "Линия", "dot-stream": "Поток",
};

const ICON_RU = {
	volume: "Звук", microphone: "Микрофон", micOff: "Микрофон выкл", activity: "Активность",
	checkCircle: "Готово", alertTriangle: "Внимание", loading: "Загрузка",
	refresh: "Обновление", settings: "Настройки", playPause: "Пауза",
	alertCircle: "Внимание", alertOctagon: "Стоп", info: "Инфо", error: "Ошибка",
	check: "Галочка", checkmark: "Галочка", checkBox: "Чекбокс", xSquare: "Закрыть", xOctagon: "Закрыть",
	loading2: "Загрузка 2", loading3: "Загрузка 3", loading4: "Загрузка 4", refresh2: "Обновление 2", refreshCcw: "Обновление 3",
	settings2: "Настройки 2", tool: "Инструмент", terminal: "Терминал", code: "Код", command: "Команда",
	cpu: "Процессор", database: "База", server: "Сервер", hardDrive: "Диск", layers: "Слои",
	gitBranch: "Ветка", gitCommit: "Коммит", gitMerge: "Слияние", gitPullRequest: "PR", github: "GitHub", gitlab: "GitLab",
	cloud: "Облако", cloudOff: "Облако выкл", cloudRain: "Дождь", cloudSnow: "Снег", cloudLightning: "Гроза", cloudDrizzle: "Морось",
	file: "Файл", fileText: "Текст", filePlus: "Файл +", fileMinus: "Файл −", folder: "Папка", folderPlus: "Папка +",
	archive: "Архив", box: "Коробка", package: "Пакет", clipboard: "Буфер", copy: "Копировать", save: "Сохранить",
	download: "Скачать", download2: "Скачать 2", downloadCloud: "Скачать из облака", upload: "Загрузить", uploadCloud: "Загрузить в облако",
	lock: "Замок", key: "Ключ", shield: "Щит", shieldOff: "Щит выкл",
	searchToX: "Поиск", filter: "Фильтр", zoomIn: "Увеличить", zoomOut: "Уменьшить", crosshair: "Прицел",
	trash: "Корзина", trash2: "Корзина 2", delete: "Удалить", edit: "Редактировать", edit2: "Редактировать 2", edit3: "Редактировать 3",
	link: "Ссылка", link2: "Ссылка 2", externalLink: "Внешняя ссылка", paperclip: "Скрепка", share: "Поделиться", send: "Отправить",
	mail: "Почта", inbox: "Входящие", messageCircle: "Сообщение", messageSquare: "Сообщение", notification: "Уведомление",
	phone: "Телефон", phoneCall: "Звонок", phoneOff: "Телефон выкл", voicemail: "Голосовая почта",
	clock: "Часы", calendar: "Календарь", watch: "Часы",
	camera: "Камера", cameraOff: "Камера выкл", video: "Видео", videoOff: "Видео выкл", film: "Фильм", image: "Картинка",
	music: "Музыка", headphones: "Наушники", speaker: "Динамик", microphone2: "Микрофон 2",
	playPauseCircle: "Пауза", stopCircle: "Стоп", fastForward: "Вперёд", rewind: "Назад",
	skipBack: "Предыдущий", skipForward: "Следующий", repeat: "Повтор", shuffle: "Перемешать", radio: "Радио",
	heart: "Сердце", star: "Звезда", award: "Награда", gift: "Подарок", bookmark: "Закладка", flag: "Флаг",
	home: "Дом", map: "Карта", mapPin: "Метка", navigation: "Навигация", globe: "Глобус", anchor: "Якорь",
	user: "Пользователь", users: "Пользователи", userPlus: "Добавить", userMinus: "Убрать", userCheck: "Проверен", userX: "Удалить",
	smile: "Улыбка", meh: "Нейтрально", frown: "Грусть", sun: "Солнце", sunrise: "Рассвет", sunset: "Закат", moon: "Луна",
	zap: "Молния", zapOff: "Молния выкл", power: "Питание", toggle: "Переключатель", wifi: "Wi-Fi", wifiOff: "Wi-Fi выкл",
	bluetooth: "Bluetooth", battery: "Батарея", batteryCharging: "Зарядка", monitor: "Монитор", smartphone: "Смартфон", tablet: "Планшет", tv: "ТВ", printer: "Принтер",
	moreHorizontal: "Ещё", moreVertical: "Ещё", menu: "Меню", sidebar: "Панель", layout: "Макет", grid: "Сетка", list: "Список",
	plusCircle: "Плюс", minusCircle: "Минус", minus: "Минус", divide: "Деление", percent: "Процент", dollarSign: "Доллар", creditCard: "Карта",
	shoppingCart: "Корзина", shoppingBag: "Сумка", briefcase: "Портфель", coffee: "Кофе", umbrella: "Зонт", thermometer: "Термометр",
	trendingUp: "Рост", trendingDown: "Падение", barChart: "График", pieChart: "Диаграмма", table: "Таблица", columns: "Колонки",
	thumbUp: "Лайк", thumbsDown: "Дизлайк", help: "Помощь", lifeBuoy: "Спасение", compass: "Компас",
	visibility: "Показать", visibility2: "Показать 2", visibility3: "Показать 3", mousePointer: "Курсор", move: "Переместить", target: "Цель",
	slack: "Slack", figma: "Figma", framer: "Framer", trello: "Trello", codepen: "CodePen", codesandbox: "CodeSandbox",
	chrome: "Chrome", twitter: "Twitter", twitterX: "X", telegram: "Telegram", discord: "Discord", youtube: "YouTube",
	instagram: "Instagram", facebook: "Facebook", linkedin: "LinkedIn", dribbble: "Dribbble", behance: "Behance", twitch: "Twitch",
	airplay: "AirPlay", cast: "Трансляция", rss: "RSS", atSign: "Собака", scissors: "Ножницы", penTool: "Перо",
	type: "Текст", bold: "Жирный", italic: "Курсив", underline: "Подчёркнутый", alignLeft: "По левому краю", alignCenter: "По центру", alignRight: "По правому краю",
	crop: "Обрезка", maximize2: "Развернуть", minimize2: "Свернуть", maximizeMinimize2: "Размер",
	disc: "Диск", droplet: "Капля", hexagon: "Шестиугольник", square: "Квадрат", circle: "Круг", triangle: "Треугольник",
	infinity: "Бесконечность", hash: "Решётка", aperture: "Диафрагма", explore: "Компас", navigation2: "Навигация 2",
	arrowDown: "Вниз", arrowUp: "Вверх", arrowLeft: "Влево", arrowRight: "Вправо",
	chevronDown: "Шеврон вниз", chevronUp: "Шеврон вверх", chevronLeft: "Шеврон влево", chevronRight: "Шеврон вправо",
	trash: "Корзина", logIn: "Вход", logOut: "Выход", tag: "Метка", book: "Книга", bookOpen: "Книга открыта",
};

const BADGE_RU = { pulse: "Пульс", dot: "Точки", clip: "Клип" };

// ---------------------------------------------------------------------------
// ldrs: ESM -> one classic script per loader
// ---------------------------------------------------------------------------

function resolveId(fromId, spec) {
	return path.posix.normalize(path.posix.join(path.posix.dirname(fromId), spec));
}

function moduleCode(id, raw) {
	let code = raw.replace(/^\/\/# sourceMappingURL=.*$/m, "");
	code = code.replace(/import\s+(\w+)\s+from\s*"([^"]+)";/g, (_, name, spec) => {
		return `var ${name} = __require(${JSON.stringify(resolveId(id, spec))});`;
	});
	code = code.replace(/import\s*"([^"]+)";/g, (_, spec) => `__require(${JSON.stringify(resolveId(id, spec))});`);
	const exported = code.match(/export\s*\{\s*(\w+)\s+as\s+default\s*\};?/);
	if (!exported) throw new Error(`unexpected export shape in ${id}`);
	code = code.replace(/export\s*\{[^}]*\};?/, "");
	if (/^\s*(import|export)\s/m.test(code)) throw new Error(`leftover ESM syntax in ${id}`);
	return `defs[${JSON.stringify(id)}] = function (__require) {\n${code}\nreturn ${exported[1]};\n};`;
}

const BASE_LIBS = ["lib/LdrsBaseElement.js", "lib/scaleD.js"];

async function flattenRing(name) {
	const entry = `elements/${name}.js`;
	const source = await readFile(path.join(LDRS, entry), "utf8");
	// The tag is authoritative: `ring2` registers <l-ring-2>, so inventing it
	// from the file name would break exactly the digit-named loaders.
	const tagMatch = source.match(/register:\s*\(\w+\s*=\s*"([^"]+)"\)/);
	if (!tagMatch) throw new Error(`no default tag in ldrs loader ${name}`);
	const tag = tagMatch[1];
	const parts = [moduleCode(entry, source)];
	for (const lib of BASE_LIBS) {
		const file = path.join(LDRS, lib);
		try {
			await stat(file);
		} catch {
			continue;
		}
		parts.push(moduleCode(lib, await readFile(file, "utf8")));
	}
	const code = `/* ldrs ${name} - MIT - https://github.com/GriffinJohnston/ldrs - registers <${tag}> */
(() => {
	var defs = {};
	var cache = {};
	function __resolve(dir, rel) {
		if (rel.charAt(0) !== ".") return rel;
		var parts = (dir + "/" + rel).split("/");
		var out = [];
		for (var i = 0; i < parts.length; i++) {
			var part = parts[i];
			if (!part || part === ".") continue;
			if (part === "..") out.pop();
			else out.push(part);
		}
		return out.join("/");
	}
	function __require(id) {
		if (id in cache) return cache[id];
		var dir = id.slice(0, id.lastIndexOf("/"));
		cache[id] = defs[id](function (rel) { return __require(__resolve(dir, rel)); });
		return cache[id];
	}
${parts.join("\n")}
	__require(${JSON.stringify(entry)}).register();
})();
`;
	// Classic script, no imports: a syntax error here would break the loader
	// silently in the browser, so fail the build instead.
	new vm.Script(code, { filename: `${tag}.js` });
	return { id: tag.replace(/^l-/, ""), code };
}

// ---------------------------------------------------------------------------
// react-spinners: catalogue only (the components are bundled by build-spinners)
// ---------------------------------------------------------------------------

async function spinnerIds() {
	const files = (await readdir(SPINNERS)).filter((file) => /Loader\.js$/.test(file));
	return files.map((file) => {
		const component = file.replace(/\.js$/, "");
		return { component, id: kebab(component.replace(/Loader$/, "")) };
	}).sort((a, b) => a.id.localeCompare(b.id));
}

// ---------------------------------------------------------------------------
// react-useanimations: every icon as plain Lottie JSON
// ---------------------------------------------------------------------------

async function iconIds() {
	const files = (await readdir(path.join(UA, "lib"))).filter((file) => file.endsWith(".mjs"));
	return files.map((file) => file.replace(/\.mjs$/, "")).sort((a, b) => a.localeCompare(b));
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

const outRings = path.join(ROOT, "assets/vendor/ldrs");
const outIcons = path.join(ROOT, "assets/vendor/useanimations/animations");

await rm(outRings, { recursive: true, force: true });
await mkdir(outRings, { recursive: true });
await rm(outIcons, { recursive: true, force: true });
await mkdir(outIcons, { recursive: true });

const ringNames = (await readdir(path.join(LDRS, "elements"))).filter((file) => file.endsWith(".js")).map((file) => file.replace(/\.js$/, ""));
const ringBuilds = [];
for (const name of ringNames) ringBuilds.push(await flattenRing(name));
ringBuilds.sort((a, b) => a.id.localeCompare(b.id));
for (const ring of ringBuilds) {
	await writeFile(path.join(outRings, `${ring.id}.js`), ring.code, "utf8");
}
const ringIds = ringBuilds.map((ring) => ring.id);

const icons = await iconIds();
for (const name of icons) {
	const mod = await import(pathToFileURL(path.join(UA, "lib", `${name}.mjs`)).href);
	if (!mod.default || !mod.default.animationData) throw new Error(`${name}.mjs is not an animation module`);
	await writeFile(path.join(outIcons, `${name}.json`), JSON.stringify(mod.default), "utf8");
}

const spinners = await spinnerIds();

// lib/vendor.mjs: the single list the host route whitelists from.
const vendorModule = `// GENERATED by scripts/build-vendor.mjs — do not edit.
//
// Every vendored asset the plugin can serve. The host route whitelists exactly
// these names and the tests compare them with what the client offers.

// ldrs 1.1.9 loaders, one classic script each (assets/vendor/ldrs/<id>.js).
export const RING_FILES = ${JSON.stringify(ringIds, null, "\t").replace(/\n/g, "\n")};

// react-useanimations 3.1.1 icons, plain Lottie JSON
// (assets/vendor/useanimations/animations/<id>.json).
export const ICON_FILES = ${JSON.stringify(icons, null, "\t")};
`;
await writeFile(path.join(ROOT, "lib/vendor.mjs"), vendorModule, "utf8");

// lib/client.js: the catalog block, so the settings offer exactly the files.
const ringList = ringIds.map((id) => `\t\t\t["${id}", ${JSON.stringify(RING_RU[id] || words(id))}],`).join("\n");
const badgeList = spinners
	.map((item) => `\t\t\t["${item.id}", ${JSON.stringify(BADGE_RU[item.id] || words(item.id))}],`).join("\n");
const badgeMap = spinners.map((item) => `\t\t\t"${item.id}": "${item.component}",`).join("\n");
const iconList = icons.map((id) => `\t\t\t["${id}", ${JSON.stringify(ICON_RU[id] || id)}],`).join("\n");

const catalogBlock = `\t\tvar RINGS = [
\t\t\t["none", "Нет"],
${ringList}
\t\t];
\t\tvar BADGES = [
\t\t\t["none", "Нет"],
${badgeList}
\t\t];
\t\tvar BADGE_COMPONENTS = {
${badgeMap}
\t\t};
\t\tvar ICONS = [
\t\t\t["none", "Нет"],
${iconList}
\t\t];
`;

if (!args.includes("--no-client")) {
	const clientFile = path.join(ROOT, "lib/client.js");
	const text = await readFile(clientFile, "utf8");
	const START = "// >>> generated: catalogs";
	const END = "// <<< generated: catalogs";
	const start = text.indexOf(START);
	const end = text.indexOf(END);
	if (start < 0 || end < 0 || end < start) throw new Error("catalogs markers are missing from lib/client.js");
	const head = text.slice(0, start + START.length);
	const tail = text.slice(end);
	await writeFile(clientFile, `${head}\n${catalogBlock}\t\t${tail}`, "utf8");
}

console.log(`rings   ${ringIds.length} files`);
console.log(`icons   ${icons.length} files`);
console.log(`badges  ${spinners.length} components (bundled separately)`);
console.log(`vendor  lib/vendor.mjs`);
