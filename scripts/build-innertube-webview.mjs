import { build } from "esbuild";
import { writeFileSync } from "node:fs";
const result = await build({
  entryPoints: ["webview-src/innertube-entry.mjs"],
  bundle: true,
  minify: true,
  format: "iife",
  platform: "browser",
  target: ["chrome90"],
  write: false,
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "info",
});
const bundle = result.outputFiles[0]?.text;
if (!bundle) {
  throw new Error("esbuild produced no output");
}
writeFileSync("assets/innertube-webview.txt", bundle);
console.log(
  `Wrote assets/innertube-webview.txt (${(bundle.length / 1024).toFixed(0)} KB)`,
);
