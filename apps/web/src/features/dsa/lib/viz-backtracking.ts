import { arr, mat, note, parseNum, parseNums, stack, Trace } from "./viz-trace";
import type { VizSpec } from "./viz-trace";
import type { DEdge, DiagramScene, DNode, Tone } from "./viz-types";

export const subsetsViz: VizSpec = {
  id: "subsets", title: "Subsets — the backtracking decision tree", input: { label: "nums (max 4)", value: "1 2 3" },
  run(input) {
    const nums = [...new Set(parseNums(input, [1, 2, 3], 4))];
    const n = nums.length;
    const t = new Trace("Subsets", `
def subsets(nums):
    res, path = [], []
    def dfs(i):
        if i == len(nums):               # @leaf
            res.append(path[:])
            return
        path.append(nums[i])             # @choose
        dfs(i + 1)
        path.pop()                       # @undo
        dfs(i + 1)                       # @skip
    dfs(0)
    return res`, "O(n · 2ⁿ) time · O(n) space");
    const nodes: DNode[] = [{ k: "r", v: "{}", ch: [] }];
    const edges: DEdge[] = [];
    const tones: Record<string, Tone | undefined> = { r: "cur" as Tone | undefined };
    const result: string[] = [];
    const lab = (p: number[]) => (p.length ? `{${p.join(",")}}` : "{}");
    const scene = (): DiagramScene => ({ t: "diagram", type: "tree", name: "decision tree (left = take, right = skip)", root: "r", nodes: nodes.map((x) => ({ ...x, tone: tones[String(x.k)] })), edges: edges.map((e) => ({ ...e })) });
    const views = (path: number[]) => [scene(), arr(path, { name: "path (current choice)", noIdx: true }), arr(result, { name: "results", noIdx: true })];
    t.snap("Every element has two options: take it or skip it. The recursion explores all 2ⁿ combinations; undoing a choice (pop) lets the next branch start clean.", "choose", views([]), {});
    const rec = (i: number, path: number[], id: string) => {
      if (i === n) {
        tones[id] = "ok"; result.push(lab(path));
        t.snap(`Reached the end (i = ${n}). Record a COPY of the path: ${lab(path)}.`, "leaf", views(path), { path: lab(path) });
        return;
      }
      const take = id + "1", skip = id + "0";
      const parent = nodes.find((x) => x.k === id)!;
      // take branch
      nodes.push({ k: take, v: lab([...path, nums[i]!]), ch: [] }); edges.push({ a: id, b: take, label: `+${nums[i]}`, dir: true });
      parent.ch = [take, ...(parent.ch ?? []).filter((c) => c !== take)];
      tones[id] = "dim"; tones[take] = "cur";
      t.snap(`Choose ${nums[i]}: path becomes ${lab([...path, nums[i]!])}.`, "choose", views([...path, nums[i]!]), { i, choice: nums[i]! });
      rec(i + 1, [...path, nums[i]!], take);
      tones[take] = (tones[take] as Tone | undefined) === "ok" ? "ok" : "vis";
      // skip branch
      nodes.push({ k: skip, v: lab(path), ch: [] }); edges.push({ a: id, b: skip, label: "skip", dir: true });
      parent.ch = [...(parent.ch ?? []).filter((c) => c !== skip), skip];
      tones[skip] = "cur";
      t.snap(`Undo ${nums[i]} (pop) and take the other branch: skip it. Path is ${lab(path)} again.`, "undo", views(path), { i });
      rec(i + 1, path, skip);
      tones[skip] = (tones[skip] as Tone | undefined) === "ok" ? "ok" : "vis";
    };
    rec(0, [], "r");
    t.snap(`Done: ${result.length} subsets = 2^${n}.`, "skip", views([]), { count: result.length });
    return t.done(this.input);
  },
};

export const nQueensViz: VizSpec = {
  id: "n-queens", title: "N-Queens — place, test, backtrack", input: { label: "n (4-6)", value: "5" },
  run(input) {
    const n = Math.max(4, Math.min(6, Math.round(parseNum(input, 5))));
    const t = new Trace("N-Queens", `
def solve_n_queens(n):
    cols, d1, d2, queens = set(), set(), set(), []
    def dfs(r):
        if r == n:                                   # @solved
            return True
        for c in range(n):                           # @try
            if c in cols or (r - c) in d1 or (r + c) in d2:   # @attacked
                continue
            cols.add(c); d1.add(r - c); d2.add(r + c); queens.append(c)   # @place
            if dfs(r + 1):
                return True
            cols.remove(c); d1.remove(r - c); d2.remove(r + c); queens.pop()   # @undo
        return False
    dfs(0)`, "O(n!) time · O(n) space");
    const queens: number[] = [];
    const cols = new Set<number>(), d1 = new Set<number>(), d2 = new Set<number>();
    const board = (cur?: [number, number], bad = false) => {
      const rows: string[][] = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c): string => (queens[r] === c ? "♛" : "")));
      const tones: Record<string, Tone> = {};
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if (queens[r] === c) tones[`${r},${c}`] = "ok";
        else if (r >= queens.length && (cols.has(c) || d1.has(r - c) || d2.has(r + c))) tones[`${r},${c}`] = "dim";
      }
      if (cur) { rows[cur[0]]![cur[1]] = bad ? "✗" : "♛"; tones[`${cur[0]},${cur[1]}`] = bad ? "bad" : "cur"; }
      return mat(rows, { name: `${n}×${n} board`, tones, size: 44 });
    };
    t.snap(`Place ${n} queens so none attack. Strategy: one queen per row, choose the column, back up when stuck. Greyed squares are attacked by queens already placed.`, "try", [board(), arr([], { name: "columns chosen so far", noIdx: true })], {});
    let steps = 0;
    const dfs = (r: number): boolean => {
      if (r === n) { t.snap("All rows filled: a valid arrangement!", "solved", [board(), arr(queens, { name: "queen column per row", noIdx: true })], {}); return true; }
      for (let c = 0; c < n; c++) {
        if (steps++ > 330) return false;
        if (cols.has(c) || d1.has(r - c) || d2.has(r + c)) {
          const why = cols.has(c) ? "same column" : d1.has(r - c) ? "same ↘ diagonal" : "same ↙ diagonal";
          t.snap(`Row ${r}, column ${c}: attacked (${why}). Try the next column.`, "attacked", [board([r, c], true), arr(queens, { name: "queen column per row", noIdx: true })], { row: r, col: c });
          continue;
        }
        cols.add(c); d1.add(r - c); d2.add(r + c); queens.push(c);
        t.snap(`Row ${r}, column ${c} is safe: place a queen and move to row ${r + 1}.`, "place", [board(), arr(queens, { name: "queen column per row", noIdx: true })], { row: r, col: c });
        if (dfs(r + 1)) return true;
        cols.delete(c); d1.delete(r - c); d2.delete(r + c); queens.pop();
        t.snap(`Dead end below: remove the queen from row ${r}, column ${c} (backtrack) and continue with the next column.`, "undo", [board([r, c], true), arr(queens, { name: "queen column per row", noIdx: true })], { row: r, col: c });
      }
      if (r > 0) t.snap(`No column works in row ${r}. Return to row ${r - 1}.`, "try", [board(), arr(queens, { name: "queen column per row", noIdx: true })], { row: r });
      return false;
    };
    dfs(0);
    void note; void stack;
    return t.done(this.input);
  },
};

export const BACKTRACK_VIZ = [subsetsViz, nQueensViz];
