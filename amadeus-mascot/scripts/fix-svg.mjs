/**
 * One-shot repair for the expression assets: strips repeated attributes from
 * the start tags, which the bloub dump emits (`xmlns` twice on `<svg>`).
 * Idempotent — a clean asset is left untouched and not rewritten.
 *
 *   node scripts/fix-svg.mjs
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dedupeAttributes, duplicateAttributes, unescapedAmpersands } from "./svg-attributes.mjs";

const ASSET_ROOT = fileURLToPath(new URL("../assets/expressions/", import.meta.url));

const files = (await readdir(ASSET_ROOT)).filter((name) => name.endsWith(".svg")).sort();
let changed = 0;
const problems = [];

for (const name of files) {
	const file = ASSET_ROOT + name;
	const before = await readFile(file, "utf8");
	const duplicates = duplicateAttributes(before);
	if (!duplicates.length) continue;

	const after = dedupeAttributes(before);
	const left = duplicateAttributes(after);
	if (left.length) {
		problems.push(`${name}: still duplicated ${JSON.stringify(left)}`);
		continue;
	}
	await writeFile(file, after, "utf8");
	changed += 1;
}

const ampersands = [];
for (const name of files) {
	const bare = unescapedAmpersands(await readFile(ASSET_ROOT + name, "utf8"));
	if (bare.length) ampersands.push(`${name}: ${bare.length} bare &`);
}

console.log(`scanned ${files.length} svg, repaired ${changed}`);
if (problems.length) {
	console.error("unrepaired:");
	for (const line of problems) console.error("  " + line);
	process.exitCode = 1;
}
if (ampersands.length) {
	console.warn("bare ampersands (XML-invalid, report only):");
	for (const line of ampersands) console.warn("  " + line);
}
