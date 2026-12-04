/**
 * amadeus-mascot, node half.
 *
 * Serves the expression SVGs from assets/expressions over the DSH web server so
 * the browser half stays small: no 2 MB of SVG has to be inlined into the client
 * bundle. The client applies the colour and caches the result itself.
 *
 * Route shape:
 *   GET /amadeus-mascot/expression/<shape>/<expression>.svg
 *   GET /amadeus-mascot/catalog
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { RING_FILES, ICON_FILES } from "./vendor.mjs";

const ASSET_ROOT = fileURLToPath(new URL("../assets/expressions/", import.meta.url));
const VENDOR_ROOT = fileURLToPath(new URL("../assets/vendor/", import.meta.url));

// Whitelisted vendored files and their content types. The map is explicit so a
// request can never walk out of assets/vendor.
const VENDOR_FILES = new Map([
	...RING_FILES.map((name) => [`ldrs/${name}.js`, "text/javascript; charset=utf-8"]),
	["useanimations/player.js", "text/javascript; charset=utf-8"],
	["spinners/bundle.js", "text/javascript; charset=utf-8"],
	...ICON_FILES.map((name) => [`useanimations/animations/${name}.json`, "application/json; charset=utf-8"]),
]);

const SHAPES = ["cercle", "galet", "squircle", "capsule", "triangle", "hexagone", "nuage", "goutte"];
const EXPRESSIONS = [
	"neutre", "attentif", "surpris", "excite", "heureux", "hilare", "colere", "triste",
	"effraye", "mefiant", "confus", "curieux", "fier", "timide", "blase", "somnolent",
];

export const name = "amadeus-mascot";
export const inject = ["webServer"];

const EXPRESSION_PATH = /^\/amadeus-mascot\/expression\/([a-z]+)\/([a-z]+)\.svg$/;

function sendJson(response, status, body) {
	const text = JSON.stringify(body);
	response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
	response.end(text);
}

async function handler(request, response) {
	const pathname = String(request.url || "").split("?")[0];
	if (request.method !== "GET") return sendJson(response, 405, { error: "method not allowed" });

	if (pathname === "/amadeus-mascot/catalog") {
		return sendJson(response, 200, { shapes: SHAPES, expressions: EXPRESSIONS });
	}

	if (pathname.startsWith("/amadeus-mascot/vendor/")) {
		const name = pathname.slice("/amadeus-mascot/vendor/".length);
		if (!VENDOR_FILES.has(name)) return sendJson(response, 404, { error: "unknown vendor file" });
		try {
			const body = await readFile(VENDOR_ROOT + name);
			response.writeHead(200, {
				"content-type": VENDOR_FILES.get(name),
				"cache-control": "public, max-age=31536000, immutable",
				"content-length": body.length,
			});
			response.end(body);
		} catch {
			return sendJson(response, 404, { error: "missing vendor file" });
		}
		return;
	}

	const match = EXPRESSION_PATH.exec(pathname);
	if (!match) return sendJson(response, 404, { error: "not found" });

	// Whitelist, not sanitising: the names come from fixed lists, so a request
	// can never walk out of the asset directory.
	const shape = match[1];
	const expression = match[2];
	if (!SHAPES.includes(shape) || !EXPRESSIONS.includes(expression)) {
		return sendJson(response, 404, { error: "unknown expression" });
	}

	try {
		const svg = await readFile(`${ASSET_ROOT}${shape}-${expression}.svg`);
		response.writeHead(200, {
			"content-type": "image/svg+xml; charset=utf-8",
			"cache-control": "no-cache",
			"content-length": svg.length,
		});
		response.end(svg);
	} catch {
		return sendJson(response, 404, { error: "missing asset" });
	}
}

export function apply(ctx) {
	ctx.effect(
		() => ctx.webServer.register({ kind: "prefix", path: "/amadeus-mascot", handler }),
		"amadeus-mascot: expression routes",
	);
}
