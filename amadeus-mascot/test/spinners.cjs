// Evaluates the bundled react-spinners registry headless: it must expose all 23
// loaders, each a React component factory, and the names must match what the
// client offers as badges. No DOM, no browser: only the module wiring.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const BUNDLE = path.join(__dirname, "..", "assets", "vendor", "spinners", "bundle.js");
const CLIENT = path.join(__dirname, "..", "lib", "client.js");

const react = { createElement: () => ({}) };
const sandbox = { window: {}, console };
sandbox.window.document = undefined;

vm.runInNewContext(fs.readFileSync(BUNDLE, "utf8"), sandbox, { filename: "bundle.js" });
if (typeof sandbox.window.__amadeusSpinners !== "function") {
  throw new Error("bundle did not publish window.__amadeusSpinners");
}

const api = sandbox.window.__amadeusSpinners(react);
const names = Object.keys(api).sort();
const expected = [
  "BarLoader", "BeatLoader", "BounceLoader", "CircleLoader", "ClimbingBoxLoader",
  "ClipLoader", "ClockLoader", "DotLoader", "FadeLoader", "GridLoader", "HashLoader",
  "MoonLoader", "PacmanLoader", "PropagateLoader", "PuffLoader", "PulseLoader",
  "RingLoader", "RiseLoader", "RotateLoader", "ScaleLoader", "SkewLoader",
  "SquareLoader", "SyncLoader",
].sort();

const missing = expected.filter((name) => !names.includes(name));
if (missing.length) throw new Error(`bundled loaders missing: ${missing.join(", ")}`);
for (const name of expected) {
  if (typeof api[name] !== "function") throw new Error(`${name} is not a component`);
}

// The client maps badge ids to component names; the generated catalog block and
// the generated bundle must agree, or a picker entry renders nothing.
const source = fs.readFileSync(CLIENT, "utf8");
const mapBlock = source.match(/var BADGE_COMPONENTS = \{([\s\S]*?)\};/);
if (!mapBlock) throw new Error("BADGE_COMPONENTS block is missing from lib/client.js");
const mapped = [...mapBlock[1].matchAll(/"([^"]+)"\s*:\s*"([^"]+)"/g)].map((match) => match[2]);
for (const name of mapped) {
  if (!names.includes(name)) throw new Error(`client maps a badge to missing component ${name}`);
}
if (mapped.length !== expected.length) {
  throw new Error(`client maps ${mapped.length} badges, bundle has ${expected.length}`);
}

// Every selectable badge id needs a component, or the picker offers a blank.
const badgeBlock = source.match(/var BADGES = \[([\s\S]*?)\];/);
if (!badgeBlock) throw new Error("BADGES block is missing from lib/client.js");
const badgeIds = [...badgeBlock[1].matchAll(/\["([^"]+)",/g)].map((match) => match[1]).filter((id) => id !== "none");
const mapKeys = [...mapBlock[1].matchAll(/"([^"]+)"\s*:/g)].map((match) => match[1]);
for (const id of badgeIds) {
  if (!mapKeys.includes(id)) throw new Error(`badge ${id} has no spinner component mapping`);
}
if (badgeIds.length !== mapKeys.length) {
  throw new Error(`BADGES lists ${badgeIds.length} ids, BADGE_COMPONENTS maps ${mapKeys.length}`);
}

console.log(`OK  spinner bundle exposes ${names.length} loaders, client maps all of them`);
