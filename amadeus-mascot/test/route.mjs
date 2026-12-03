// Route test for amadeus-mascot host half: checks that the registered web
// handler serves a real asset, rejects unknown names and cannot be walked
// outside the asset directory.
import { apply } from "../lib/index.js";

let captured = null;

apply({
	effect(fn) { fn(); },
	webServer: {
		register(options) { captured = options; return () => {}; },
	},
});

if (!captured || captured.kind !== "prefix" || captured.path !== "/amadeus-mascot") {
	throw new Error("route was not registered as /amadeus-mascot prefix");
}

function call(url, method = "GET") {
	return new Promise((resolve) => {
		const res = {
			status: 0,
			headers: {},
			body: "",
			writeHead(status, headers) { this.status = status; this.headers = headers || {}; },
			end(body) { this.body = body || ""; resolve(this); },
		};
		Promise.resolve(captured.handler({ method, url }, res)).catch((error) => {
			error.message = `handler threw: ${error.message}`;
			resolve({ status: 0, headers: {}, body: "", error });
		});
	});
}

const ok = await call("/amadeus-mascot/expression/cercle/attentif.svg");
if (ok.error) throw ok.error;
if (ok.status !== 200) throw new Error(`expected 200, got ${ok.status}`);
if (!String(ok.body).includes("<svg")) throw new Error("served body is not svg");
if (String(ok.headers["content-type"]).indexOf("image/svg+xml") !== 0) throw new Error("bad content type");

const missing = await call("/amadeus-mascot/expression/cercle/nope.svg");
if (missing.status !== 404) throw new Error(`unknown expression must be 404, got ${missing.status}`);

const traversal = await call("/amadeus-mascot/expression/../../package/nope.svg");
if (traversal.status !== 404) throw new Error(`traversal must be 404, got ${traversal.status}`);

const post = await call("/amadeus-mascot/expression/cercle/attentif.svg", "POST");
if (post.status !== 405) throw new Error(`POST must be 405, got ${post.status}`);

const catalog = await call("/amadeus-mascot/catalog");
const parsed = JSON.parse(catalog.body);
if (parsed.shapes.length !== 8 || parsed.expressions.length !== 16) {
	throw new Error(`catalog shape mismatch: ${parsed.shapes.length}x${parsed.expressions.length}`);
}

// Vendored ldrs bundles live under the same prefix but behind a whitelist, so
// they can be immutable-cached and still cannot be walked out of.
const vendor = await call("/amadeus-mascot/vendor/ldrs/ring.js");
if (vendor.error) throw vendor.error;
if (vendor.status !== 200) throw new Error(`vendor ring must be 200, got ${vendor.status}`);
if (!String(vendor.body).includes("l-ring")) throw new Error("vendor body is not the ldrs ring bundle");
if (String(vendor.headers["content-type"]).indexOf("text/javascript") !== 0) throw new Error("bad vendor content type");
if (!String(vendor.headers["cache-control"]).includes("immutable")) throw new Error("vendor must be immutable-cached");

const vendorMiss = await call("/amadeus-mascot/vendor/ldrs/nope.js");
if (vendorMiss.status !== 404) throw new Error(`unknown vendor file must be 404, got ${vendorMiss.status}`);

const vendorTraversal = await call("/amadeus-mascot/vendor/../../package.json");
if (vendorTraversal.status !== 404) throw new Error(`vendor traversal must be 404, got ${vendorTraversal.status}`);

// Every ring offered in the settings must have a bundle behind it, and every
// Lottie icon must resolve through the vendored player.
const { RING_FILES, ICON_FILES } = await import("../lib/vendor.mjs");
for (const name of RING_FILES) {
	const res = await call(`/amadeus-mascot/vendor/ldrs/${name}.js`);
	if (res.status !== 200) throw new Error(`ring bundle missing for ${name}: ${res.status}`);
}

const player = await call("/amadeus-mascot/vendor/useanimations/player.js");
if (player.status !== 200) throw new Error(`lottie player must be 200, got ${player.status}`);
if (!String(player.body).includes("__amadeusUseAnimations")) throw new Error("lottie player has no factory export");

const spinners = await call("/amadeus-mascot/vendor/spinners/bundle.js");
if (spinners.status !== 200) throw new Error(`spinner bundle must be 200, got ${spinners.status}`);
if (!String(spinners.body).includes("__amadeusSpinners")) throw new Error("spinner bundle has no factory export");
if (String(spinners.headers["content-type"]).indexOf("text/javascript") !== 0) throw new Error("bad spinner content type");

for (const name of ICON_FILES) {
	const res = await call(`/amadeus-mascot/vendor/useanimations/animations/${name}.json`);
	if (res.status !== 200) throw new Error(`icon json missing for ${name}: ${res.status}`);
	if (String(res.headers["content-type"]).indexOf("application/json") !== 0) {
		throw new Error(`icon ${name} served as ${res.headers["content-type"]}`);
	}
	const parsedIcon = JSON.parse(res.body);
	if (!parsedIcon.animationData || !Array.isArray(parsedIcon.animationData.layers)) {
		throw new Error(`icon ${name} is not a lottie animation`);
	}
}

console.log(`OK  route serves svg, 404s unknown/traversal, 405s POST, catalog 8x16, ${RING_FILES.length} rings + player + ${ICON_FILES.length} icons + spinners`);
