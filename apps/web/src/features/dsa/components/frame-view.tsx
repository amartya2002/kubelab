import { cn } from "@ui/lib/utils";
import type { ArrayFrame, Frame, GraphFrame, GridFrame, IntervalFrame, Tone } from "../lib/frames";

const CELL: Record<Tone, string> = {
  active: "border-sky-500 bg-sky-500/20 text-sky-900 dark:text-sky-100 scale-110",
  compare: "border-amber-500 bg-amber-400/25",
  done: "border-emerald-500/60 bg-emerald-500/15",
  found: "border-emerald-600 bg-emerald-500/40 font-bold scale-110",
  dim: "opacity-30",
  window: "border-violet-500/60 bg-violet-500/15",
  swap: "border-rose-500 bg-rose-500/25",
  frontier: "border-amber-500 bg-amber-400/20",
  visited: "border-slate-400 bg-slate-400/20",
  path: "border-emerald-500 bg-emerald-500/25",
  hit: "border-fuchsia-500 bg-fuchsia-500/25",
};
const FILL: Record<Tone, string> = {
  active: "#0ea5e9", compare: "#f59e0b", done: "#10b981", found: "#059669", dim: "#94a3b8", window: "#8b5cf6",
  swap: "#f43f5e", frontier: "#f59e0b", visited: "#64748b", path: "#10b981", hit: "#d946ef",
};

function Side({ side }: { side?: { title: string; items: string[] }[] }) {
  if (!side?.length) return null;
  return (
    <div className="flex flex-wrap gap-3">
      {side.map((s) => (
        <div key={s.title} className="min-w-28 rounded-md border border-border bg-muted/40 px-2.5 py-1.5">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{s.title}</div>
          <div className="mt-1 flex min-h-6 flex-wrap gap-1">
            {s.items.length === 0 ? <span className="text-xs text-muted-foreground">empty</span> : s.items.map((it, i) => <span key={`${i}-${it}`} className="rounded bg-background px-1.5 py-0.5 font-mono text-xs shadow-sm transition-all">{it}</span>)}
          </div>
        </div>
      ))}
    </div>
  );
}

function ArrayView({ f }: { f: ArrayFrame }) {
  const nums = f.values.filter((v): v is number => typeof v === "number");
  const max = Math.max(1, ...nums);
  const ptrs = Object.entries(f.pointers ?? {});
  return (
    <div className="space-y-3">
      <div className="flex items-end justify-center gap-1.5 overflow-x-auto px-2 pt-4" style={{ minHeight: f.bars ? 180 : 70 }}>
        {f.values.map((v, i) => {
          const tone = f.tones?.[i];
          const here = ptrs.filter(([, idx]) => idx === i).map(([n]) => n);
          return (
            <div key={i} className="flex flex-col items-center gap-1">
              {f.bars ? (
                <div className={cn("flex w-9 items-end justify-center rounded-t-md border-2 border-transparent bg-primary/25 pb-1 text-xs font-semibold transition-all duration-300", tone && CELL[tone])} style={{ height: 24 + (Number(v) / max) * 140 }}>{v}</div>
              ) : (
                <div className={cn("grid size-11 place-items-center rounded-md border-2 border-border bg-card font-mono text-sm font-semibold transition-all duration-300", tone && CELL[tone])}>{v}</div>
              )}
              <div className="text-[10px] text-muted-foreground">{i}</div>
              <div className="flex h-8 flex-col items-center">
                {here.map((n) => <span key={n} className="animate-in fade-in rounded bg-sky-600 px-1 font-mono text-[10px] font-bold text-white">▲{n}</span>)}
              </div>
            </div>
          );
        })}
      </div>
      <Side side={f.side} />
    </div>
  );
}

