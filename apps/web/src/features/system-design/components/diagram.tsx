import { cn } from "@ui/lib/utils";
import { StepControls, useStepper } from "@/features/learning/components/step-player";

export interface DNode { id: string; label: string; icon: string; x: number; y: number; group?: string }
export interface DEdge { from: string; to: string; dashed?: boolean }
export interface DFlow { from: string; to: string; label?: string; color?: string; delay?: number }
export interface DScene { caption: string; flows?: DFlow[]; highlight?: string[]; down?: string[]; notes?: Record<string, string> }
export interface Diagram { width?: number; height?: number; nodes: DNode[]; edges: DEdge[]; scenes: DScene[] }

const COLORS: Record<string, string> = { req: "#0ea5e9", res: "#10b981", write: "#f59e0b", async: "#8b5cf6", err: "#f43f5e" };

/** Architecture diagram whose scenes animate request packets along edges, step by step. */
export function ArchDiagram({ diagram }: { diagram: Diagram }) {
  const stepper = useStepper(diagram.scenes.length, 2600);
  const scene = diagram.scenes[stepper.step]!;
  const w = diagram.width ?? 760, h = diagram.height ?? 360;
  const pos = new Map(diagram.nodes.map((n) => [n.id, n]));
  const hot = new Set(scene.highlight ?? []);
  const down = new Set(scene.down ?? []);
  const flowing = new Set((scene.flows ?? []).flatMap((f) => [`${f.from}|${f.to}`, `${f.to}|${f.from}`]));
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-lg border border-border bg-[radial-gradient(circle,var(--border)_1px,transparent_1px)] [background-size:18px_18px]">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[560px]" key={stepper.step}>
          {diagram.edges.map((e, i) => {
            const a = pos.get(e.from)!, b = pos.get(e.to)!;
            const live = flowing.has(`${e.from}|${e.to}`);
            return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="currentColor" strokeWidth={live ? 2.5 : 1.5} strokeDasharray={e.dashed ? "6 5" : undefined} className={live ? "text-foreground/60" : "text-border"} />;
          })}
          {(scene.flows ?? []).map((f, i) => {
            const a = pos.get(f.from), b = pos.get(f.to);
            if (!a || !b) return null;
            const color = COLORS[f.color ?? "req"] ?? f.color ?? COLORS.req;
            const begin = `${(f.delay ?? i * 0.35).toFixed(2)}s`;
            const path = `M${a.x},${a.y} L${b.x},${b.y}`;
            return (
              <g key={i}>
                <circle r={7} fill={color} opacity={0}>
                  <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.1;0.85;1" dur="1.3s" begin={begin} repeatCount="indefinite" />
                  <animateMotion path={path} dur="1.3s" begin={begin} repeatCount="indefinite" />
                </circle>
                {f.label && (
                  <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 9} textAnchor="middle" className="text-[11px] font-semibold" fill={color} style={{ paintOrder: "stroke", stroke: "var(--background)", strokeWidth: 4 }}>{f.label}</text>
                )}
              </g>
            );
          })}
          {diagram.nodes.map((n) => {
            const isHot = hot.has(n.id), isDown = down.has(n.id);
            return (
              <g key={n.id} transform={`translate(${n.x},${n.y})`} opacity={isDown ? 0.45 : 1}>
                {isHot && <rect x={-52} y={-34} width={104} height={68} rx={14} fill="none" stroke="#f59e0b" strokeWidth={2}><animate attributeName="opacity" values="1;0.3;1" dur="1.2s" repeatCount="indefinite" /></rect>}
                <rect x={-46} y={-28} width={92} height={56} rx={10} className={cn(isDown ? "fill-rose-500/15 stroke-rose-500" : "fill-[var(--card)] stroke-border")} strokeWidth={1.5} />
                <text y={-3} textAnchor="middle" className="text-[18px]">{isDown ? "💥" : n.icon}</text>
                <text y={17} textAnchor="middle" className="fill-foreground text-[10.5px] font-semibold">{n.label}</text>
                {scene.notes?.[n.id] && <text y={44} textAnchor="middle" className="fill-muted-foreground font-mono text-[10px]">{scene.notes[n.id]}</text>}
              </g>
            );
          })}
        </svg>
      </div>
      <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
        {[["req", "request"], ["res", "response"], ["write", "write/replicate"], ["async", "async event"], ["err", "failure"]].map(([k, l]) => <span key={k} className="flex items-center gap-1"><span className="size-2.5 rounded-full" style={{ background: COLORS[k!] }} />{l}</span>)}
      </div>
      <StepControls stepper={stepper} total={diagram.scenes.length} caption={<><span className="mr-2 rounded bg-brand/15 px-1.5 py-0.5 text-[11px] font-bold text-brand">Step {stepper.step + 1}</span>{scene.caption}</>} />
    </div>
  );
}
