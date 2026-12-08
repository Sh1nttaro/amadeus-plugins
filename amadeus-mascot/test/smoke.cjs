// Smoke test for amadeus-mascot: loads lib/client.js under a stub browser,
// runs apply(), and checks that the host, the CSS and the debug API appear.
// It cannot prove the mascot looks right — only that the module wiring, the
// settings registration and the session→mood path do not throw.
const path = require("node:path");

// Deliberately carries the duplicated `xmlns` that the bloub dump emits: the
// client must collapse it, or the data URL is not decodable as XML.
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="10" xmlns="http://www.w3.org/2000/svg"><path fill="#0a0a0c" d="M0 0"/></svg>';

function makeElement(tag) {
  const node = {
    tagName: tag,
    children: [],
    style: {
      setProperty(name, value) { this[name] = String(value); },
    },
    dataset: {},
    textContent: "",
    src: "",
    classList: { toggle() {}, remove() {}, add() {} },
    attributes: {},
    html: "",
    // The mascot writes the SVG through innerHTML and then steers the eyes via
    // `querySelector("svg")` custom properties; both need stubs to exist.
    querySelector(selector) {
      if (selector !== "svg") return null;
      if (!this.__svg) this.__svg = makeElement("svg");
      return this.__svg;
    },
    appendChild(child) { this.children.push(child); child.parentNode = this; return child; },
    removeChild(child) { this.children = this.children.filter((c) => c !== child); return child; },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    getAttribute(name) { return name in this.attributes ? this.attributes[name] : null; },
  };
  Object.defineProperty(node, "firstChild", { get: () => node.children[0] || null });
  Object.defineProperty(node, "innerHTML", {
    get: () => node.html,
    set(value) {
      node.html = String(value);
      node.__svg = null;
      node.children = [];
    },
  });
  return node;
}

function makeDocument() {
  const nodes = new Map();
  const head = makeElement("head");
  const body = makeElement("body");
  const documentElement = makeElement("html");
  documentElement.classList = { toggle() {}, remove() {}, add() {} };
  // The chat header the mascot anchors to: the orb parks itself at left + 8.
  const header = {
    style: {},
    getBoundingClientRect: () => ({ left: 100, top: 0, width: 800, height: 140 }),
  };
  return {
    readyState: "complete",
    head,
    body,
    documentElement,
    header,
    createElement: makeElement,
    getElementById(id) { return nodes.get(id) || null; },
    querySelector(selector) {
      return selector === "[data-conversation-header-corner]" ? { closest: () => header } : null;
    },
    addEventListener() {},
    __nodes: nodes,
    __register(node) { nodes.set(node.id, node); return node; },
  };
}

const document = makeDocument();
for (const parent of [document.body, document.head]) {
  const originalAppend = parent.appendChild.bind(parent);
  parent.appendChild = (child) => {
    if (child.id) document.__register(child);
    return originalAppend(child);
  };
}

const listeners = [];
const window = {
  localStorage: {
    store: {},
    getItem(key) { return key in this.store ? this.store[key] : null; },
    setItem(key, value) { this.store[key] = value; },
  },
  fetch: async () => ({ ok: true, text: async () => SVG }),
  setInterval: () => 1,
  clearInterval: () => {},
  // The header now schedules a glance timer; the stub must expose timers or
  // the first mood change throws before reaching the assertions.
  setTimeout: () => 0,
  clearTimeout: () => {},
  addEventListener() {},
};

let registration = null;
window.__ModuleLoader__ = { load(next) { registration = next; } };

const react = {
  createElement(type, props, ...children) {
    return { type, props: props || {}, children };
  },
  useState(initial) {
    return [initial, () => {}];
  },
  useEffect() {},
  useRef(value) {
    return { current: value };
  },
  useMemo(fn) {
    return fn();
  },
  Fragment: "fragment",
};

// The header badge layer renders real react-spinners components through a
// dedicated root; the stub records what was rendered so the test can assert it.
const reactRoots = [];
const reactDom = {
  createRoot(node) {
    const root = {
      node,
      renders: [],
      render(tree) { this.renders.push(tree); },
      unmount() { this.unmounted = true; },
    };
    reactRoots.push(root);
    return root;
  },
};

const registrations = [];
const disposers = [];
const context = {
  slots: {
    inject(name, factory) { factory(); },
    register(config, component) {
      registrations.push({ config, component });
      return { name: config && config.name };
    },
  },
  // cordis keeps the returned disposer until unload; it must not run now.
  effect(fn) { disposers.push(fn()); },
  uiSession: {
    sessionStatus: {
      getSnapshot() { return new Map([["row", { running: true }]]); },
      subscribe() {},
    },
    current: { value: { props: { sessionId: "s1" } } },
  },
  uiConversation: {
    binding() { return { target: () => ({ getSnapshot: () => ({ runningCalls: [{ id: 1 }], partial: "x" }) }) }; },
  },
};

