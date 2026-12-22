import { readFileSync } from "node:fs";
import type { VizSpec } from "./viz-trace";

/** Node-side standalone document builder used by tests to produce inspectable HTML files. */
export function VIZ_STANDALONE(spec: VizSpec, dark = false): string {
  const dir = new URL(".", import.meta.url).pathname;
  const css = readFileSync(`${dir}viz.css`, "utf8");
  const runtime = readFileSync(`${dir}viz-runtime.js`, "utf8");
  const data = { ...spec.run(spec.input?.value ?? ""), dark };
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${spec.title}</title><style>${css}</style></head><body class="${dark ? "dark" : ""}"><div id="app"></div><script type="application/json" id="viz-data">${json}</script><script>${runtime}</script></body></html>`;
}
