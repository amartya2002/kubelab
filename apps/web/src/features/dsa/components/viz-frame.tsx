import { Download } from "lucide-react";
import * as React from "react";
import { Button } from "@ui/ui/button";
import { buildVizDocument } from "../lib/viz-html";
import type { VizSpec } from "../lib/viz-trace";

function isDark() { return typeof document !== "undefined" && document.documentElement.classList.contains("dark"); }

/** Sandboxed iframe that plays an algorithm trace. Input edits are traced here and posted back into the frame. */
export function VizFrame({ spec, height = 520 }: { spec: VizSpec; height?: number }) {
  const ref = React.useRef<HTMLIFrameElement>(null);
  const [h, setH] = React.useState(height);
  const build = React.useCallback((input: string | undefined) => {
    const value = input ?? spec.input?.value ?? "";
    let data;
    try { data = spec.run(value); } catch { data = spec.run(spec.input?.value ?? ""); }
    return { ...data, input: spec.input ? { ...spec.input, value } : undefined, dark: isDark() };
  }, [spec]);
  const doc = React.useMemo(() => buildVizDocument(build(undefined)), [build]);

  React.useEffect(() => { setH(height); }, [spec.id, height]);
  React.useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const win = ref.current?.contentWindow;
      if (!win || e.source !== win || !e.data || typeof e.data !== "object") return;
      const msg = e.data as { viz?: string; input?: string; h?: number };
      if (msg.viz === "run") win.postMessage({ viz: "data", data: build(String(msg.input ?? "").slice(0, 200)) }, "*");
      if (msg.viz === "height" && typeof msg.h === "number") setH((cur) => Math.min(900, Math.max(cur, Math.round(msg.h!))));
    };
    window.addEventListener("message", onMessage);
    const observer = new MutationObserver(() => ref.current?.contentWindow?.postMessage({ viz: "theme", dark: isDark() }, "*"));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => { window.removeEventListener("message", onMessage); observer.disconnect(); };
  }, [build]);

  const download = () => {
    const blob = new Blob([buildVizDocument(build(undefined), { standalone: true })], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${spec.id}.html`; a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-2">
      <iframe ref={ref} title={`${spec.title} visualization`} srcDoc={doc} sandbox="allow-scripts" className="w-full rounded-xl border border-border bg-background" style={{ height: h }} />
      <div className="flex justify-end"><Button type="button" size="sm" variant="ghost" onClick={download}><Download /> Save as standalone .html</Button></div>
    </div>
  );
}
