// Bundles react-spinners (23 components) into one classic script the mascot can
// fetch from the host route.
//
// Why a bundle: the client plugin can only require react, and the package is a
// tree of CommonJS modules. Each file already uses `require`/`exports`, so the
// wrapper below is a 30-line CommonJS loader rather than a source transform:
// every module is emitted verbatim inside a function, and "react" is resolved
// from the React instance passed to the factory at runtime.
//
// Usage: node scripts/build-spinners.mjs [--vendor <dir>]
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, "..");
const args = process.argv.slice(2);
const vendorFlag = args.indexOf("--vendor");
const VENDOR = vendorFlag >= 0 ? args[vendorFlag + 1] : (process.env.AMADEUS_VENDOR || "C:/Users/mmilyaev/Documents/amadeus-vendor");
const SRC = path.join(VENDOR, "node_modules/react-spinners");
const OUT = path.join(ROOT, "assets/vendor/spinners/bundle.js");

const componentFiles = (await readdir(SRC)).filter((file) => /Loader\.js$/.test(file));
const helperFiles = (await readdir(path.join(SRC, "helpers"))).filter((file) => file.endsWith(".js"));

const ids = ["index", ...componentFiles.map((file) => file.replace(/\.js$/, "")), ...helperFiles.map((file) => `helpers/${file.replace(/\.js$/, "")}`)];

const body = [];
for (const id of ids) {
	const file = path.join(SRC, `${id}.js`);
	const code = await readFile(file, "utf8");
	body.push(`\tdefs[${JSON.stringify(id)}] = function (exports, require, module) {\n${code}\n\t};`);
}

const script = `/* react-spinners 0.17.1 - MIT - https://github.com/davidhu2000/react-spinners
   Bundled for amadeus-mascot as a CommonJS registry: window.__amadeusSpinners(react)
   returns every loader component. Regenerate with scripts/build-spinners.mjs. */
(function () {
	"use strict";
	window.__amadeusSpinners = function (react) {
		var defs = {};
		var cache = {};
		var reactModule = react;
		function resolve(dir, rel) {
			if (rel.charAt(0) !== ".") return rel;
			var parts = (dir ? dir + "/" : "") + rel;
			var out = [];
			var segments = parts.split("/");
			for (var i = 0; i < segments.length; i++) {
				var part = segments[i];
				if (!part || part === ".") continue;
				if (part === "..") out.pop();
				else out.push(part);
			}
			return out.join("/");
		}
		function requireModule(id) {
			if (id === "react") return reactModule;
			if (Object.prototype.hasOwnProperty.call(cache, id)) return cache[id];
			var module = { exports: {} };
			cache[id] = module.exports;
			var dir = id.lastIndexOf("/") > 0 ? id.slice(0, id.lastIndexOf("/")) : "";
			defs[id](module.exports, function (rel) { return requireModule(resolve(dir, rel)); }, module);
			return module.exports;
		}
${body.join("\n")}
		return requireModule("index");
	};
})();
`;

new vm.Script(script, { filename: "bundle.js" });
await mkdir(path.dirname(OUT), { recursive: true });
await writeFile(OUT, script, "utf8");
console.log(`OK  assets/vendor/spinners/bundle.js  ${Math.round(Buffer.byteLength(script) / 1024)} KB  (${componentFiles.length} components)`);
