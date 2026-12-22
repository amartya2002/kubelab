import { arr, chain, list, note, parseNums, stack, tree, treeScene, Trace } from "./viz-trace";
import type { VizSpec } from "./viz-trace";
import type { DEdge, DNode, Tone } from "./viz-types";

export const mergeIntervals: VizSpec = {
  id: "merge-intervals", title: "Merge intervals — sort, then sweep", input: { label: "intervals a-b, comma separated", value: "1-3, 8-10, 2-6, 15-18, 17-20" },
  run(input) {
    const raw = input.split(/[,;]+/).map((p) => p.trim().split(/\s*-\s*/).map(Number)).filter((p) => p.length === 2 && p.every((x) => Number.isInteger(x) && x >= 0 && x <= 24) && p[0]! <= p[1]!) as [number, number][];
    const items = (raw.length ? raw : ([[1, 3], [8, 10], [2, 6], [15, 18], [17, 20]] as [number, number][])).slice(0, 8);
    const t = new Trace("Merge Intervals", `
def merge(intervals):
    intervals.sort(key=lambda x: x[0])   # @sort
    merged = []
    for start, end in intervals:         # @loop
        if merged and start <= merged[-1][1]:   # @overlap
            merged[-1][1] = max(merged[-1][1], end)   # @extend
        else:
            merged.append([start, end])  # @append
    return merged`, "O(n log n) time · O(n) space");
    const W = 25;
    // render intervals as a row of cells 0..24 where covered cells are coloured
    const line = (ivs: [number, number][], name: string, tone: Tone, cur?: [number, number]) => {
      const cells = Array.from({ length: W }, (_, i) => ({ v: ivs.some(([a, b]) => i >= a && i <= b) ? "" : "", k: "x" + i, tone: (cur && i >= cur[0] && i <= cur[1] ? "cur" : ivs.some(([a, b]) => i >= a && i <= b) ? tone : undefined) as Tone | undefined, i }));
      return { t: "array" as const, name, cells: cells.map((c) => ({ ...c, noIdx: c.i % 2 === 1 })), ptrs: [] };
    };
    const sorted = [...items].sort((a, b) => a[0] - b[0]);
    t.snap("Overlapping intervals can only be neighbours once they are sorted by start time. Cells show the number line 0..24.", "sort", [line(items, "input (unsorted)", "vis")], {});
    t.snap(`Sorted by start: ${sorted.map(([a, b]) => `[${a},${b}]`).join(" ")}.`, "sort", [line(sorted, "sorted by start", "vis")], {});
    const merged: [number, number][] = [];
    sorted.forEach(([s, e]) => {
      const last = merged[merged.length - 1];
      if (last && s <= last[1]) {
        t.snap(`[${s},${e}] starts at ${s} <= last end ${last[1]}: they overlap.`, "overlap", [line(merged, "merged so far", "ok", [s, e])], { start: s, end: e });
        last[1] = Math.max(last[1], e);
        t.snap(`Extend the last interval to end at max(${last[1]}, ${e}) = ${last[1]}.`, "extend", [line(merged, "merged so far", "ok")], {});
      } else {
        merged.push([s, e]);
        t.snap(`[${s},${e}] starts after the previous end: new separate interval.`, "append", [line(merged, "merged so far", "ok", [s, e])], {});
      }
    });
    t.snap(`Result: ${merged.map(([a, b]) => `[${a},${b}]`).join(" ")}.`, "append", [line(merged, "merged result", "ok")], {});
    void note; void chain;
    return t.done(this.input);
  },
};

