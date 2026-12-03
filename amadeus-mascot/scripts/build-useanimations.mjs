// Turns react-useanimations (ESM, 42 KB, its own Lottie player) into a classic
// script the mascot can fetch from the host route.
//
// Why a build step at all: the plugin client bundle is loaded through
// window.__ModuleLoader__ and can only require react / react-dom / jsx-runtime,
// so it cannot import the package. The player itself has no dependencies beyond
// React, which makes it the one library that converts cleanly: strip the two
// imports, wrap the body in a factory that receives React at runtime.
//
// Usage: node scripts/build-useanimations.mjs [path/to/index.mjs]
// Default source: $AMADEUS_VENDOR/node_modules/react-useanimations/index.mjs
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, "..", "assets", "vendor", "useanimations", "player.js");
const vendor = process.env.AMADEUS_VENDOR || "C:/Users/mmilyaev/Documents/amadeus-vendor";
const source = process.argv[2] || path.join(vendor, "node_modules/react-useanimations/index.mjs");

const HEADER = `/* react-useanimations 3.1.1 - MIT - https://github.com/useAnimations/react-useanimations
   Adapted for amadeus-mascot: ESM imports stripped, exports replaced by a factory
   on window.__amadeusUseAnimations. Regenerate with scripts/build-useanimations.mjs;
   do not edit by hand. */
(function () {
	"use strict";
	var factory = function (react) {
		var jsx = react.createElement;
		var useEffect = react.useEffect;
		var useRef = react.useRef;
		var useState = react.useState;
		var useSyncExternalStore = react.useSyncExternalStore;
`;

const FOOTER = `
		return { loadAnimation: loadAnimation, injectStyles: injectStyles, UseAnimations: UseAnimations };
	};
	window.__amadeusUseAnimations = factory;
})();
`;

function strip(text, pattern, label) {
	const next = text.replace(pattern, "");
	if (next === text) throw new Error(`could not strip ${label} — package layout changed?`);
	return next;
}

let body = await readFile(source, "utf8");

body = strip(body, /^['"]use client['"];\s*/m, "the 'use client' directive");
body = strip(body, /^import \{[^}]*\} from "react";\s*/m, "the react import");
body = strip(body, /^import \{[^}]*\} from "react\/jsx-runtime";\s*/m, "the jsx-runtime import");
body = strip(body, /^export \{[^}]*\};\s*$/m, "the export list");

if (/^\s*(import|export)\s/m.test(body)) throw new Error("leftover ESM syntax in the converted body");
if (!/const loadAnimation = /.test(body)) throw new Error("loadAnimation was not found in the package");

await mkdir(path.dirname(OUT), { recursive: true });
await writeFile(OUT, HEADER + body.trimEnd() + "\n" + FOOTER, "utf8");

const bytes = Buffer.byteLength(await readFile(OUT, "utf8"));
console.log(`OK  ${path.relative(process.cwd(), OUT)}  ${Math.round(bytes / 1024)} KB`);
