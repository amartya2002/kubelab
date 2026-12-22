import * as React from "react";
import { cn } from "@ui/lib/utils";
import { StepControls, useStepper } from "@/features/learning/components/step-player";
import type { VizVariant } from "../lib/content";
import { FrameView } from "./frame-view";

/** Animated, steppable trace of a real algorithm run, with editable input and synced pseudocode. */
export function Visualizer({ variants }: { variants: VizVariant[] }) {
  const [vi, setVi] = React.useState(0);
  const variant = variants[vi]!;
  const [draft, setDraft] = React.useState(variant.input?.value ?? "");
  const [input, setInput] = React.useState(variant.input?.value ?? "");
  React.useEffect(() => { setDraft(variant.input?.value ?? ""); setInput(variant.input?.value ?? ""); }, [variant]);
  const frames = React.useMemo(() => { try { return variant.run(input); } catch { return variant.run(""); } }, [variant, input]);
  const stepper = useStepper(frames.length, 1000);
  const frame = frames[Math.min(stepper.step, frames.length - 1)]!;
  const line = Math.min(frame.code ?? 0, variant.pseudo.length - 1);
  return (
    <div className="space-y-3">
      {variants.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {variants.map((v, i) => (
            <button key={v.label} type="button" onClick={() => setVi(i)} className={cn("rounded-full border px-3 py-1 text-xs font-medium transition-colors", i === vi ? "border-brand bg-brand text-brand-foreground" : "border-border hover:bg-muted")}>{v.label}</button>
          ))}
        </div>
      )}
      {variant.input && (
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); setInput(draft); }}>
          <label className="text-xs text-muted-foreground">{variant.input.label}</label>
          <input value={draft} onChange={(e) => setDraft(e.target.value)} className="h-8 min-w-48 flex-1 rounded-md border border-border bg-background px-2 font-mono text-xs" />
          <button type="submit" className="h-8 rounded-md border border-border px-3 text-xs font-medium hover:bg-muted">Run</button>
        </form>
      )}
      <div className="grid gap-3 lg:grid-cols-[1fr_15rem]">
        <div className="min-h-[220px] rounded-lg border border-border bg-gradient-to-b from-muted/30 to-transparent p-3"><FrameView frame={frame} /></div>
        <div className="rounded-lg border border-border bg-zinc-950 p-2 font-mono text-[11px] leading-relaxed text-zinc-300">
          <div className="mb-1 px-1 text-[10px] uppercase tracking-wide text-zinc-500">pseudocode</div>
          {variant.pseudo.map((l, i) => l === "" ? null : (
            <div key={i} className={cn("whitespace-pre-wrap rounded px-1.5 transition-colors", i === line && "bg-amber-400/25 text-amber-200")}>{l}</div>
          ))}
        </div>
      </div>
      <StepControls stepper={stepper} total={frames.length} caption={frame.caption} />
    </div>
  );
}