global.window = window;
global.document = document;
global.getComputedStyle = () => ({
  getPropertyValue: () => " #ededf0",
  color: "rgb(237, 237, 240)",
});
global.fetch = window.fetch;

require(path.join(__dirname, "..", "lib", "client.js"));

if (!registration || registration.id !== "amadeus-mascot") {
  throw new Error("client did not register the amadeus-mascot module");
}

const exportsObject = registration.factory((name) => {
  if (name === "react") return react;
  if (name === "react-dom") return reactDom;
  throw new Error(`unexpected require: ${name}`);
});

if (typeof exportsObject.apply !== "function") throw new Error("apply is missing");
if (!Array.isArray(exportsObject.inject)) throw new Error("inject is missing");

exportsObject.apply(context);

const host = document.getElementById("amadeus-mascot-host");
if (!host) throw new Error("header host was not mounted");
if (!document.getElementById("amadeus-mascot-css")) throw new Error("styles were not injected");
if (!window.amadeusMascot) throw new Error("debug API was not exposed");
if (host.style.display !== "none") throw new Error(`dots mode must hide the mascot, got ${host.style.display}`);

window.amadeusMascot.set("tool");
if (host.style.display !== "none") throw new Error("mood change must not force the mascot on in dots mode");

const section = registrations.find((row) => row.config && row.config.name === "settings.section");
if (!section || typeof section.component !== "function") throw new Error("settings section was not registered");
const tree = section.component();
if (!tree || tree.type !== "div") throw new Error("settings section did not render a tree");

