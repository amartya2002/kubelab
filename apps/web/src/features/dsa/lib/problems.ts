import type { DsaProblem } from "./problem-types";
import { ARRAYS } from "./problems-arrays";
import { WINDOWS } from "./problems-windows";
import { LISTS } from "./problems-lists";
import { TREES } from "./problems-trees";
import { BACKTRACKING, HEAPS, TRIES } from "./problems-search";
import { ADVANCED_GRAPHS, GRAPHS } from "./problems-graphs";
import { DP1, DP2 } from "./problems-dp";
import { BITS, GREEDY, INTERVALS, MATH } from "./problems-misc";

export const PROBLEMS: DsaProblem[] = [...ARRAYS, ...WINDOWS, ...LISTS, ...TREES, ...HEAPS, ...BACKTRACKING, ...TRIES, ...GRAPHS, ...ADVANCED_GRAPHS, ...DP1, ...DP2, ...GREEDY, ...INTERVALS, ...MATH, ...BITS];
export const problemById = (id: string) => PROBLEMS.find((p) => p.id === id);