export const jumpGame: VizSpec = {
  id: "jump-game", title: "Jump game — greedy farthest reach", input: { label: "nums", value: "2 3 1 1 4" },
  run(input) {
    const nums = parseNums(input, [2, 3, 1, 1, 4], 12).map((x) => Math.max(0, Math.round(x)));
    const t = new Trace("Jump Game", `
def can_jump(nums):
    farthest = 0                          # @init
    for i, jump in enumerate(nums):       # @loop
        if i > farthest:                  # @stuck
            return False
        farthest = max(farthest, i + jump)   # @reach
    return True`, "O(n) time · O(1) space");
    let farthest = 0;
    const view = (i: number, stuck = false) => arr(nums, { name: "jump lengths", tones: { ...Object.fromEntries(nums.map((_, k) => [k, k <= farthest ? "ok" : "dim"])), [i]: stuck ? "bad" : "cur" } as Record<number, Tone>, ptrs: { i }, ranges: [{ a: 0, b: Math.min(farthest, nums.length - 1), label: `reachable (farthest = ${farthest})`, tone: "ok" }] });
    t.snap("Instead of trying every jump, keep one number: the farthest index reachable so far. Everything up to it is reachable.", "init", [view(0)], { farthest });
    for (let i = 0; i < nums.length; i++) {
      if (i > farthest) { t.snap(`Index ${i} is beyond farthest = ${farthest}: it can never be reached. Return False.`, "stuck", [view(i, true)], { i, farthest }); return t.done(this.input); }
      const reach = i + nums[i]!;
      const old = farthest;
      farthest = Math.max(farthest, reach);
      t.snap(`At ${i}: jump ${nums[i]} reaches ${reach}. farthest = max(${old}, ${reach}) = ${farthest}.`, "reach", [view(i)], { i, farthest });
      if (farthest >= nums.length - 1) { t.snap(`Reach ${farthest} covers the last index ${nums.length - 1}: True.`, "reach", [view(i)], { farthest }); return t.done(this.input); }
    }
    return t.done(this.input);
  },
};

export const minHeap: VizSpec = {
  id: "min-heap", title: "Binary min-heap: push and pop", input: { label: "values to push", value: "5 3 8 1 9 2" },
  run(input) {
    const vals = parseNums(input, [5, 3, 8, 1, 9, 2], 9);
    const t = new Trace("Min-heap", `
def push(heap, x):
    heap.append(x)                        # @append
    i = len(heap) - 1
    while i > 0 and heap[(i - 1) // 2] > heap[i]:   # @up
        p = (i - 1) // 2
        heap[p], heap[i] = heap[i], heap[p]         # @swapup
        i = p

def pop(heap):
    top = heap[0]
    heap[0] = heap.pop()                  # @last
    i = 0
    while True:                           # @down
        l, r, m = 2*i + 1, 2*i + 2, i
        if l < len(heap) and heap[l] < heap[m]: m = l
        if r < len(heap) and heap[r] < heap[m]: m = r
        if m == i: break
        heap[i], heap[m] = heap[m], heap[i]         # @swapdown
        i = m
    return top`, "push/pop O(log n) · peek O(1)");
    const heap: number[] = [];
    const scene = (tones: Record<number, Tone> = {}) => {
      const nodes: DNode[] = heap.map((v, i) => ({ k: i, v, ch: [2 * i + 1 < heap.length ? 2 * i + 1 : null, 2 * i + 2 < heap.length ? 2 * i + 2 : null], tone: tones[i] }));
      const edges: DEdge[] = [];
      nodes.forEach((n) => (n.ch ?? []).forEach((c) => { if (c !== null) edges.push({ a: n.k, b: c }); }));
      return [{ t: "diagram" as const, type: "tree" as const, name: "heap as a tree (parent <= children)", nodes, edges, root: heap.length ? 0 : null }, arr(heap, { name: "heap as an array (children of i are 2i+1, 2i+2)", tones, keys: heap.map((_, i) => "h" + i) })];
    };
    t.snap("A min-heap keeps the smallest value at index 0. It is stored in a plain array: the children of index i live at 2i + 1 and 2i + 2.", "append", scene(), {});
    for (const x of vals) {
      heap.push(x);
      let i = heap.length - 1;
      t.snap(`Push ${x}: append at the end (index ${i}).`, "append", scene({ [i]: "cur" }), { x });
      while (i > 0 && heap[(i - 1) >> 1]! > heap[i]!) {
        const p = (i - 1) >> 1;
        t.snap(`Parent ${heap[p]} > ${heap[i]}: swap up.`, "up", scene({ [i]: "cmp", [p]: "cmp" }), {});
        [heap[p], heap[i]] = [heap[i]!, heap[p]!];
        t.snap(`Swapped. ${heap[p]} moves up to index ${p}.`, "swapup", scene({ [p]: "cur" }), {});
        i = p;
      }
    }
    t.snap(`All pushed. The minimum is ${heap[0]} at the root. Now pop the minimum.`, "last", scene({ 0: "ok" }), {});
    if (heap.length > 1) {
      const top = heap[0]!;
      heap[0] = heap.pop()!;
      let i = 0;
      t.snap(`Pop: remove ${top}, move the last element ${heap[0]} to the root, then sift it down.`, "last", scene({ 0: "cur" }), { popped: top });
      for (;;) {
        const l = 2 * i + 1, r = 2 * i + 2;
        let m = i;
        if (l < heap.length && heap[l]! < heap[m]!) m = l;
        if (r < heap.length && heap[r]! < heap[m]!) m = r;
        if (m === i) break;
        t.snap(`Child ${heap[m]} < ${heap[i]}: swap with the smaller child.`, "down", scene({ [i]: "cmp", [m]: "cmp" }), {});
        [heap[i], heap[m]] = [heap[m]!, heap[i]!];
        i = m;
        t.snap(`Swapped; continue from index ${i}.`, "swapdown", scene({ [i]: "cur" }), {});
      }
      t.snap(`Heap property restored. New minimum: ${heap[0]}.`, "down", scene({ 0: "ok" }), {});
    }
    void stack; void tree; void treeScene; void list;
    return t.done(this.input);
  },
};

