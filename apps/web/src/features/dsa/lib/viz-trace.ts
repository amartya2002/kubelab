import type { ArrayScene, Cell, DEdge, DiagramScene, DNode, MapScene, MatrixScene, NoteScene, Ptr, Range, StackScene, Tone, VizData, VizFrame, Scene } from "./viz-types";

export type Vals = (string | number | boolean | null)[];
export type ToneMap = Record<number, Tone | undefined>;

/** Collects animation frames. Each snapshot is the complete visible state, the runtime animates between them. */
export class Trace {
  frames: VizFrame[] = [];
  readonly code: string[];
  constructor(public title: string, code: string, public complexity?: string) { this.code = code.replace(/^\n/, "").replace(/\s+$/, "").split("\n"); }
  snap(cap: string, line: VizFrame["line"], scenes: Scene[], vars?: VizFrame["vars"]) {
    if (this.frames.length < 400) this.frames.push({ cap, line, scenes, vars });
    return this;
  }
  done(input?: VizData["input"]): VizData { return { title: this.title, code: this.code, complexity: this.complexity, frames: this.frames, input }; }
}

export function arr(values: Vals, o: { name?: string; tones?: ToneMap | Record<string, Tone>; ptrs?: Record<string, number> | Ptr[]; ranges?: Range[]; bars?: boolean; keys?: (string | number)[]; tags?: Record<number, string>; style?: "chars"; ptrTone?: Record<string, Tone>; noIdx?: boolean } = {}): ArrayScene {
  const cells: Cell[] = values.map((v, i) => ({ v, k: o.keys?.[i], tone: (o.tones as Record<number, Tone | undefined> | undefined)?.[i], tag: o.tags?.[i], noIdx: o.noIdx }));
  const ptrs = Array.isArray(o.ptrs) ? o.ptrs : Object.entries(o.ptrs ?? {}).map(([n, i]) => ({ n, i, tone: o.ptrTone?.[n] }));
  return { t: "array", name: o.name, cells, ptrs, ranges: o.ranges, bars: o.bars, style: o.style };
}
export const chars = (s: string, o: Parameters<typeof arr>[1] = {}) => arr(s.split(""), { ...o, style: "chars" });

export function mat(rows: unknown[][], o: { name?: string; tones?: Record<string, Tone>; rl?: (string | number)[]; cl?: (string | number)[]; size?: number } = {}): MatrixScene {
  return { t: "matrix", name: o.name, rl: o.rl, cl: o.cl, size: o.size, rows: rows.map((row, r) => row.map((v, c) => ({ v: v as Cell["v"], tone: o.tones?.[`${r},${c}`] }))) };
}

export function stack(items: Vals, o: { name?: string; dir?: "v" | "h"; tones?: ToneMap; label?: string; w?: number; min?: number; keys?: (string | number)[] } = {}): StackScene {
  return { t: "stack", name: o.name, dir: o.dir, label: o.label, w: o.w, min: o.min, items: items.map((v, i) => ({ v, k: o.keys?.[i], tone: o.tones?.[i] })) };
}
export function map(entries: [string | number, string | number][], o: { name?: string; tones?: Record<string, Tone> } = {}): MapScene {
  return { t: "map", name: o.name, entries: entries.map(([k, v]) => ({ k, v, tone: o.tones?.[String(k)] })) };
}
export const note = (text: string, tone?: Tone, name?: string): NoteScene => ({ t: "note", text, tone, name });

/** Linked list: nodes laid out in a row (or explicit col/row), edges are explicit so reversals and merges can be shown. */
export function list(nodes: { k: string | number; v: string | number; tone?: Tone; col?: number; row?: number }[], edges: DEdge[], o: { name?: string; ptrs?: Record<string, string | number>; tones?: Record<string, Tone> } = {}): DiagramScene {
  return { t: "diagram", type: "list", name: o.name, nodes: nodes.map((n) => ({ ...n, tone: n.tone ?? o.tones?.[String(n.k)] })), edges, ptrs: Object.entries(o.ptrs ?? {}).map(([n, k]) => ({ n, k })) };
}
/** Straight singly linked chain for values with keys 0..n-1; use start offset for stable keys. */
export function chain(values: (string | number)[], o: { name?: string; tones?: Record<string, Tone>; ptrs?: Record<string, string | number>; keys?: (string | number)[]; row?: number; col0?: number; nullEnd?: boolean } = {}): DiagramScene {
  const keys = o.keys ?? values.map((_, i) => i);
  const nodes = values.map((v, i) => ({ k: keys[i]!, v, tone: o.tones?.[String(keys[i])], col: (o.col0 ?? 0) + i, row: o.row ?? 0 }));
  const edges: DEdge[] = values.map((_, i) => ({ a: keys[i]!, b: i + 1 < values.length ? keys[i + 1]! : o.nullEnd === false ? undefined as never : null })).filter((e) => e.b !== undefined);
  return { t: "diagram", type: "list", name: o.name, nodes, edges, ptrs: Object.entries(o.ptrs ?? {}).map(([n, k]) => ({ n, k })) };
}

