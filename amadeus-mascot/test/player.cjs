// Checks the generated Lottie player: the classic script must evaluate without
// a DOM and hand back a factory that returns the three entry points the client
// uses (imperative loadAnimation in the header, injectStyles for theming).
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const file = path.join(__dirname, "..", "assets", "vendor", "useanimations", "player.js");
const sandbox = {
  window: {},
  document: { head: { appendChild() {} }, createElement() { return { style: {}, setAttribute() {} }; } },
  console,
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(file, "utf8"), sandbox, { filename: "player.js" });

const factory = sandbox.window.__amadeusUseAnimations;
if (typeof factory !== "function") throw new Error("player did not expose window.__amadeusUseAnimations");

const api = factory({
  createElement: () => ({}),
  useEffect() {},
  useRef: () => ({ current: null }),
  useState: () => [null, () => {}],
  useSyncExternalStore: () => () => {},
});
for (const name of ["loadAnimation", "injectStyles", "UseAnimations"]) {
  if (!api || typeof api[name] !== "function") throw new Error(`player factory is missing ${name}`);
}

// Every icon JSON is what the player expects: animationData with layers.
for (const name of fs.readdirSync(path.join(__dirname, "..", "assets", "vendor", "useanimations", "animations"))) {
  const json = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "assets", "vendor", "useanimations", "animations", name), "utf8"));
  if (!json.animationData || !Array.isArray(json.animationData.layers) || !json.animationData.layers.length) {
    throw new Error(`${name} is not a lottie animation`);
  }
  if (!json.animationData.w || !json.animationData.h) throw new Error(`${name} has no viewport size`);
}

console.log("OK  lottie player evaluates headless and returns loadAnimation/injectStyles/UseAnimations");
