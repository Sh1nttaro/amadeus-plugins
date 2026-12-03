// Asset guard: every expression SVG must decode as a standalone SVG document.
// The data-URL path parses assets as strict XML, so duplicated attributes (the
// bloub dump ships `xmlns` twice) or bare `&` break the image with no visible
// error beyond a broken-image icon. Run: node test/assets.cjs
const { readdir, readFile } = require("node:fs/promises");
const path = require("node:path");

const TAG_RE = /<([A-Za-z][\w:.-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
const ATTR_RE = /([\w:.-]+)\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+)/g;
const BARE_AMP = /&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/;

const ROOT = path.join(__dirname, "..", "assets", "expressions");

(async () => {
	const files = (await readdir(ROOT)).filter((name) => name.endsWith(".svg")).sort();
	const failures = [];
	const shapes = new Set();
	const expressions = new Set();

	if (files.length !== 128) failures.push(`expected 128 svg, found ${files.length}`);

	for (const name of files) {
		const stem = name.slice(0, -4);
		const split = stem.lastIndexOf("-");
		shapes.add(stem.slice(0, split));
		expressions.add(stem.slice(split + 1));

		const svg = await readFile(path.join(ROOT, name), "utf8");
		if (!svg.startsWith("<svg ")) failures.push(`${name}: does not start with <svg`);

		for (const match of svg.matchAll(TAG_RE)) {
			const seen = new Set();
			for (const attr of match[2].matchAll(ATTR_RE)) {
				if (seen.has(attr[1])) failures.push(`${name}: repeated attribute ${attr[1]} on <${match[1]}>`);
				seen.add(attr[1]);
			}
		}

		if (BARE_AMP.test(svg)) failures.push(`${name}: bare & is not valid XML`);
		if ((svg.match(/xmlns=/g) || []).length !== 1) failures.push(`${name}: expected exactly one xmlns`);
		if (!svg.includes("#0a0a0c")) failures.push(`${name}: missing the recolourable ink colour`);
	}

	if (shapes.size !== 8) failures.push(`expected 8 shapes, found ${shapes.size}`);
	if (expressions.size !== 16) failures.push(`expected 16 expressions, found ${expressions.size}`);

	if (failures.length) {
		console.error(`assets: ${failures.length} problem(s)`);
		for (const line of failures.slice(0, 40)) console.error("  " + line);
		process.exitCode = 1;
	} else {
		console.log(`OK  ${files.length} svg parse clean: ${shapes.size} shapes x ${expressions.size} expressions`);
	}
})().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