(async () => {
  window.amadeusMascot.update({ mode: "mascot", color: "#ff0000" });
  if (host.style.display !== "flex") throw new Error(`mascot mode must show the host, got ${host.style.display}`);
  if (!document.documentElement.classList) throw new Error("documentElement.classList missing");

  await new Promise((resolve) => setImmediate(resolve));
  // The face is a div that receives the SVG markup directly, so the mascot can
  // steer the eyes through CSS custom properties on the inner <svg>.
  const face = host.children.find((node) => node.className === "ams-face");
  const markup = face ? String(face.innerHTML || "") : "";
  if (!markup.includes("<svg")) throw new Error("expression image was not rendered");
  if (markup.includes("#0a0a0c")) {
    throw new Error("body colour was not replaced");
  }
  if ((markup.match(/xmlns=/g) || []).length !== 1) {
    throw new Error("duplicate xmlns was not collapsed before the face markup");
  }
  if (!markup.includes("--ams-eye-x")) throw new Error("gaze scaffolding did not reach the face");
  // Orb slot: left = header.left + 8, vertically centred in the header strip.
  if (host.style.left !== "108px") throw new Error(`mascot must take the orb slot, got left ${host.style.left}`);
  if (host.style.top !== "21px") throw new Error(`mascot must be centred in the header, got top ${host.style.top}`);
  if (document.header.style.paddingLeft !== "147px") throw new Error(`header strip was not reserved, got ${document.header.style.paddingLeft}`);
  if (document.header.style.minHeight !== "140px") throw new Error(`header strip height was not reserved, got ${document.header.style.minHeight}`);

  window.amadeusMascot.update({ size: 400 });
  // The size setting clamps to the header strip (132) and the host renders at
  // 88% of it, so the reservation keeps a text gap.
  if (host.style.width !== "116px") throw new Error(`size must clamp to the header strip, got ${host.style.width}`);

  // Effects: "tool" now carries a grid ring, and the ring is a real ldrs custom
  // element that upgrades once the vendored script lands.
  const ringLayer = host.children.find((node) => node.className === "ams-ring");
  const badgeLayer = host.children.find((node) => node.className === "ams-badge");
  if (!ringLayer || !badgeLayer) throw new Error("effect layers were not mounted into the host");
  const ringTag = ringLayer.children[0] && ringLayer.children[0].tagName;
  if (ringTag !== "l-grid") throw new Error(`tool state must draw an l-grid ring, got ${ringTag}`);
  if (badgeLayer.style.display !== "none") throw new Error("tool state must not show a badge");

  // Overrides are per state: patching idle must not touch tool.
  const patched = window.amadeusMascot.update({ effect: { mood: "idle", patch: { ring: "trio", badge: "clip", icon: "Bad!" } } });
  if (patched.effects.idle.ring !== "trio" || patched.effects.tool.ring !== "grid") {
    throw new Error("effect override leaked into another state");
  }
  if (patched.effects.idle.icon !== "none") throw new Error("icon names must be sanitised");
  window.amadeusMascot.set("idle");
  if (ringLayer.children[0].tagName !== "l-trio") throw new Error("idle ring override was ignored");
  if (badgeLayer.style.display === "none" || badgeLayer.children[0].className !== "ams-clip") {
    throw new Error("idle badge override was ignored");
  }

  // Dragging a layer stores a fraction of the mascot size; the header applies
  // it with the current size (132 here) and clamps runaway values.
  const moved = window.amadeusMascot.update({ offset: { slot: "badge", x: 0.5, y: -0.5 } });
  if (moved.offsets.badge.x !== 0.5 || moved.offsets.badge.y !== -0.5) {
    throw new Error(`badge offset was not stored: ${JSON.stringify(moved.offsets.badge)}`);
  }
  if (badgeLayer.style.transform !== "translate(58px,-58px) scale(1)") {
    throw new Error(`badge layer did not move, got ${badgeLayer.style.transform}`);
  }
  const clampedOffset = window.amadeusMascot.update({ offset: { slot: "ring", x: 9, y: -9 } });
  if (clampedOffset.offsets.ring.x !== 2 || clampedOffset.offsets.ring.y !== -2) {
    throw new Error(`offsets must clamp to 2, got ${JSON.stringify(clampedOffset.offsets.ring)}`);
  }
  // Free perimeter: a layer may be pushed far past the mascot itself.
  const far = window.amadeusMascot.update({ offset: { slot: "icon", x: -1.5, y: 1.5 } });
  if (far.offsets.icon.x !== -1.5 || far.offsets.icon.y !== 1.5) {
    throw new Error(`perimeter offsets must be kept, got ${JSON.stringify(far.offsets.icon)}`);
  }
  window.amadeusMascot.update({ offset: { slot: "all" } });
  if (window.amadeusMascot.config().offsets.badge.x !== 0) {
    throw new Error("reset must clear every layer offset");
  }

  // Layer style: colour and opacity are global per project slot and reach the
  // real ldrs element and the badge chip.
  if (window.amadeusMascot.config().fx.ring.opacity !== 1 || window.amadeusMascot.config().fx.ring.color !== "") {
    throw new Error("layers must start with inherited colour and full opacity");
  }
  window.amadeusMascot.update({ fx: { slot: "ring", color: "#ff8800", opacity: 0.35 } });
  if (ringLayer.style.opacity !== "0.35") throw new Error(`ring opacity was not applied, got ${ringLayer.style.opacity}`);
  if (!ringLayer.children[0] || ringLayer.children[0].getAttribute("color") !== "#ff8800") {
    throw new Error("ring colour was not passed to the ldrs element");
  }
  window.amadeusMascot.update({ fx: { slot: "badge", color: "#22ccff", opacity: 0.5 } });
  if (badgeLayer.style.opacity !== "0.5" || badgeLayer.style.color !== "#22ccff") {
    throw new Error(`badge style was not applied: ${badgeLayer.style.opacity} ${badgeLayer.style.color}`);
  }
  const storedFx = JSON.parse(window.localStorage.store["amadeus-mascot.v1"]).fx;
  if (storedFx.badge.opacity !== 0.5 || storedFx.badge.color !== "#22ccff") {
    throw new Error(`layer style was not persisted: ${JSON.stringify(storedFx.badge)}`);
  }
  const rejected = window.amadeusMascot.update({ fx: { slot: "ring", color: "orange" } });
  if (rejected.fx.ring.color !== "") throw new Error("non-hex layer colours must fall back to inherit");

  // Per-layer size: ring px, badge scale and icon px are independent.
  window.amadeusMascot.update({ fx: { slot: "ring", size: 2.2 } });
  if (!ringLayer.children[0] || ringLayer.children[0].getAttribute("size") !== "306") {
    throw new Error(`ring size was not applied: ${ringLayer.children[0] && ringLayer.children[0].getAttribute("size")}`);
  }
  window.amadeusMascot.update({ fx: { slot: "badge", size: 0.4 } });
  if (badgeLayer.style.transform !== "translate(0px,0px) scale(0.4)") {
    throw new Error(`badge scale was not applied: ${badgeLayer.style.transform}`);
  }
  window.amadeusMascot.update({ fx: { slot: "icon", size: 2.2 } });
  const iconFx = host.children.find((node) => node.className === "ams-icon");
  if (!iconFx || iconFx.style.width !== "44px") throw new Error(`icon size was not applied: ${iconFx && iconFx.style.width}`);
  const oversized = window.amadeusMascot.update({ fx: { slot: "ring", size: 9 } });
  if (oversized.fx.ring.size !== 2.2) throw new Error(`layer size must clamp to 2.2, got ${oversized.fx.ring.size}`);

  window.amadeusMascot.update({ fx: { slot: "all" } });
  if (window.amadeusMascot.config().fx.ring.opacity !== 1 || window.amadeusMascot.config().fx.badge.color !== "") {
    throw new Error("reset must clear every layer style");
  }
  if (window.amadeusMascot.config().fx.ring.size !== 1 || window.amadeusMascot.config().fx.icon.size !== 1) {
    throw new Error("reset must clear every layer size");
  }

  // The client's ring list must not drift from the servable bundles.
  const { RING_FILES, ICON_FILES } = await import("../lib/vendor.mjs");
  for (const name of RING_FILES) {
    const next = window.amadeusMascot.update({ effect: { mood: "idle", patch: { ring: name } } });
    if (next.effects.idle.ring !== name) throw new Error(`client does not offer ring ${name}`);
  }
  for (const name of ICON_FILES) {
    const next = window.amadeusMascot.update({ effect: { mood: "idle", patch: { icon: name } } });
    if (next.effects.idle.icon !== name) throw new Error(`client does not offer icon ${name}`);
  }

  // An icon state mounts the icon slot and pulls the vendored player in once.
  const iconLayer = host.children.find((node) => node.className === "ams-icon");
  if (!iconLayer) throw new Error("icon layer was not mounted into the host");
  if (iconLayer.style.display !== "block") throw new Error(`icon state must show the layer, got ${iconLayer.style.display}`);
  const scripts = document.head.children.filter((node) => node.tagName === "script");
  if (!scripts.some((node) => String(node.src).includes("useanimations/player.js"))) {
    throw new Error("icon state did not request the vendored player");
  }
  if (scripts.filter((node) => String(node.src).includes("useanimations/player.js")).length !== 1) {
    throw new Error("the player script must be requested only once");
  }

  // Full catalogs: every loader, spinner and icon is offered (plus "none").
  const catalog = window.amadeusMascot.catalogs();
  if (catalog.rings.length !== 45) throw new Error(`expected 44 rings + none, got ${catalog.rings.length}`);
  if (catalog.badges.length !== 24) throw new Error(`expected 23 badges + none, got ${catalog.badges.length}`);
  if (catalog.icons.length !== 301) throw new Error(`expected 300 icons + none, got ${catalog.icons.length}`);

  // A spinner badge pulls the bundled react-spinners once and renders a real
  // component through the badge root instead of the CSS placeholder.
  window.amadeusMascot.update({ effect: { mood: "idle", patch: { badge: "beat" } } });
  const badgeScripts = document.head.children.filter((node) => node.tagName === "script" && String(node.src).includes("spinners/bundle.js"));
  if (badgeScripts.length !== 1) throw new Error(`spinner bundle must be requested once, got ${badgeScripts.length}`);
  window.__amadeusSpinners = () => ({ BeatLoader: "BeatLoader", PulseLoader: "PulseLoader", DotLoader: "DotLoader", ClipLoader: "ClipLoader" });
  badgeScripts[0].onload();
  const badgeRoots = reactRoots.filter((root) => root.node.className === "ams-badge");
  if (badgeRoots.length !== 1) throw new Error(`expected one badge root, got ${badgeRoots.length}`);
  const lastRender = badgeRoots[0].renders[badgeRoots[0].renders.length - 1];
  if (!lastRender || lastRender.type !== "BeatLoader") {
    throw new Error(`badge must render BeatLoader, got ${lastRender && lastRender.type}`);
  }

  // Manual expression mapping remains available after removing preset controls.
  const custom = window.amadeusMascot.update({ map: { idle: "surpris" } });
  if (custom.map.idle !== "surpris") throw new Error(`manual map edit was not saved: ${custom.map.idle}`);

  // The sidebar slides the header; the mascot must follow on the next frame, not
  // after a timer tick.
  document.header.getBoundingClientRect = () => ({ left: 360, top: 0, width: 800, height: 140 });
  window.amadeusMascot.anchor();
  if (host.style.left !== "368px") throw new Error(`mascot did not follow the header, got left ${host.style.left}`);
  const saved = window.localStorage.getItem("amadeus-mascot.v1");
  if (!saved || !saved.includes('"mascot"')) throw new Error(`config was not persisted: ${saved}`);

  console.log("OK  module registered, host mounted, styles injected, dots default respected");
  console.log("OK  settings section renders, mascot mode renders a recoloured SVG, config persists");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
