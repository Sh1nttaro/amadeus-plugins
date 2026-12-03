/**
 * Duplicate-attribute helpers for the expression SVGs.
 *
 * `<img src="data:image/svg+xml,...">` is parsed as strict XML, not as HTML, so
 * a repeated attribute on a start tag (the bloub dump carries `xmlns` twice on
 * the root `<svg>`) makes the whole image fail to decode. HTML tolerates it,
 * which is why a string-level check never noticed.
 */

// A start tag, quote-aware so that `>` inside an attribute value cannot end it.
export const TAG_RE = /<([A-Za-z][\w:.-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
export const ATTR_RE = /([\w:.-]+)\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+)/g;

/** Attribute names repeated on the same start tag, per tag. */
export function duplicateAttributes(svg) {
	const report = [];
	for (const match of svg.matchAll(TAG_RE)) {
		const name = match[1];
		const seen = new Set();
		const duplicates = [];
		for (const attr of match[2].matchAll(ATTR_RE)) {
			if (seen.has(attr[1])) duplicates.push(attr[1]);
			else seen.add(attr[1]);
		}
		if (duplicates.length) report.push({ tag: name, duplicates });
	}
	return report;
}

/** Drop every repeated attribute, keeping the first occurrence. */
export function dedupeAttributes(svg) {
	return svg.replace(TAG_RE, (whole, name, attrs) => {
		const seen = new Set();
		const next = attrs.replace(ATTR_RE, (attr, key) => {
			if (seen.has(key)) return "";
			seen.add(key);
			return attr;
		});
		return `<${name}${next}>`;
	});
}

/** Bare `&` that XML would reject inside text or attribute values. */
export function unescapedAmpersands(svg) {
	const BARE = /&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/g;
	return svg.match(BARE) || [];
}
