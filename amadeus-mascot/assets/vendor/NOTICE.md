# Vendored animation assets

Ставятся не в профиль, а копируются сюда из склада `~/Documents/amadeus-vendor/`
и раздаются host-половиной плагина по `/amadeus-mascot/vendor/…`.
Всё генерируется скриптами из `scripts/`: правки руками перезапишутся.

## ldrs/ (44 файла, ~203 КБ)

- Источник: `npm i ldrs@1.1.9` → `amadeus-vendor/node_modules/ldrs`
- Сборка: `scripts/build-vendor.mjs` (`amadeus-vendor/scripts/build-ready.mjs` — та же логика)
- Апстрим: https://github.com/GriffinJohnston/ldrs, лицензия **MIT**
- Формат: плоские classic-скрипты (IIFE), каждый регистрирует один custom element,
  поэтому подключаются через `<script src>` и не требуют сборки и `require`.
- Имя файла = id настройки = тег без префикса `l-`: `ring-2.js` → `<l-ring-2>`.
  Атрибуты: `size`, `stroke`, `speed`, `color`.
- Правило `test/rings.cjs`: каждый файл регистрирует ровно один элемент и рисует shadow-дерево.

## useanimations/ (300 JSON, ~813 КБ)

- Источник: `react-useanimations@3.1.1` → `amadeus-vendor/node_modules/react-useanimations/lib/*.mjs`
- Сборка: `scripts/build-vendor.mjs` (плюс `scripts/build-useanimations.mjs` для плеера)
- Апстрим: https://github.com/useAnimations/react-useanimations, лицензия **MIT**
- `player.js` — `index.mjs` после сборки: ESM-импорты срезаны, тело обёрнуто в
  фабрику `window.__amadeusUseAnimations(react)`, которая возвращает
  `{ loadAnimation, injectStyles, UseAnimations }`. Файл машинный, руками не править.
- `animations/*.json` — по одному файлу на иконку, `{ animationData, interaction }`.
- Цвет: плеер пишет `stroke="rgb(…)"`, а его же CSS-правило подменяет это на
  `var(--ua-stroke, currentColor)` — клиент красит контейнер через `color`.

## spinners/bundle.js (23 компонента, ~116 КБ)

- Источник: `react-spinners@0.17.1` → `amadeus-vendor/node_modules/react-spinners`
- Сборка: `scripts/build-spinners.mjs`
- Апстрим: https://github.com/davidhu2000/react-spinners, лицензия **MIT**
- Компоненты — CommonJS; бандл эмитит их дословно внутри реестра и резолвит
  `require("react")` из инстанса, переданного фабрике:
  `window.__amadeusSpinners(react)` → `{ PulseLoader, ClipLoader, … }`.
- В шапке бейдж рендерится в собственный React-root (`reactDom.createRoot`),
  в настройках — тем же компонентом через `BadgeView`; три старых CSS-бейджа
  (`pulse`, `dot`, `clip`) остаются как fallback, пока бандл грузится.
- Правило `test/spinners.cjs`: бандл отдаёт 23 компонента, и `BADGE_COMPONENTS`
  в `lib/client.js` не ссылается на отсутствующие.
