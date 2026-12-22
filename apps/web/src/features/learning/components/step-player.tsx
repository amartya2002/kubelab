import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import * as React from "react";
import { cn } from "@ui/lib/utils";

/** Steps through precomputed animation frames: play/pause, step, scrub and speed. Arrow keys step when focused. */
export function useStepper(total: number, baseMs = 900) {
  const [step, setStep] = React.useState(0);
  const [playing, setPlaying] = React.useState(false);
  const [speed, setSpeed] = React.useState(1);
  React.useEffect(() => { setStep(0); setPlaying(false); }, [total]);
  React.useEffect(() => {
    if (!playing) return;
    if (step >= total - 1) { setPlaying(false); return; }
    const t = window.setTimeout(() => setStep((s) => Math.min(total - 1, s + 1)), baseMs / speed);
    return () => window.clearTimeout(t);
  }, [playing, step, total, speed, baseMs]);
  return { step, setStep, playing, setPlaying, speed, setSpeed };
}

export function StepControls({ stepper, total, caption, className }: { stepper: ReturnType<typeof useStepper>; total: number; caption?: React.ReactNode; className?: string }) {
  const { step, setStep, playing, setPlaying, speed, setSpeed } = stepper;
  const btn = "grid size-8 place-items-center rounded-md border border-border hover:bg-muted disabled:opacity-40";
  return (
    <div className={cn("space-y-2", className)} onKeyDown={(e) => { if (e.key === "ArrowRight") setStep(Math.min(total - 1, step + 1)); if (e.key === "ArrowLeft") setStep(Math.max(0, step - 1)); }}>
      {caption !== undefined && <div className="min-h-[3rem] rounded-md bg-muted/60 px-3 py-2 text-sm" aria-live="polite">{caption}</div>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btn} onClick={() => { setStep(0); setPlaying(false); }} aria-label="Restart"><RotateCcw className="size-4" /></button>
        <button type="button" className={btn} disabled={step === 0} onClick={() => setStep(step - 1)} aria-label="Previous step"><ChevronLeft className="size-4" /></button>
        <button type="button" className={cn(btn, "w-20 gap-1 bg-primary text-primary-foreground hover:bg-primary/85")} onClick={() => { if (step >= total - 1) setStep(0); setPlaying(!playing); }} aria-label={playing ? "Pause" : "Play"}>
          <span className="flex items-center gap-1 text-xs font-medium">{playing ? <Pause className="size-4" /> : <Play className="size-4" />}{playing ? "Pause" : "Play"}</span>
        </button>
        <button type="button" className={btn} disabled={step >= total - 1} onClick={() => setStep(step + 1)} aria-label="Next step"><ChevronRight className="size-4" /></button>
        <input type="range" min={0} max={Math.max(0, total - 1)} value={step} onChange={(e) => { setStep(Number(e.target.value)); setPlaying(false); }} className="min-w-24 flex-1 accent-[var(--brand)]" aria-label="Scrub steps" />
        <span className="w-16 text-right text-xs tabular-nums text-muted-foreground">{step + 1}/{total}</span>
        <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="h-8 rounded-md border border-border bg-background px-1 text-xs" aria-label="Speed">
          {[0.5, 1, 2, 4].map((s) => <option key={s} value={s}>{s}x</option>)}
        </select>
      </div>
    </div>
  );
}
