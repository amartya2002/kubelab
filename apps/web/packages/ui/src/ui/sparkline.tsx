import * as React from "react";
import { cn } from "@ui/lib/utils";

/** A tiny trend line with a soft area fill. Pure SVG, no chart library; stretches to its container. */
export function Sparkline({ data, className }: { data: number[]; className?: string }) {
  const id = React.useId();
  const w = 100;
  const h = 24;
  const max = Math.max(1, ...data);
  const step = data.length > 1 ? w / (data.length - 1) : w;
  const y = (v: number) => h - 2 - (v / max) * (h - 5);
  const pts = data.map((v, i) => [i * step, y(v)] as const);
  const line = pts.map(([x, py], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${py.toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden className={cn("h-full w-full overflow-visible text-brand", className)}>
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity="0.22" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
      {pts.length > 1 && <path d={`${line} L${w} ${h} L0 ${h} Z`} fill={`url(#${id})`} />}
      <path d={line || `M0 ${h - 2} L${w} ${h - 2}`} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {last && <circle cx={last[0]} cy={last[1]} r="2" fill="currentColor" vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

/** Counts per day for the last `days` days (oldest first), from ISO timestamps. */
export function perDay(timestamps: string[], days = 14, now = Date.now()): number[] {
  const day = 86_400_000;
  const out = new Array<number>(days).fill(0);
  for (const t of timestamps) {
    const age = Math.floor((now - new Date(t).getTime()) / day);
    if (age >= 0 && age < days) out[days - 1 - age]! += 1;
  }
  return out;
}