function GridView({ f }: { f: GridFrame }) {
  const isDep = (r: number, c: number) => f.deps?.some(([a, b]) => a === r && b === c);
  const onPath = (r: number, c: number) => f.path?.some(([a, b]) => a === r && b === c);
  return (
    <div className="space-y-3 overflow-x-auto">
      {f.top && (
        <div className="flex items-center gap-1">
          <span className="w-24 shrink-0 text-right text-[10px] text-muted-foreground">{f.top.label}</span>
          {f.top.values.map((v, i) => <div key={i} className={cn("grid size-10 shrink-0 place-items-center rounded border-2 border-border font-mono text-xs transition-all", f.top!.tones?.[i] && CELL[f.top!.tones[i]!])}>{v}</div>)}
        </div>
      )}
      <table className="border-separate border-spacing-1">
        <thead><tr><th />{f.colLabels.map((c, i) => <th key={i} className="px-1 font-mono text-[10px] font-medium text-muted-foreground">{c}</th>)}</tr></thead>
        <tbody>
          {f.cells.map((row, r) => (
            <tr key={r}>
              <th className="whitespace-nowrap pr-1 text-right font-mono text-[10px] font-medium text-muted-foreground">{f.rowLabels[r]}</th>
              {row.map((v, c) => {
                const active = f.active?.[0] === r && f.active?.[1] === c;
                return (
                  <td key={c} className={cn("size-10 min-w-10 rounded border-2 text-center font-mono text-xs transition-all duration-300",
                    v === null ? "border-dashed border-border text-muted-foreground/40" : "border-border bg-card",
                    isDep(r, c) && "border-amber-500 bg-amber-400/25",
                    onPath(r, c) && "border-emerald-600 bg-emerald-500/35 font-bold",
                    active && "scale-110 border-sky-500 bg-sky-500/25 font-bold")}>
                    {v ?? "·"}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex gap-3 text-[11px] text-muted-foreground">
        <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-sky-500" />computing</span>
        <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-amber-500" />depends on</span>
        <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-emerald-500" />answer path</span>
      </div>
    </div>
  );
}

function GraphView({ f }: { f: GraphFrame }) {
  const w = f.width ?? 640, h = f.height ?? 280;
  const pos = new Map(f.nodes.map((n) => [n.id, n]));
  return (
    <div className="space-y-3">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ maxHeight: h + 20 }}>
        <defs>
          <marker id="kl-arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor" className="text-muted-foreground" /></marker>
          <marker id="kl-arrow-hot" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#10b981" /></marker>
        </defs>
        {f.edges.map((e, i) => {
          const a = pos.get(e.from), b = pos.get(e.to);
          if (!a || !b) return null;
          const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, r = 21;
          const x1 = a.x + (dx / len) * r, y1 = a.y + (dy / len) * r, x2 = b.x - (dx / len) * (r + (e.directed ? 3 : 0)), y2 = b.y - (dy / len) * (r + (e.directed ? 3 : 0));
          const hot = e.tone === "path", bad = e.tone === "swap";
          return (
            <g key={i}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={hot ? "#10b981" : bad ? "#f43f5e" : "currentColor"} strokeDasharray={bad ? "5 4" : undefined} strokeWidth={hot ? 3 : 1.5} className={hot || bad ? "" : "text-border"} markerEnd={e.directed ? `url(#${hot ? "kl-arrow-hot" : "kl-arrow"})` : undefined} style={{ transition: "all .3s" }} />
              {e.label && <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 5} textAnchor="middle" className="fill-muted-foreground text-[11px] font-semibold">{e.label}</text>}
            </g>
          );
        })}
        {f.nodes.map((n) => {
          const tone = f.tones?.[n.id];
          return (
            <g key={n.id} style={{ transition: "transform .3s" }}>
              <circle cx={n.x} cy={n.y} r={tone === "active" ? 23 : 20} fill={tone ? FILL[tone] : "var(--card)"} fillOpacity={tone ? (tone === "dim" ? 0.15 : 0.85) : 1} stroke={tone ? FILL[tone] : "currentColor"} strokeWidth={2} className={tone ? "" : "text-border"} style={{ transition: "all .3s" }} />
              <text x={n.x} y={n.y + 4} textAnchor="middle" className={cn("text-[11px] font-bold", tone && tone !== "dim" ? "fill-white" : "fill-foreground")}>{n.label ?? n.id}</text>
              {n.sub && <text x={n.x} y={n.y + 36} textAnchor="middle" className="fill-muted-foreground font-mono text-[10px]">{n.sub}</text>}
            </g>
          );
        })}
      </svg>
      <Side side={f.side} />
    </div>
  );
}

function IntervalView({ f }: { f: IntervalFrame }) {
  const pct = (x: number) => `${(x / f.max) * 100}%`;
  return (
    <div className="relative space-y-1.5 py-2">
      {f.cursor !== undefined && <div className="absolute inset-y-0 w-0.5 bg-sky-500 transition-all duration-300" style={{ left: pct(f.cursor) }}><span className="absolute -top-1 left-1 font-mono text-[10px] text-sky-600">end={f.cursor}</span></div>}
      {f.intervals.map((it) => (
        <div key={it.label} className="relative h-7">
          <div className={cn("absolute h-full rounded-md border-2 border-border bg-card px-2 text-xs font-medium leading-6 transition-all duration-300", it.tone && CELL[it.tone])} style={{ left: pct(it.start), width: pct(it.end - it.start) }}>{it.label} [{it.start},{it.end})</div>
        </div>
      ))}
      <div className="flex justify-between font-mono text-[10px] text-muted-foreground">{Array.from({ length: f.max + 1 }, (_, i) => <span key={i}>{i}</span>)}</div>
    </div>
  );
}

export function FrameView({ frame }: { frame: Frame }) {
  switch (frame.kind) {
    case "array": return <ArrayView f={frame} />;
    case "grid": return <GridView f={frame} />;
    case "graph": return <GraphView f={frame} />;
    case "intervals": return <IntervalView f={frame} />;
  }
}