export const floydCycle: VizSpec = {
  id: "floyd-cycle", title: "Floyd's tortoise and hare", input: { label: "cycle entry index (0-4, or -1 for none)", value: "2" },
  run(input) {
    const entry = Math.max(-1, Math.min(4, Math.round(Number(input) || 0)));
    const vals = [3, 2, 0, -4, 7, 9].slice(0, 6);
    const n = vals.length;
    const next: (number | null)[] = vals.map((_, i) => (i + 1 < n ? i + 1 : entry >= 0 ? entry : null));
    const t = new Trace("Linked List Cycle", `
def has_cycle(head):
    slow = fast = head                    # @init
    while fast and fast.next:             # @loop
        slow = slow.next                  # @slow
        fast = fast.next.next             # @fast
        if slow is fast:                  # @meet
            return True
    return False                          # @none`, "O(n) time · O(1) space");
    const nodes = vals.map((v, i) => ({ k: i, v, col: i, row: 0 }));
    const edges: DEdge[] = next.map((to, i) => ({ a: i, b: to }));
    const scene = (s: number | null, f: number | null, tones: Record<string, Tone> = {}) => {
      const ptrs: Record<string, number> = {};
      if (s !== null) ptrs.slow = s;
      if (f !== null) ptrs.fast = f;
      return list(nodes, edges, { ptrs, tones });
    };
    let s: number | null = 0, f: number | null = 0;
    t.snap(entry >= 0 ? `The tail points back to node ${entry}: there is a cycle. Two runners start together: slow moves 1 step, fast moves 2.` : "No cycle here: the tail points to null. Fast will fall off the end.", "init", [scene(s, f, { "0": "cur" })], {});
    for (let step = 0; step < 20; step++) {
      if (f === null || next[f] === null || next[f] === undefined) { t.snap("fast reached the end of the list: no cycle.", "none", [scene(s, null)], { cycle: false }); return t.done(this.input); }
      s = next[s!]!;
      t.snap(`slow moves one step to ${vals[s]}.`, "slow", [scene(s, f, { [s]: "cmp" })], {});
      f = next[next[f]!] ?? null;
      t.snap(f === null ? "fast moves two steps and falls off the end." : `fast moves two steps to ${vals[f]}.`, "fast", [scene(s, f, f !== null ? { [s]: "cmp", [f]: "hot" } : { [s]: "cmp" })], {});
      if (f === null) { t.snap("fast hit null: there is no cycle.", "none", [scene(s, null)], { cycle: false }); return t.done(this.input); }
      if (s === f) { t.snap(`slow and fast are on the same node (${vals[s]}). A cycle exists.`, "meet", [scene(s, f, { [s]: "ok" })], { cycle: true }); return t.done(this.input); }
    }
    return t.done(this.input);
  },
};

export const MORE_VIZ = [mergeIntervals, jumpGame, minHeap, floydCycle];
