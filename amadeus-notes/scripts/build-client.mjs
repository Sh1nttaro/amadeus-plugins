// Builds lib/client.js from src/main.jsx: one CJS bundle wrapped into the DSH
// ModuleLoader factory. React (react-dom, jsx-runtime) stays external — the
// DSH shell provides those as seed modules to the plugin factory's `require`.
import { build } from "esbuild";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outFile = path.join(root, "lib", "client.js");

const result = await build({
  entryPoints: [path.join(root, "src", "main.jsx")],
  bundle: true,
  write: false,
  format: "cjs",
  platform: "browser",
  target: ["chrome110", "es2020"],
  jsx: "automatic",
  minify: true,
  treeShaking: true,
  legalComments: "none",
  external: ["react", "react-dom", "react/jsx-runtime", "react-dom/client"],
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "warning",
});

const code = result.outputFiles[0].text.replace(/\s+$/, "");
const wrapped = [
  "window.__ModuleLoader__.load({",
  '  id: "amadeus-notes",',
  "  factory: (require) => {",
  "    var module = { exports: {} };",
  "    var exports = module.exports;",
  code,
  "",
  "    return module.exports;",
  "  }",
  "});",
  "",
].join("\n");

await mkdir(path.dirname(outFile), { recursive: true });
await writeFile(outFile, wrapped, "utf8");
console.log("built lib/client.js — " + (Buffer.byteLength(wrapped, "utf8") / 1024).toFixed(1) + " KB");
