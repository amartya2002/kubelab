/** Visualization data model shared by tracers (TypeScript) and the iframe runtime (runtime.js). */
export type Tone = "cur" | "cmp" | "ok" | "bad" | "win" | "hot" | "vis" | "new" | "path" | "swap" | "dim";

export interface Cell { v: string | number | boolean | null; k?: string | number; tone?: Tone; tag?: string; i?: number | string; noIdx?: boolean }
export interface Ptr { n: string; i: number; tone?: Tone }
export interface Range { a: number; b: number; label?: string; tone?: Tone }

export interface ArrayScene { t: "array"; name?: string; cells: Cell[]; ptrs?: Ptr[]; ranges?: Range[]; bars?: boolean; style?: "chars" }
export interface MatrixScene { t: "matrix"; name?: string; rows: (Cell | string | number | null)[][]; rl?: (string | number)[]; cl?: (string | number)[]; size?: number }
export interface DNode { k: string | number; v?: string | number; tone?: Tone; sub?: string; ch?: (string | number | null)[]; x?: number; y?: number; col?: number; row?: number }
export interface DEdge { a: string | number; b: string | number | null; tone?: Tone; label?: string | number; dir?: boolean; dash?: boolean; id?: string }
export interface DiagramScene { t: "diagram"; type: "tree" | "list" | "graph"; name?: string; nodes: DNode[]; edges?: DEdge[]; root?: string | number | null; roots?: (string | number)[]; ptrs?: { n: string; k: string | number; tone?: Tone }[]; directed?: boolean; w?: number; h?: number }
export interface StackScene { t: "stack"; name?: string; items: Cell[]; dir?: "v" | "h"; label?: string; w?: number; min?: number }
export interface MapScene { t: "map"; name?: string; entries: { k: string | number; label?: string | number; v: string | number; tone?: Tone }[] }
export interface NoteScene { t: "note"; name?: string; text: string; tone?: Tone }
export type Scene = ArrayScene | MatrixScene | DiagramScene | StackScene | MapScene | NoteScene;

export interface VizFrame { cap: string; line?: string | number | (string | number)[]; scenes: Scene[]; vars?: Record<string, string | number | boolean | null | (string | number)[]> }

export interface VizData {
  title: string;
  code: string[];
  complexity?: string;
  frames: VizFrame[];
  dark?: boolean;
  input?: { label: string; value: string };
}