/** Binary tree from LeetCode level-order array (null = missing). Keys are the array indexes. */
export interface Tree { nodes: DNode[]; root: number | null; val: Record<number, number | string>; left: Record<number, number | null>; right: Record<number, number | null> }
export function tree(level: (number | string | null)[]): Tree {
  const nodes: DNode[] = [], val: Tree["val"] = {}, left: Tree["left"] = {}, right: Tree["right"] = {};
  if (!level.length || level[0] === null || level[0] === undefined) return { nodes, root: null, val, left, right };
  val[0] = level[0];
  const q: number[] = [0];
  let i = 1;
  while (q.length && i < level.length) {
    const cur = q.shift()!;
    const li = i++, ri = i++;
    left[cur] = null; right[cur] = null;
    if (li < level.length && level[li] !== null && level[li] !== undefined) { left[cur] = li; val[li] = level[li]!; q.push(li); }
    if (ri < level.length && level[ri] !== null && level[ri] !== undefined) { right[cur] = ri; val[ri] = level[ri]!; q.push(ri); }
  }
  Object.keys(val).forEach((k) => { const n = Number(k); if (left[n] === undefined) left[n] = null; if (right[n] === undefined) right[n] = null; nodes.push({ k: n, v: val[n]!, ch: [left[n] ?? null, right[n] ?? null] }); });
  return { nodes, root: 0, val, left, right };
}
export function treeScene(t: Tree, o: { name?: string; tones?: Record<string | number, Tone | undefined>; ptrs?: Record<string, number | null>; subs?: Record<number, string | number>; edgeTones?: Record<string, Tone> } = {}): DiagramScene {
  const nodes = t.nodes.map((n) => ({ ...n, tone: o.tones?.[n.k], sub: o.subs?.[n.k as number] !== undefined ? String(o.subs![n.k as number]) : undefined }));
  const edges: DEdge[] = [];
  t.nodes.forEach((n) => (n.ch ?? []).forEach((c) => { if (c !== null && c !== undefined) edges.push({ a: n.k, b: c, tone: o.edgeTones?.[`${n.k}>${c}`] }); }));
  return { t: "diagram", type: "tree", name: o.name, nodes, edges, root: t.root, ptrs: Object.entries(o.ptrs ?? {}).filter(([, k]) => k !== null && k !== undefined).map(([n, k]) => ({ n, k: k as number })) };
}
export function graph(nodes: { k: string | number; x: number; y: number; v?: string | number; tone?: Tone; sub?: string }[], edges: DEdge[], o: { name?: string; directed?: boolean; tones?: Record<string, Tone>; w?: number; h?: number; ptrs?: Record<string, string | number> } = {}): DiagramScene {
  return { t: "diagram", type: "graph", name: o.name, directed: o.directed, w: o.w, h: o.h, nodes: nodes.map((n) => ({ ...n, tone: n.tone ?? o.tones?.[String(n.k)] })), edges, ptrs: Object.entries(o.ptrs ?? {}).map(([n, k]) => ({ n, k })) };
}
/** Place n nodes on a circle for generic graphs. */
export function circle(n: number, w = 520, h = 260): { x: number; y: number }[] {
  const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 34;
  return Array.from({ length: n }, (_, i) => ({ x: Math.round(cx + r * 1.5 * Math.cos((2 * Math.PI * i) / n - Math.PI / 2)), y: Math.round(cy + r * Math.sin((2 * Math.PI * i) / n - Math.PI / 2)) }));
}

// ------------------------------------------------------------------ input parsing
export const parseNums = (s: string, fallback: number[], max = 14): number[] => {
  const out = s.split(/[\s,[\]]+/).filter(Boolean).map(Number).filter((n) => Number.isFinite(n));
  return out.length ? out.slice(0, max) : fallback;
};
export const parseStr = (s: string, fallback: string, max = 16): string => (s.trim() || fallback).slice(0, max);
export const parseNum = (s: string, fallback: number): number => { const n = Number(s.trim()); return Number.isFinite(n) && s.trim() !== "" ? n : fallback; };

export interface VizSpec {
  id: string;
  title: string;
  input?: { label: string; value: string };
  /** Returns the full trace for the (possibly edited) input. Must never throw for any string. */
  run: (input: string) => VizData;
}
