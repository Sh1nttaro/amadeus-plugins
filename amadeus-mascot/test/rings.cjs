// Runs every generated ldrs bundle in a stub DOM: it must register exactly one
// custom element (named after the file), and that element must render its shadow
// tree on connect. The real animation needs a browser; this proves the module
// flattening did not break the base class or the register call.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const DIR = path.join(__dirname, "..", "assets", "vendor", "ldrs");

function makeEnv() {
  const registry = new Map();
  class Element {
    constructor() {
      this._shadow = {
        replaced: 0,
        replaceChildren() { this.replaced += 1; },
        querySelector() { return null; },
        querySelectorAll() { return []; },
      };
    }
    attachShadow() { return this._shadow; }
    getAttribute() { return null; }
    setAttribute() {}
    removeAttribute() {}
  }
  const ctx = {
    HTMLElement: Element,
    customElements: { define: (name, ctor) => registry.set(name, ctor), get: (name) => registry.get(name) },
    document: { createElement: () => ({ innerHTML: "", content: { cloneNode: () => ({}) } }) },
  };
  return { ctx, registry };
}

const files = fs.readdirSync(DIR).filter((file) => file.endsWith(".js")).sort();
let failed = 0;

for (const file of files) {
  const { ctx, registry } = makeEnv();
  try {
    vm.runInNewContext(fs.readFileSync(path.join(DIR, file), "utf8"), ctx, { filename: file });
    if (registry.size !== 1) throw new Error(`registered ${registry.size} elements, expected 1`);
    const [tag, Ctor] = [...registry.entries()][0];
    const expected = `l-${file.replace(/\.js$/, "")}`;
    if (tag !== expected) throw new Error(`registered <${tag}>, expected <${expected}>`);
    const element = new Ctor();
    element.connectedCallback();
    if (element._shadow.replaced !== 1) throw new Error(`shadow not rendered (replaceChildren x${element._shadow.replaced})`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${file}: ${error.message}`);
  }
}

if (failed) process.exitCode = 1;
console.log(`OK  ${files.length} ldrs bundles register one element each and render`);
