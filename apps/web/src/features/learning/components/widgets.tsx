import { Bookmark, BookmarkCheck, Check, CheckCircle2, Copy, Flame, Trophy } from "lucide-react";
import * as React from "react";
import { cn } from "@ui/lib/utils";
import type { LearningSummary } from "@/shared/api/relay";
import { levelTitle } from "../lib/progress";

/** Level badge + XP progress toward the next level. */
export function XPBar({ summary, compact }: { summary: LearningSummary; compact?: boolean }) {
  const { xp, level, levelFloor, nextLevelXp } = summary.stats;
  const pct = Math.round(((xp - levelFloor) / Math.max(1, nextLevelXp - levelFloor)) * 100);
  return (
    <div className="flex items-center gap-3">
      <div className="relative grid size-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-amber-400 to-orange-600 text-sm font-bold text-white shadow-md" title={`Level ${level}`}>
        {level}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="font-semibold">{levelTitle(level)}</span>
          <span className="tabular-nums text-muted-foreground">{xp - levelFloor} / {nextLevelXp - levelFloor} XP</span>
        </div>
        <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 transition-[width] duration-700" style={{ width: `${pct}%` }} />
        </div>
        {!compact && <div className="mt-1 text-[11px] text-muted-foreground">{xp} XP total · {nextLevelXp - xp} XP to level {level + 1}</div>}
      </div>
    </div>
  );
}

export function StreakFlame({ streak, longest }: { streak: number; longest?: number }) {
  return (
    <div className="flex items-center gap-2">
      <Flame className={cn("size-7", streak > 0 ? "fill-orange-400 text-orange-500" : "text-muted-foreground")} />
      <div>
        <div className="text-xl font-bold tabular-nums leading-none">{streak}<span className="ml-1 text-xs font-normal text-muted-foreground">day streak</span></div>
        {longest !== undefined && <div className="text-[11px] text-muted-foreground">Best: {longest} days</div>}
      </div>
    </div>
  );
}

/** GitHub-style 20-week activity heatmap from per-day XP. */
export function Heatmap({ days }: { days: LearningSummary["days"] }) {
  const byDay = new Map(days.map((d) => [d.day, d]));
  const weeks = 20;
  const today = new Date();
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const start = new Date(end);
  start.setUTCDate(end.getUTCDate() - (weeks * 7 - 1) - end.getUTCDay());
  const cells: { day: string; xp: number; future: boolean }[] = [];
  for (let d = new Date(start); cells.length < weeks * 7 + 7; d.setUTCDate(d.getUTCDate() + 1)) {
    const key = d.toISOString().slice(0, 10);
    cells.push({ day: key, xp: byDay.get(key)?.xp ?? (byDay.has(key) ? 0 : -1), future: d > end });
  }
  const shade = (xp: number) => xp < 0 ? "bg-muted" : xp === 0 ? "bg-emerald-200 dark:bg-emerald-900" : xp < 50 ? "bg-emerald-300 dark:bg-emerald-700" : xp < 120 ? "bg-emerald-500" : "bg-emerald-600 dark:bg-emerald-400";
  const cols: typeof cells[] = [];
  for (let i = 0; i < cells.length; i += 7) cols.push(cells.slice(i, i + 7));
  return (
    <div className="flex gap-[3px] overflow-x-auto pb-1" aria-label="Study activity heatmap">
      {cols.map((col, i) => (
        <div key={i} className="flex flex-col gap-[3px]">
          {col.map((c) => <div key={c.day} title={c.xp >= 0 ? `${c.day}: ${c.xp} XP` : c.day} className={cn("size-3 rounded-[3px]", c.future ? "opacity-0" : shade(c.xp))} />)}
        </div>
      ))}
    </div>
  );
}

/** Circular progress ring. */
export function Ring({ value, total, size = 64, stroke = 7, color = "var(--brand)", label }: { value: number; total: number; size?: number; stroke?: number; color?: string; label?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = total > 0 ? Math.min(1, value / total) : 0;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={stroke} className="text-muted" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: "stroke-dashoffset .8s ease" }} />
      </svg>
      <div className="absolute text-center text-xs font-semibold leading-tight">{label ?? `${Math.round(pct * 100)}%`}</div>
    </div>
  );
}

export function DoneButton({ done, onToggle, xp, busy }: { done: boolean; onToggle: () => void; xp?: number; busy?: boolean }) {
  return (
    <button type="button" disabled={busy} onClick={onToggle} className={cn("inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-[13px] font-medium transition-all", done ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "border-transparent bg-primary text-primary-foreground hover:bg-primary/85")}>
      {done ? <CheckCircle2 className="size-4" /> : <Check className="size-4" />}
      {done ? "Solved" : `Mark solved${xp ? ` · +${xp} XP` : ""}`}
    </button>
  );
}

export function BookmarkButton({ saved, onToggle }: { saved: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} aria-pressed={saved} title={saved ? "Remove bookmark" : "Bookmark for revision"} className={cn("grid size-8 place-items-center rounded-md border border-border hover:bg-muted", saved && "border-amber-500/50 bg-amber-500/15 text-amber-600")}>
      {saved ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}
    </button>
  );
}

/** Monospace command/code block with a copy button. */
export function CodeBlock({ code, lang, className }: { code: string; lang?: string; className?: string }) {
  const [copied, setCopied] = React.useState(false);
  const copy = () => { void navigator.clipboard?.writeText(code).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1200); }); };
  return (
    <div className={cn("group relative rounded-md border border-border bg-zinc-950 text-zinc-100", className)}>
      {lang && <span className="absolute left-3 top-1.5 text-[10px] uppercase tracking-wide text-zinc-500">{lang}</span>}
      <button type="button" onClick={copy} className="absolute right-2 top-1.5 rounded p-1 text-zinc-400 opacity-0 transition-opacity hover:bg-zinc-800 hover:text-zinc-100 group-hover:opacity-100 focus:opacity-100" aria-label="Copy">
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      </button>
      <pre className={cn("overflow-x-auto whitespace-pre-wrap break-words p-3 font-mono text-xs leading-relaxed", lang && "pt-6")}>{code}</pre>
    </div>
  );
}

export function TrophyCase({ items }: { items: { id: string; title: string; description: string; icon: string; earned: boolean; progress: number; goal: number }[] }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {items.map((b) => (
        <div key={b.id} title={b.description} className={cn("rounded-lg border p-3 text-center transition-all", b.earned ? "border-amber-400/50 bg-gradient-to-b from-amber-50 to-transparent dark:from-amber-950/40" : "border-border opacity-60 grayscale")}>
          <div className="text-2xl">{b.icon}</div>
          <div className="mt-1 text-xs font-semibold">{b.title}</div>
          <div className="text-[10px] text-muted-foreground">{b.earned ? b.description : `${b.progress}/${b.goal}`}</div>
        </div>
      ))}
    </div>
  );
}

export { Trophy };
