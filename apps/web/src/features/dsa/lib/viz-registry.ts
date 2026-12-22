import type { VizSpec } from "./viz-trace";
import { SORTING } from "./viz-sorting";
import { HASHING } from "./viz-hashing";
import { PATTERNS_VIZ } from "./viz-patterns";
import { STRUCTURES } from "./viz-structures";
import { BACKTRACK_VIZ } from "./viz-backtracking";
import { GRAPH_VIZ } from "./viz-graphs";
import { DP_VIZ } from "./viz-dp";
import { MORE_VIZ } from "./viz-more";

const ALL: VizSpec[] = [...SORTING, ...HASHING, ...PATTERNS_VIZ, ...STRUCTURES, ...BACKTRACK_VIZ, ...GRAPH_VIZ, ...DP_VIZ, ...MORE_VIZ];
export const VIZ: Record<string, VizSpec> = Object.fromEntries(ALL.map((v) => [v.id, v]));
export const vizSpec = (id: string): VizSpec | undefined => VIZ[id];
