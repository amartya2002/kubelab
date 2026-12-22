export type Difficulty = "easy" | "medium" | "hard";
export type ProblemList = "blind75" | "neetcode150" | "classic";

export const PATTERNS = [
  "Arrays & Hashing", "Two Pointers", "Sliding Window", "Stack", "Binary Search", "Linked List", "Trees", "Heap / Priority Queue",
  "Backtracking", "Tries", "Graphs", "Advanced Graphs", "1-D Dynamic Programming", "2-D Dynamic Programming", "Greedy", "Intervals", "Math & Geometry", "Bit Manipulation",
] as const;
export type Pattern = (typeof PATTERNS)[number];

/** One LeetCode-style problem with a full worked solution. Statements are paraphrased, not copied. */
export interface DsaProblem {
  /** URL slug, also the progress key. */
  id: string;
  /** LeetCode number, for cross-reference only. */
  n: number;
  title: string;
  difficulty: Difficulty;
  pattern: Pattern;
  lists: ProblemList[];
  statement: string;
  /** [input, output, why] */
  examples: [string, string, string?][];
  constraints: string[];
  /** Progressive hints, gentlest first. */
  hints: string[];
  /** Brute force first, then the improvement, as short steps. */
  approach: string[];
  /** The one idea that makes the problem click. */
  insight: string;
  time: string;
  space: string;
  /** Definitions given by the judge (ListNode, TreeNode...). Shown above the solution and executed before it. */
  setup?: string;
  /** Optimal Python solution with inline comments. */
  code: string;
  /** Naive solution and why it fails, optional. */
  brute?: { code: string; why: string };
  /** Executable checks: [python expression calling the solution, expected python literal]. Run in CI. */
  tests: [string, string][];
  pitfalls: string[];
  /** Related problem ids or follow-up twists. */
  followUps?: string[];
  /** Id of an interactive visualization in the viz registry. */
  viz?: string;
}
