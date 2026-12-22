import runtimeSource from "./viz-runtime.js?raw";
import runtimeUrl from "./viz-runtime.js?url";
import css from "./viz.css?raw";
import type { VizData } from "./viz-types";

/** Escape JSON for embedding in a non-executing <script type="application/json"> block. */
function safeJson(data: unknown) {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .split(String.fromCharCode(0x2028)).join("\\u2028")
    .split(String.fromCharCode(0x2029)).join("\\u2029");
}

/**
 * Complete HTML document for a sandboxed iframe (srcDoc). The runtime is loaded from the app's own origin
 * so the production Content-Security-Policy (script-src 'self') still applies and no inline script is needed.
 */
export function buildVizDocument(data: VizData, opts: { standalone?: boolean } = {}): string {
  const script = opts.standalone
    ? `<script>${runtimeSource.replace(/<\/script/gi, "<\\/script")}</script>`
    : `<script src="${new URL(runtimeUrl, window.location.href).href}"></script>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(data.title)}</title><style>${css}</style></head><body class="${data.dark ? "dark" : ""}"><div id="app"></div><script type="application/json" id="viz-data">${safeJson(data)}</script>${script}</body></html>`;
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
