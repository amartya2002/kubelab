/**
 * Algorithm tracers. Each function really runs the algorithm and records a frame at every
 * meaningful step, so the animation is the actual execution, not a hand-drawn approximation.
 */

export type Tone = "active" | "compare" | "done" | "found" | "dim" | "window" | "swap" | "frontier" | "visited" | "path" | "hit";

export interface ArrayFrame {
  kind: "array";
  values: (number | string)[];
  tones?: Record<number, Tone>;
  pointers?: Record<string, number>;
  bars?: boolean;
  side?: { title: string; items: string[] }[];
  caption: string;
  code?: number;
}

export interface GridFrame {
  kind: "grid";
  rowLabels: string[];
  colLabels: string[];
  cells: (number | string | null)[][];
  active?: [number, number];
  deps?: [number, number][];
  path?: [number, number][];
  caption: string;
  code?: number;
  top?: { values: (number | string)[]; tones?: Record<number, Tone>; label?: string };
}

export interface GNode { id: string; x: number; y: number; label?: string; sub?: string }
export interface GraphFrame {
  kind: "graph";
  nodes: GNode[];
  edges: { from: string; to: string; label?: string; directed?: boolean; tone?: Tone }[];
  tones?: Record<string, Tone>;
  side?: { title: string; items: string[] }[];
  caption: string;
  code?: number;
  width?: number;
  height?: number;
}

export interface IntervalFrame {
  kind: "intervals";
  intervals: { start: number; end: number; label: string; tone?: Tone }[];
  max: number;
  cursor?: number;
  caption: string;
  code?: number;
}

export type Frame = ArrayFrame | GridFrame | GraphFrame | IntervalFrame;

// ------------------------------------------------------------------ sorting
export function bubbleSort(input: number[]): Frame[] {
  const a = [...input];
  const f: Frame[] = [{ kind: "array", bars: true, values: [...a], caption: "Bubble sort: repeatedly swap adjacent out-of-order pairs. Largest values 'bubble' to the end.", code: 0 }];
  const done = new Set<number>();
  const tonesDone = () => Object.fromEntries([...done].map((i) => [i, "done" as Tone]));
  for (let end = a.length - 1; end > 0; end--) {
    let swapped = false;
    for (let i = 0; i < end; i++) {
      f.push({ kind: "array", bars: true, values: [...a], tones: { ...tonesDone(), [i]: "compare", [i + 1]: "compare" }, pointers: { i, "i+1": i + 1 }, caption: `Compare a[${i}]=${a[i]} and a[${i + 1}]=${a[i + 1]}.`, code: 2 });
      if (a[i]! > a[i + 1]!) {
        [a[i], a[i + 1]] = [a[i + 1]!, a[i]!];
        swapped = true;
        f.push({ kind: "array", bars: true, values: [...a], tones: { ...tonesDone(), [i]: "swap", [i + 1]: "swap" }, pointers: { i, "i+1": i + 1 }, caption: `${a[i + 1]} > ${a[i]}, so swap them.`, code: 3 });
      }
    }
    done.add(end);
    if (!swapped) { for (let k = 0; k <= end; k++) done.add(k); f.push({ kind: "array", bars: true, values: [...a], tones: tonesDone(), caption: "No swaps in this pass: the array is sorted. Early exit makes best case O(n).", code: 4 }); return f; }
  }
  done.add(0);
  f.push({ kind: "array", bars: true, values: [...a], tones: tonesDone(), caption: "Sorted. O(n²) comparisons in the worst case.", code: 5 });
  return f;
}

export function insertionSort(input: number[]): Frame[] {
  const a = [...input];
  const f: Frame[] = [{ kind: "array", bars: true, values: [...a], tones: { 0: "done" }, caption: "Insertion sort: grow a sorted prefix; insert each new element into place, like sorting cards in your hand.", code: 0 }];
  for (let i = 1; i < a.length; i++) {
    const key = a[i]!;
    let j = i - 1;
    f.push({ kind: "array", bars: true, values: [...a], tones: { ...range(0, i - 1, "done"), [i]: "active" }, pointers: { key: i }, caption: `Take key=${key}. Shift larger elements of the sorted prefix right.`, code: 1 });
    while (j >= 0 && a[j]! > key) {
      a[j + 1] = a[j]!;
      a[j] = key;
      f.push({ kind: "array", bars: true, values: [...a], tones: { ...range(0, i, "done"), [j]: "active", [j + 1]: "swap" }, pointers: { j }, caption: `${a[j + 1]} > ${key}: shift it right.`, code: 3 });
      j--;
    }
    f.push({ kind: "array", bars: true, values: [...a], tones: range(0, i, "done"), caption: `Inserted ${key}. Prefix [0..${i}] is sorted.`, code: 4 });
  }
  f.push({ kind: "array", bars: true, values: [...a], tones: range(0, a.length - 1, "done"), caption: "Sorted. O(n²) worst, O(n) on nearly sorted input — great for small or almost-sorted data.", code: 5 });
  return f;
}

export function quickSort(input: number[]): Frame[] {
  const a = [...input];
  const f: Frame[] = [{ kind: "array", bars: true, values: [...a], caption: "Quick sort: pick a pivot, partition smaller left / larger right, recurse on both sides.", code: 0 }];
  const done = new Set<number>();
  const base = () => Object.fromEntries([...done].map((i) => [i, "done" as Tone]));
  const qs = (lo: number, hi: number) => {
    if (lo > hi) return;
    if (lo === hi) { done.add(lo); return; }
    const pivot = a[hi]!;
    let i = lo;
    f.push({ kind: "array", bars: true, values: [...a], tones: { ...base(), ...range(lo, hi - 1, "window"), [hi]: "found" }, pointers: { lo, hi }, caption: `Partition [${lo}..${hi}] around pivot ${pivot} (last element).`, code: 1 });
    for (let j = lo; j < hi; j++) {
      f.push({ kind: "array", bars: true, values: [...a], tones: { ...base(), [j]: "compare", [hi]: "found", ...(i < j ? { [i]: "active" } : {}) }, pointers: { i, j }, caption: `Is ${a[j]} < ${pivot}?`, code: 3 });
      if (a[j]! < pivot) {
        [a[i], a[j]] = [a[j]!, a[i]!];
        f.push({ kind: "array", bars: true, values: [...a], tones: { ...base(), [i]: "swap", [j]: "swap", [hi]: "found" }, pointers: { i, j }, caption: `Yes: swap into the 'smaller' zone at i=${i}, then i++.`, code: 4 });
        i++;
      }
    }
    [a[i], a[hi]] = [a[hi]!, a[i]!];
    done.add(i);
    f.push({ kind: "array", bars: true, values: [...a], tones: { ...base(), [i]: "done" }, pointers: { pivot: i }, caption: `Place pivot ${pivot} at index ${i}: everything left is smaller, right is larger. It's final.`, code: 6 });
    qs(lo, i - 1);
    qs(i + 1, hi);
  };
  qs(0, a.length - 1);
  f.push({ kind: "array", bars: true, values: [...a], tones: range(0, a.length - 1, "done"), caption: "Sorted. Average O(n log n); worst O(n²) with bad pivots (sorted input + last-element pivot).", code: 7 });
  return f;
}

export function mergeSort(input: number[]): Frame[] {
  const a = [...input];
  const f: Frame[] = [{ kind: "array", bars: true, values: [...a], caption: "Merge sort: split in halves until size 1, then merge sorted halves. Always O(n log n), stable, needs O(n) extra space.", code: 0 }];
  const ms = (lo: number, hi: number) => {
    if (lo >= hi) return;
    const mid = (lo + hi) >> 1;
    ms(lo, mid);
    ms(mid + 1, hi);
    const left = a.slice(lo, mid + 1), right = a.slice(mid + 1, hi + 1);
    f.push({ kind: "array", bars: true, values: [...a], tones: { ...range(lo, mid, "window"), ...range(mid + 1, hi, "compare") }, caption: `Merge sorted [${left.join(",")}] and [${right.join(",")}].`, code: 3 });
    let i = 0, j = 0, k = lo;
    while (i < left.length || j < right.length) {
      if (j >= right.length || (i < left.length && left[i]! <= right[j]!)) a[k++] = left[i++]!;
      else a[k++] = right[j++]!;
      f.push({ kind: "array", bars: true, values: [...a], tones: { ...range(lo, k - 1, "done"), [k - 1]: "active" }, caption: `Write the smaller head (${a[k - 1]}) into position ${k - 1}.`, code: 4 });
    }
  };
  ms(0, a.length - 1);
  f.push({ kind: "array", bars: true, values: [...a], tones: range(0, a.length - 1, "done"), caption: "Sorted. log n levels × O(n) merging per level = O(n log n).", code: 5 });
  return f;
}

// ------------------------------------------------------------------ searching & pointers
export function binarySearch(sorted: number[], target: number): Frame[] {
  const f: Frame[] = [{ kind: "array", values: sorted, caption: `Binary search for ${target}. The array is sorted, so each comparison discards half of the remaining range.`, code: 0 }];
  let lo = 0, hi = sorted.length - 1, steps = 0;
  while (lo <= hi) {
    const mid = lo + ((hi - lo) >> 1);
    steps++;
    f.push({ kind: "array", values: sorted, tones: { ...range(0, lo - 1, "dim"), ...range(hi + 1, sorted.length - 1, "dim"), ...range(lo, hi, "window"), [mid]: "active" }, pointers: { lo, mid, hi }, caption: `Step ${steps}: mid = ${mid}, a[mid] = ${sorted[mid]}. Compare with ${target}.`, code: 2 });
    if (sorted[mid] === target) {
      f.push({ kind: "array", values: sorted, tones: { [mid]: "found" }, pointers: { mid }, caption: `Found ${target} at index ${mid} in ${steps} steps (linear scan could take ${sorted.length}).`, code: 3 });
      return f;
    }
    if (sorted[mid]! < target) { lo = mid + 1; f.push({ kind: "array", values: sorted, tones: { ...range(0, mid, "dim") }, pointers: { lo, hi }, caption: `${sorted[mid]} < ${target}: target must be right of mid. lo = ${lo}.`, code: 4 }); }
    else { hi = mid - 1; f.push({ kind: "array", values: sorted, tones: { ...range(mid, sorted.length - 1, "dim") }, pointers: { lo, hi }, caption: `${sorted[mid]} > ${target}: target must be left of mid. hi = ${hi}.`, code: 5 }); }
  }
  f.push({ kind: "array", values: sorted, tones: range(0, sorted.length - 1, "dim"), caption: `lo > hi: ${target} is not present. lo=${lo} is where it would be inserted.`, code: 6 });
  return f;
}

export function twoPointerSum(sorted: number[], target: number): Frame[] {
  const f: Frame[] = [{ kind: "array", values: sorted, caption: `Find two numbers that add up to ${target} in a sorted array. Start pointers at both ends.`, code: 0 }];
  let l = 0, r = sorted.length - 1;
  while (l < r) {
    const s = sorted[l]! + sorted[r]!;
    f.push({ kind: "array", values: sorted, tones: { ...range(0, l - 1, "dim"), ...range(r + 1, sorted.length - 1, "dim"), [l]: "active", [r]: "active" }, pointers: { L: l, R: r }, caption: `${sorted[l]} + ${sorted[r]} = ${s}.`, code: 2 });
    if (s === target) { f.push({ kind: "array", values: sorted, tones: { [l]: "found", [r]: "found" }, pointers: { L: l, R: r }, caption: `Found it: indices ${l} and ${r}. O(n) time, O(1) space.`, code: 3 }); return f; }
    if (s < target) { l++; f.push({ kind: "array", values: sorted, tones: { [l - 1]: "dim" }, pointers: { L: l, R: r }, caption: `Sum too small. Only moving L right can increase it.`, code: 4 }); }
    else { r--; f.push({ kind: "array", values: sorted, tones: { [r + 1]: "dim" }, pointers: { L: l, R: r }, caption: `Sum too big. Only moving R left can decrease it.`, code: 5 }); }
  }
  f.push({ kind: "array", values: sorted, caption: "Pointers met: no pair exists.", code: 6 });
  return f;
}

export function slidingWindowLongestUnique(s: string): Frame[] {
  const chars = s.split("");
  const f: Frame[] = [{ kind: "array", values: chars, caption: `Longest substring without repeating characters in "${s}". Expand the right edge; shrink the left edge when a duplicate enters.`, code: 0 }];
  const last = new Map<string, number>();
  let l = 0, best = 0, bestL = 0;
  for (let r = 0; r < chars.length; r++) {
    const c = chars[r]!;
    if (last.has(c) && last.get(c)! >= l) {
      const old = l;
      l = last.get(c)! + 1;
      f.push({ kind: "array", values: chars, tones: { ...range(old, l - 1, "dim"), ...range(l, r - 1, "window"), [r]: "swap" }, pointers: { L: l, R: r }, side: [{ title: "last seen", items: [...last].map(([k, v]) => `${k}→${v}`) }], caption: `'${c}' already in window (at ${last.get(c)}). Jump L to ${l}.`, code: 3 });
    }
    last.set(c, r);
    if (r - l + 1 > best) { best = r - l + 1; bestL = l; }
    f.push({ kind: "array", values: chars, tones: { ...range(l, r, "window"), [r]: "active" }, pointers: { L: l, R: r }, side: [{ title: "last seen", items: [...last].map(([k, v]) => `${k}→${v}`) }, { title: "best", items: [`${best} "${s.slice(bestL, bestL + best)}"`] }], caption: `Window "${s.slice(l, r + 1)}" (length ${r - l + 1}). Best so far: ${best}.`, code: 5 });
  }
  f.push({ kind: "array", values: chars, tones: range(bestL, bestL + best - 1, "found"), caption: `Answer: ${best} ("${s.slice(bestL, bestL + best)}"). Each character enters and leaves the window at most once: O(n).`, code: 6 });
  return f;
}

export function hashTwoSum(nums: number[], target: number): Frame[] {
  const f: Frame[] = [{ kind: "array", values: nums, caption: `Two Sum (unsorted) for target ${target}. For each number, ask the hash map: have I seen target − x?`, code: 0 }];
  const seen = new Map<number, number>();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i]!;
    f.push({ kind: "array", values: nums, tones: { [i]: "active" }, pointers: { i }, side: [{ title: "seen {value: index}", items: [...seen].map(([k, v]) => `${k}: ${v}`) }], caption: `x = ${nums[i]}. Need ${need}. Look it up in O(1).`, code: 2 });
    if (seen.has(need)) {
      f.push({ kind: "array", values: nums, tones: { [i]: "found", [seen.get(need)!]: "found" }, side: [{ title: "seen {value: index}", items: [...seen].map(([k, v]) => `${k}: ${v}`) }], caption: `Hit! ${need} was at index ${seen.get(need)}. Answer [${seen.get(need)}, ${i}]. One pass: O(n) time, O(n) space.`, code: 3 });
      return f;
    }
    seen.set(nums[i]!, i);
    f.push({ kind: "array", values: nums, tones: { [i]: "visited" }, side: [{ title: "seen {value: index}", items: [...seen].map(([k, v]) => `${k}: ${v}`) }], caption: `Miss. Store ${nums[i]} → ${i} and move on.`, code: 4 });
  }
  f.push({ kind: "array", values: nums, caption: "No pair found.", code: 5 });
  return f;
}

export function nextGreater(nums: number[]): Frame[] {
  const res: (number | string)[] = nums.map(() => "?");
  const stack: number[] = [];
  const f: Frame[] = [{ kind: "array", values: nums, side: [{ title: "result", items: res.map(String) }], caption: "Next Greater Element with a monotonic (decreasing) stack of indices still waiting for their answer.", code: 0 }];
  for (let i = 0; i < nums.length; i++) {
    f.push({ kind: "array", values: nums, tones: { [i]: "active", ...Object.fromEntries(stack.map((s) => [s, "window" as Tone])) }, pointers: { i }, side: [{ title: "stack (bottom→top)", items: stack.map((s) => `${nums[s]}@${s}`) }, { title: "result", items: res.map(String) }], caption: `Current ${nums[i]}. Pop every waiting index whose value is smaller.`, code: 2 });
    while (stack.length && nums[stack[stack.length - 1]!]! < nums[i]!) {
      const j = stack.pop()!;
      res[j] = nums[i]!;
      f.push({ kind: "array", values: nums, tones: { [i]: "active", [j]: "found" }, side: [{ title: "stack (bottom→top)", items: stack.map((s) => `${nums[s]}@${s}`) }, { title: "result", items: res.map(String) }], caption: `${nums[j]} < ${nums[i]}: next greater of index ${j} is ${nums[i]}. Pop.`, code: 3 });
    }
    stack.push(i);
  }
  for (const j of stack) res[j] = -1;
  f.push({ kind: "array", values: nums, side: [{ title: "result", items: res.map(String) }], caption: "Leftover indices have no greater element (−1). Each index is pushed and popped once: O(n).", code: 5 });
  return f;
}

export function validParens(s: string): Frame[] {
  const chars = s.split("");
  const pairs: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
  const stack: string[] = [];
  const f: Frame[] = [{ kind: "array", values: chars, caption: `Valid parentheses for "${s}": push openers; each closer must match the top of the stack.`, code: 0 }];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]!;
    if (!pairs[c]) {
      stack.push(c);
      f.push({ kind: "array", values: chars, tones: { [i]: "active" }, pointers: { i }, side: [{ title: "stack", items: [...stack] }], caption: `'${c}' opens: push.`, code: 2 });
    } else if (stack[stack.length - 1] === pairs[c]) {
      stack.pop();
      f.push({ kind: "array", values: chars, tones: { [i]: "found" }, pointers: { i }, side: [{ title: "stack", items: [...stack] }], caption: `'${c}' matches top '${pairs[c]}': pop.`, code: 3 });
    } else {
      f.push({ kind: "array", values: chars, tones: { [i]: "swap" }, pointers: { i }, side: [{ title: "stack", items: [...stack] }], caption: `'${c}' does not match top '${stack[stack.length - 1] ?? "empty"}': invalid.`, code: 4 });
      return f;
    }
  }
  f.push({ kind: "array", values: chars, tones: stack.length ? {} : range(0, chars.length - 1, "done"), side: [{ title: "stack", items: [...stack] }], caption: stack.length ? "Unclosed openers remain: invalid." : "Stack empty at the end: valid!", code: 5 });
  return f;
}

// ------------------------------------------------------------------ linked list
export function reverseList(vals: number[]): Frame[] {
  const n = vals.length;
  const nodes: GNode[] = [...vals.map((v, i) => ({ id: `n${i}`, x: 70 + i * 95, y: 90, label: String(v) })), { id: "null", x: 70 + n * 95, y: 90, label: "∅" }];
  const next = vals.map((_, i) => (i + 1 < n ? `n${i + 1}` : "null"));
  const edges = () => next.map((to, i) => ({ from: `n${i}`, to, directed: true })).filter((e) => e.to !== "none");
  const f: Frame[] = [{ kind: "graph", nodes, edges: edges(), caption: "Reverse a singly linked list in place with three pointers: prev, curr, next.", code: 0, height: 170 }];
  let prev = "null", curr = 0;
  const sub = (p: string, c: number) => Object.fromEntries([[p, "visited"], [`n${c}`, "active"]]) as Record<string, Tone>;
  const reversedNext: (string | null)[] = vals.map(() => null);
  while (curr < n) {
    const nx = next[curr]!;
    f.push({ kind: "graph", nodes, edges: edgesWith(next, reversedNext, curr), tones: sub(prev, curr), side: [{ title: "pointers", items: [`prev = ${label(prev, vals)}`, `curr = ${vals[curr]}`, `next = ${label(nx, vals)}`] }], caption: `Save next = ${label(nx, vals)} before we overwrite curr.next.`, code: 2, height: 170 });
    reversedNext[curr] = prev;
    f.push({ kind: "graph", nodes, edges: edgesWith(next, reversedNext, curr + 1), tones: { ...sub(prev, curr), [`n${curr}`]: "swap" }, side: [{ title: "pointers", items: [`prev = ${label(prev, vals)}`, `curr = ${vals[curr]}`] }], caption: `Point ${vals[curr]}.next back to ${label(prev, vals)}.`, code: 3, height: 170 });
    prev = `n${curr}`;
    curr++;
  }
  f.push({ kind: "graph", nodes, edges: edgesWith(next, reversedNext, n), tones: { [prev]: "found" }, caption: `Done. New head is ${label(prev, vals)}. O(n) time, O(1) space.`, code: 5, height: 170 });
  return f;
}
const label = (id: string, vals: number[]) => (id === "null" ? "null" : String(vals[Number(id.slice(1))]));
function edgesWith(next: string[], rev: (string | null)[], upto: number) {
  return next.map((to, i) => i < upto && rev[i] ? { from: `n${i}`, to: rev[i]!, directed: true, tone: "path" as Tone } : { from: `n${i}`, to, directed: true }).filter((e) => !(e.to === "null" && e.tone === undefined && false));
}

// ------------------------------------------------------------------ trees
interface TNode { v: number; l?: TNode; r?: TNode; id: string; x: number; y: number }
function bst(values: number[]): TNode | undefined {
  let root: TNode | undefined;
  values.forEach((v, i) => {
    const node: TNode = { v, id: `t${i}`, x: 0, y: 0 };
    if (!root) { root = node; return; }
    let c = root;
    for (;;) {
      if (v < c.v) { if (!c.l) { c.l = node; break; } c = c.l; } else { if (!c.r) { c.r = node; break; } c = c.r; }
    }
  });
  const place = (n: TNode | undefined, depth: number, lo: number, hi: number) => { if (!n) return; n.x = (lo + hi) / 2; n.y = 40 + depth * 70; place(n.l, depth + 1, lo, n.x); place(n.r, depth + 1, n.x, hi); };
  place(root, 0, 20, 620);
  return root;
}
function treeGraph(root: TNode | undefined) {
  const nodes: GNode[] = [], edges: GraphFrame["edges"] = [];
  const walk = (n?: TNode) => { if (!n) return; nodes.push({ id: n.id, x: n.x, y: n.y, label: String(n.v) }); for (const c of [n.l, n.r]) if (c) { edges.push({ from: n.id, to: c.id }); walk(c); } };
  walk(root);
  return { nodes, edges };
}

export function treeTraversal(values: number[], order: "bfs" | "inorder" | "preorder" | "postorder"): Frame[] {
  const root = bst(values);
  const { nodes, edges } = treeGraph(root);
  const out: number[] = [];
  const tones: Record<string, Tone> = {};
  const names = { bfs: "Level-order (BFS) with a queue", inorder: "In-order DFS (left, node, right) — yields sorted order on a BST", preorder: "Pre-order DFS (node, left, right) — copy/serialize a tree", postorder: "Post-order DFS (left, right, node) — delete/aggregate children first" };
  const f: Frame[] = [{ kind: "graph", nodes, edges, caption: `${names[order]}. Tree built by inserting [${values.join(", ")}] into a BST.`, code: 0, height: 330 }];
  const visit = (n: TNode, extra: { title: string; items: string[] }[] = []) => {
    out.push(n.v);
    tones[n.id] = "visited";
    f.push({ kind: "graph", nodes, edges, tones: { ...tones, [n.id]: "active" }, side: [...extra, { title: "output", items: out.map(String) }], caption: `Visit ${n.v}.`, code: 2, height: 330 });
  };
  if (order === "bfs") {
    const q: TNode[] = root ? [root] : [];
    while (q.length) {
      const n = q.shift()!;
      for (const c of [n.l, n.r]) if (c) { q.push(c); tones[c.id] = "frontier"; }
      visit(n, [{ title: "queue", items: q.map((x) => String(x.v)) }]);
    }
  } else {
    const stackNames: string[] = [];
    const dfs = (n?: TNode) => {
      if (!n) return;
      stackNames.push(String(n.v));
      f.push({ kind: "graph", nodes, edges, tones: { ...tones, [n.id]: "frontier" }, side: [{ title: "call stack", items: [...stackNames] }, { title: "output", items: out.map(String) }], caption: `Enter ${n.v}.`, code: 1, height: 330 });
      if (order === "preorder") visit(n);
      dfs(n.l);
      if (order === "inorder") visit(n);
      dfs(n.r);
      if (order === "postorder") visit(n);
      stackNames.pop();
    };
    dfs(root);
  }
  f.push({ kind: "graph", nodes, edges, tones, side: [{ title: "output", items: out.map(String) }], caption: `Done: ${out.join(" → ")}. Every node visited once: O(n).`, code: 3, height: 330 });
  return f;
}

export function heapInsert(values: number[]): Frame[] {
  const h: number[] = [];
  const f: Frame[] = [];
  const pos = (i: number) => { const d = Math.floor(Math.log2(i + 1)); const idx = i - (2 ** d - 1); const span = 600 / 2 ** d; return { x: 20 + span * idx + span / 2, y: 40 + d * 70 }; };
  const snap = (tones: Record<string, Tone>, caption: string, code: number) => {
    const nodes = h.map((v, i) => ({ id: `h${i}`, ...pos(i), label: String(v), sub: `[${i}]` }));
    const edges = h.map((_, i) => i).filter((i) => i > 0).map((i) => ({ from: `h${(i - 1) >> 1}`, to: `h${i}` }));
    f.push({ kind: "graph", nodes, edges, tones, side: [{ title: "array view", items: h.map((v, i) => `[${i}] ${v}`) }], caption, code, height: 320 });
  };
  for (const v of values) {
    h.push(v);
    let i = h.length - 1;
    snap({ [`h${i}`]: "active" }, `Insert ${v} at the end (index ${i}).`, 1);
    while (i > 0 && h[(i - 1) >> 1]! > h[i]!) {
      const p = (i - 1) >> 1;
      snap({ [`h${i}`]: "compare", [`h${p}`]: "compare" }, `Parent ${h[p]} > ${h[i]}: swap (sift up).`, 2);
      [h[p], h[i]] = [h[i]!, h[p]!];
      i = p;
      snap({ [`h${i}`]: "swap" }, `Moved ${h[i]} up to index ${i}.`, 3);
    }
    snap({ [`h${i}`]: "done", h0: "found" }, `Heap property holds. Min is always at the root: ${h[0]}.`, 4);
  }
  return f;
}

export function trieInsert(words: string[]): Frame[] {
  interface T { id: string; ch: string; kids: Map<string, T>; end: boolean; depth: number }
  let counter = 0;
  const root: T = { id: "r", ch: "•", kids: new Map(), end: false, depth: 0 };
  const f: Frame[] = [];
  const layout = () => {
    const nodes: GNode[] = [], edges: GraphFrame["edges"] = [];
    let leaf = 0;
    const place = (t: T): number => {
      const xs = [...t.kids.values()].map(place);
      const x = xs.length ? (xs[0]! + xs[xs.length - 1]!) / 2 : 40 + 55 * leaf++;
      nodes.push({ id: t.id, x, y: 35 + t.depth * 60, label: t.ch, sub: t.end ? "end" : undefined });
      for (const k of t.kids.values()) edges.push({ from: t.id, to: k.id });
      return x;
    };
    place(root);
    return { nodes, edges };
  };
  for (const w of words) {
    let cur = root;
    const path: string[] = [root.id];
    for (const ch of w) {
      let nx = cur.kids.get(ch);
      const created = !nx;
      if (!nx) { nx = { id: `n${counter++}`, ch, kids: new Map(), end: false, depth: cur.depth + 1 }; cur.kids.set(ch, nx); }
      cur = nx;
      path.push(cur.id);
      const g = layout();
      f.push({ kind: "graph", ...g, tones: Object.fromEntries(path.map((p) => [p, "path" as Tone]).concat([[cur.id, created ? "active" : "hit"]])), caption: `"${w}": '${ch}' ${created ? "is new → create node" : "already exists → reuse (shared prefix)"}.`, code: created ? 2 : 1, height: 360 });
    }
    cur.end = true;
    const g = layout();
    f.push({ kind: "graph", ...g, tones: { [cur.id]: "found" }, caption: `Mark end of word "${w}". Insert/search cost O(length of word), independent of how many words are stored.`, code: 3, height: 360 });
  }
  return f;
}

// ------------------------------------------------------------------ graphs
export const sampleGraph = {
  nodes: [
    { id: "A", x: 80, y: 70 }, { id: "B", x: 230, y: 40 }, { id: "C", x: 230, y: 170 }, { id: "D", x: 390, y: 60 },
    { id: "E", x: 390, y: 190 }, { id: "F", x: 540, y: 120 }, { id: "G", x: 90, y: 230 },
  ] as GNode[],
  edges: [["A", "B", 4], ["A", "C", 2], ["B", "C", 1], ["B", "D", 5], ["C", "E", 8], ["C", "D", 8], ["D", "E", 2], ["D", "F", 6], ["E", "F", 3], ["A", "G", 7], ["G", "C", 3]] as [string, string, number][],
};
function adj(directed = false) {
  const m = new Map<string, { to: string; w: number }[]>();
  for (const n of sampleGraph.nodes) m.set(n.id, []);
  for (const [a, b, w] of sampleGraph.edges) { m.get(a)!.push({ to: b, w }); if (!directed) m.get(b)!.push({ to: a, w }); }
  for (const list of m.values()) list.sort((x, y) => x.to.localeCompare(y.to));
  return m;
}

export function graphSearch(kind: "bfs" | "dfs", start = "A"): Frame[] {
  const g = adj();
  const nodes = sampleGraph.nodes.map((n) => ({ ...n, label: n.id }));
  const baseEdges = sampleGraph.edges.map(([a, b]) => ({ from: a, to: b }));
  const tones: Record<string, Tone> = {};
  const used = new Set<string>();
  const edges = () => baseEdges.map((e) => (used.has(`${e.from}${e.to}`) || used.has(`${e.to}${e.from}`) ? { ...e, tone: "path" as Tone } : e));
  const order: string[] = [];
  const f: Frame[] = [{ kind: "graph", nodes, edges: edges(), caption: kind === "bfs" ? "BFS explores in rings of increasing distance using a FIFO queue — gives shortest paths in unweighted graphs." : "DFS goes as deep as possible first using a stack (or recursion), then backtracks.", code: 0 }];
  const seen = new Set([start]);
  const box: string[] = [start];
  tones[start] = "frontier";
  while (box.length) {
    const u = kind === "bfs" ? box.shift()! : box.pop()!;
    if (kind === "dfs" && order.includes(u)) continue;
    order.push(u);
    tones[u] = "visited";
    f.push({ kind: "graph", nodes, edges: edges(), tones: { ...tones, [u]: "active" }, side: [{ title: kind === "bfs" ? "queue" : "stack", items: [...box] }, { title: "visit order", items: [...order] }], caption: `${kind === "bfs" ? "Dequeue" : "Pop"} ${u} and visit it.`, code: 2 });
    const neighbours = kind === "dfs" ? [...g.get(u)!].reverse() : g.get(u)!;
    for (const { to } of neighbours) {
      if (kind === "bfs" ? seen.has(to) : order.includes(to)) continue;
      if (kind === "bfs") seen.add(to);
      box.push(to);
      used.add(`${u}${to}`);
      tones[to] = "frontier";
      f.push({ kind: "graph", nodes, edges: edges(), tones: { ...tones, [u]: "active", [to]: "compare" }, side: [{ title: kind === "bfs" ? "queue" : "stack", items: [...box] }, { title: "visit order", items: [...order] }], caption: `Discover neighbour ${to}: ${kind === "bfs" ? "mark seen and enqueue" : "push"}.`, code: 3 });
    }
  }
  f.push({ kind: "graph", nodes, edges: edges(), tones, side: [{ title: "visit order", items: order }], caption: `Done: ${order.join(" → ")}. O(V + E).`, code: 4 });
  return f;
}

export function dijkstra(start = "A"): Frame[] {
  const g = adj();
  const nodes = () => sampleGraph.nodes.map((n) => ({ ...n, label: n.id, sub: dist[n.id] === Infinity ? "∞" : String(dist[n.id]) }));
  const dist: Record<string, number> = Object.fromEntries(sampleGraph.nodes.map((n) => [n.id, Infinity]));
  const prev: Record<string, string> = {};
  const baseEdges = sampleGraph.edges.map(([a, b, w]) => ({ from: a, to: b, label: String(w) }));
  const edges = () => baseEdges.map((e) => (prev[e.to] === e.from || prev[e.from] === e.to ? { ...e, tone: "path" as Tone } : e));
  dist[start] = 0;
  const doneSet = new Set<string>();
  const f: Frame[] = [{ kind: "graph", nodes: nodes(), edges: edges(), caption: "Dijkstra: always finalize the unvisited node with the smallest known distance (min-heap), then relax its edges.", code: 0 }];
  for (;;) {
    let u: string | null = null;
    for (const n of sampleGraph.nodes) if (!doneSet.has(n.id) && dist[n.id]! < Infinity && (u === null || dist[n.id]! < dist[u]!)) u = n.id;
    if (u === null) break;
    doneSet.add(u);
    const tones = (): Record<string, Tone> => Object.fromEntries(sampleGraph.nodes.map((n) => [n.id, doneSet.has(n.id) ? "visited" : dist[n.id]! < Infinity ? "frontier" : "dim"]));
    f.push({ kind: "graph", nodes: nodes(), edges: edges(), tones: { ...tones(), [u]: "active" }, side: [{ title: "heap (dist, node)", items: sampleGraph.nodes.filter((n) => !doneSet.has(n.id) && dist[n.id]! < Infinity).map((n) => `${dist[n.id]} ${n.id}`).sort((a, b) => parseInt(a) - parseInt(b)) }], caption: `Pop ${u} with distance ${dist[u]} — final, no shorter path can exist (all weights ≥ 0).`, code: 2 });
    for (const { to, w } of g.get(u)!) {
      if (doneSet.has(to)) continue;
      const nd = dist[u]! + w;
      if (nd < dist[to]!) {
        const old = dist[to];
        dist[to] = nd;
        prev[to] = u;
        f.push({ kind: "graph", nodes: nodes(), edges: edges(), tones: { ...tones(), [u]: "active", [to]: "swap" }, caption: `Relax ${u}→${to}: ${dist[u]} + ${w} = ${nd} < ${old === Infinity ? "∞" : old}. Update.`, code: 4 });
      } else {
        f.push({ kind: "graph", nodes: nodes(), edges: edges(), tones: { ...tones(), [u]: "active", [to]: "compare" }, caption: `${u}→${to}: ${dist[u]} + ${w} = ${nd} is not better than ${dist[to]}. Skip.`, code: 3 });
      }
    }
  }
  f.push({ kind: "graph", nodes: nodes(), edges: edges(), tones: Object.fromEntries(sampleGraph.nodes.map((n) => [n.id, "visited" as Tone])), caption: "Shortest-path tree (highlighted). O((V + E) log V) with a binary heap.", code: 5 });
  return f;
}

export function topoSort(): Frame[] {
  const nodes: GNode[] = [
    { id: "base-image", x: 70, y: 60 }, { id: "deps", x: 70, y: 190 }, { id: "build", x: 240, y: 120 }, { id: "unit-test", x: 400, y: 50 },
    { id: "scan", x: 400, y: 190 }, { id: "push", x: 550, y: 120 }, { id: "deploy", x: 550, y: 250 },
  ].map((n) => ({ ...n, label: n.id }));
  const es: [string, string][] = [["base-image", "build"], ["deps", "build"], ["build", "unit-test"], ["build", "scan"], ["unit-test", "push"], ["scan", "push"], ["push", "deploy"]];
  const indeg: Record<string, number> = Object.fromEntries(nodes.map((n) => [n.id, 0]));
  for (const [, b] of es) indeg[b]!++;
  const withDeg = () => nodes.map((n) => ({ ...n, sub: `in=${indeg[n.id]}` }));
  const edges = es.map(([from, to]) => ({ from, to, directed: true }));
  const q = nodes.filter((n) => indeg[n.id] === 0).map((n) => n.id);
  const order: string[] = [];
  const tones: Record<string, Tone> = Object.fromEntries(q.map((id) => [id, "frontier" as Tone]));
  const f: Frame[] = [{ kind: "graph", nodes: withDeg(), edges, tones: { ...tones }, side: [{ title: "queue (in-degree 0)", items: [...q] }], caption: "Kahn's algorithm on a CI pipeline DAG: start with steps that have no dependencies (in-degree 0).", code: 0, height: 300 }];
  while (q.length) {
    const u = q.shift()!;
    order.push(u);
    tones[u] = "visited";
    f.push({ kind: "graph", nodes: withDeg(), edges, tones: { ...tones, [u]: "active" }, side: [{ title: "queue", items: [...q] }, { title: "order", items: [...order] }], caption: `Run '${u}'. Remove its outgoing edges.`, code: 2, height: 300 });
    for (const [a, b] of es) if (a === u) {
      indeg[b]!--;
      if (indeg[b] === 0) { q.push(b); tones[b] = "frontier"; }
      f.push({ kind: "graph", nodes: withDeg(), edges, tones: { ...tones, [u]: "active", [b]: indeg[b] === 0 ? "found" : "compare" }, side: [{ title: "queue", items: [...q] }, { title: "order", items: [...order] }], caption: `in-degree(${b}) → ${indeg[b]}${indeg[b] === 0 ? ": all deps done, enqueue." : "."}`, code: 3, height: 300 });
    }
  }
  f.push({ kind: "graph", nodes: withDeg(), edges, tones, side: [{ title: "order", items: order }], caption: `Valid order: ${order.join(" → ")}. If some node never reaches in-degree 0, there's a cycle.`, code: 4, height: 300 });
  return f;
}

export function unionFind(): Frame[] {
  const ids = ["0", "1", "2", "3", "4", "5", "6", "7"];
  const nodesPos = ids.map((id, i) => ({ id, x: 60 + (i % 4) * 160, y: i < 4 ? 70 : 200, label: id }));
  const parent: Record<string, string> = Object.fromEntries(ids.map((i) => [i, i]));
  const unions: [string, string][] = [["0", "1"], ["2", "3"], ["1", "3"], ["4", "5"], ["6", "7"], ["5", "7"], ["0", "3"]];
  const added: GraphFrame["edges"] = [];
  const find = (x: string, path: string[] = []): string => { path.push(x); if (parent[x] === x) return x; parent[x] = find(parent[x]!, path); return parent[x]!; };
  const comps = () => new Set(ids.map((i) => find(i))).size;
  const side = () => [{ title: "parent[]", items: ids.map((i) => `${i}→${parent[i]}`) }, { title: "components", items: [String(comps())] }];
  const f: Frame[] = [{ kind: "graph", nodes: nodesPos, edges: [], side: side(), caption: "Union-Find (Disjoint Set Union): each node points to a parent; the root names the set. Start: every node is its own set.", code: 0, height: 270 }];
  for (const [a, b] of unions) {
    const ra = find(a), rb = find(b);
    const tones: Record<string, Tone> = { [a]: "active", [b]: "active", [ra]: "found", [rb]: "found" };
    if (ra === rb) {
      f.push({ kind: "graph", nodes: nodesPos, edges: [...added, { from: a, to: b, tone: "swap" }], tones, side: side(), caption: `union(${a}, ${b}): both have root ${ra} — already connected. Adding this edge would form a CYCLE (how Kruskal skips edges).`, code: 3, height: 270 });
      continue;
    }
    parent[ra] = rb;
    added.push({ from: a, to: b, tone: "path" });
    f.push({ kind: "graph", nodes: nodesPos, edges: [...added], tones, side: side(), caption: `union(${a}, ${b}): roots ${ra} and ${rb} differ → set parent[${ra}] = ${rb}. Components: ${comps()}.`, code: 2, height: 270 });
  }
  f.push({ kind: "graph", nodes: nodesPos, edges: added, side: side(), caption: "With path compression + union by rank, each operation is ~O(1) (inverse Ackermann).", code: 4, height: 270 });
  return f;
}

// ------------------------------------------------------------------ DP
export function fibTree(n: number, memo: boolean): Frame[] {
  const nodes: GNode[] = [], edges: GraphFrame["edges"] = [];
  const events: { id: string; tone: Tone; caption: string; code: number; sub?: string }[] = [];
  const cache = new Map<number, number>();
  let leaf = 0;
  const build = (k: number, depth: number, parent?: string): number => {
    const id = `f${nodes.length}`;
    const node: GNode = { id, x: 0, y: 30 + depth * 55, label: `f(${k})` };
    nodes.push(node);
    if (parent) edges.push({ from: parent, to: id });
    if (memo && cache.has(k)) {
      node.x = leaf++;
      events.push({ id, tone: "hit", sub: String(cache.get(k)), caption: `f(${k}) is already in the memo → return ${cache.get(k)} immediately. No recursion!`, code: 3 });
      return node.x;
    }
    events.push({ id, tone: "active", caption: k <= 1 ? `f(${k}) is a base case.` : `Call f(${k}) → needs f(${k - 1}) and f(${k - 2}).`, code: k <= 1 ? 1 : 2 });
    if (k <= 1) {
      node.x = leaf++;
      cache.set(k, k);
      events.push({ id, tone: "done", sub: String(k), caption: `f(${k}) = ${k}.`, code: 1 });
      return node.x;
    }
    const a = build(k - 1, depth + 1, id);
    const b = build(k - 2, depth + 1, id);
    node.x = (a + b) / 2;
    const val = fibVal(k);
    if (memo) cache.set(k, val);
    events.push({ id, tone: "done", sub: String(val), caption: `f(${k}) = f(${k - 1}) + f(${k - 2}) = ${val}${memo ? " → store it in the memo." : "."}`, code: 4 });
    return node.x;
  };
  build(n, 0);
  const span = Math.max(1, leaf - 1);
  for (const node of nodes) node.x = 30 + (node.x / span) * 580;
  const height = 40 + (n + 1) * 55;
  const tones: Record<string, Tone> = {};
  const subs: Record<string, string> = {};
  const seen = new Set<string>();
  const counts: Record<string, number> = {};
  let hits = 0;
  const out: Frame[] = [];
  for (const ev of events) {
    if (!seen.has(ev.id)) { seen.add(ev.id); const lbl = nodes.find((x) => x.id === ev.id)!.label!; counts[lbl] = (counts[lbl] ?? 0) + 1; }
    tones[ev.id] = ev.tone;
    if (ev.sub) subs[ev.id] = ev.sub;
    if (ev.tone === "hit") hits++;
    const visible = nodes.filter((x) => seen.has(x.id)).map((x) => ({ ...x, sub: subs[x.id] }));
    const repeated = Object.entries(counts).filter(([, c]) => c > 1).map(([k, c]) => `${k} ×${c}`);
    out.push({ kind: "graph", nodes: visible, edges: edges.filter((e) => seen.has(e.to)), tones: { ...tones }, caption: ev.caption, code: ev.code, height,
      side: [{ title: "calls", items: [String(seen.size)] }, memo ? { title: "memo hits", items: [String(hits)] } : { title: "repeated work", items: repeated }] });
  }
  out.push({ kind: "graph", nodes: nodes.map((x) => ({ ...x, sub: subs[x.id] })), edges, tones, height, side: [{ title: "calls", items: [String(nodes.length)] }],
    caption: memo ? `Memoized: ${nodes.length} calls — O(n). Every subproblem is solved exactly once; repeats are O(1) lookups.` : `Naive recursion: ${nodes.length} calls for f(${n}) — O(2ⁿ). The same subproblems are recomputed over and over. Overlapping subproblems = the signal for DP.`, code: 5 });
  return out;
}
function fibVal(k: number): number { let a = 0, b = 1; for (let i = 0; i < k; i++) [a, b] = [b, a + b]; return a; }

export function houseRobber(nums: number[]): Frame[] {
  const dp: (number | string)[] = nums.map(() => "");
  const f: Frame[] = [];
  const grid = (active?: [number, number], deps?: [number, number][], caption = "", code = 0, path?: [number, number][]) => f.push({ kind: "grid", rowLabels: ["dp"], colLabels: nums.map((_, i) => `i=${i}`), cells: [dp.map((v) => (v === "" ? null : v))], active, deps, path, caption, code, top: { values: nums, label: "house value", tones: active ? { [active[1]]: "active" } : {} } });
  grid(undefined, undefined, "House Robber: can't rob two adjacent houses. State: dp[i] = best loot using houses 0..i.", 0);
  dp[0] = nums[0]!;
  grid([0, 0], [], `Base case: dp[0] = ${nums[0]} (rob the only house).`, 1);
  if (nums.length > 1) { dp[1] = Math.max(nums[0]!, nums[1]!); grid([0, 1], [[0, 0]], `Base case: dp[1] = max(${nums[0]}, ${nums[1]}) = ${dp[1]}.`, 1); }
  for (let i = 2; i < nums.length; i++) {
    const skip = dp[i - 1] as number, take = (dp[i - 2] as number) + nums[i]!;
    grid([0, i], [[0, i - 1], [0, i - 2]], `i=${i}: skip → dp[${i - 1}] = ${skip}, or rob → dp[${i - 2}] + ${nums[i]} = ${take}.`, 2);
    dp[i] = Math.max(skip, take);
    grid([0, i], [[0, i - 1], [0, i - 2]], `dp[${i}] = max(${skip}, ${take}) = ${dp[i]}. ${take > skip ? "Rob this house." : "Skip this house."}`, 3);
  }
  // reconstruct
  const picked: [number, number][] = [];
  for (let i = nums.length - 1; i >= 0;) {
    if (i === 0 || (i >= 1 && dp[i] !== dp[i - 1])) { picked.push([0, i]); i -= 2; } else i--;
  }
  grid(undefined, undefined, `Answer dp[n−1] = ${dp[nums.length - 1]}. Walking back shows which houses were robbed (highlighted). O(n) time; only two previous values are needed → O(1) space.`, 4, picked);
  return f;
}

export function climbStairs(n: number): Frame[] {
  const dp: (number | null)[] = Array(n + 1).fill(null);
  const f: Frame[] = [];
  const push = (active: [number, number] | undefined, deps: [number, number][], caption: string, code: number) => f.push({ kind: "grid", rowLabels: ["ways"], colLabels: dp.map((_, i) => `step ${i}`), cells: [[...dp]], active, deps, caption, code });
  push(undefined, [], `Climbing Stairs (n=${n}): you take 1 or 2 steps. How many distinct ways to reach the top? State: dp[i] = ways to reach step i.`, 0);
  dp[0] = 1; push([0, 0], [], "dp[0] = 1 (one way to stand still at the bottom).", 1);
  dp[1] = 1; push([0, 1], [], "dp[1] = 1 (a single 1-step).", 1);
  for (let i = 2; i <= n; i++) {
    dp[i] = dp[i - 1]! + dp[i - 2]!;
    push([0, i], [[0, i - 1], [0, i - 2]], `To reach step ${i}, your last move was from ${i - 1} (1 step) or ${i - 2} (2 steps): dp[${i}] = ${dp[i - 1]} + ${dp[i - 2]} = ${dp[i]}.`, 2);
  }
  push([0, n], [], `Answer: ${dp[n]} ways. Notice: it's Fibonacci! Same recurrence, different story.`, 3);
  return f;
}

export function lcs(a: string, b: string): Frame[] {
  const m = a.length, n = b.length;
  const dp: (number | null)[][] = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (i === 0 || j === 0 ? 0 : null)));
  const f: Frame[] = [];
  const rows = ["∅", ...a.split("")], cols = ["∅", ...b.split("")];
  const push = (active: [number, number] | undefined, deps: [number, number][], caption: string, code: number, path?: [number, number][]) => f.push({ kind: "grid", rowLabels: rows, colLabels: cols, cells: dp.map((r) => [...r]), active, deps, caption, code, path });
  push(undefined, [], `Longest Common Subsequence of "${a}" and "${b}". dp[i][j] = LCS length of the first i chars of A and first j chars of B. Row/col 0 = empty string → 0.`, 0);
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    if (a[i - 1] === b[j - 1]) {
      dp[i]![j] = dp[i - 1]![j - 1]! + 1;
      push([i, j], [[i - 1, j - 1]], `'${a[i - 1]}' == '${b[j - 1]}': extend the diagonal → dp[${i - 1}][${j - 1}] + 1 = ${dp[i]![j]}.`, 2);
    } else {
      dp[i]![j] = Math.max(dp[i - 1]![j]!, dp[i]![j - 1]!);
      push([i, j], [[i - 1, j], [i, j - 1]], `'${a[i - 1]}' ≠ '${b[j - 1]}': drop one char → max(up ${dp[i - 1]![j]}, left ${dp[i]![j - 1]}) = ${dp[i]![j]}.`, 3);
    }
  }
  const path: [number, number][] = [];
  let out = "";
  for (let i = m, j = n; i > 0 && j > 0;) {
    if (a[i - 1] === b[j - 1]) { path.push([i, j]); out = a[i - 1] + out; i--; j--; } else if (dp[i - 1]![j]! >= dp[i]![j - 1]!) i--; else j--;
  }
  push([m, n], [], `LCS length = ${dp[m]![n]} ("${out}"). Backtrack from the bottom-right through matching diagonals. O(m·n) time and space.`, 4, path);
  return f;
}

export function knapsack(weights: number[], values: number[], cap: number): Frame[] {
  const n = weights.length;
  const dp: (number | null)[][] = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: cap + 1 }, () => (i === 0 ? 0 : null)));
  const f: Frame[] = [];
  const rows = ["none", ...weights.map((w, i) => `#${i + 1} w${w} $${values[i]}`)];
  const cols = Array.from({ length: cap + 1 }, (_, c) => String(c));
  const push = (active: [number, number] | undefined, deps: [number, number][], caption: string, code: number, path?: [number, number][]) => f.push({ kind: "grid", rowLabels: rows, colLabels: cols, cells: dp.map((r) => [...r]), active, deps, caption, code, path });
  push(undefined, [], `0/1 Knapsack, capacity ${cap}. dp[i][c] = best value using the first i items with capacity c. Each item: take it or leave it.`, 0);
  for (let i = 1; i <= n; i++) for (let c = 0; c <= cap; c++) {
    const w = weights[i - 1]!, v = values[i - 1]!;
    const leave = dp[i - 1]![c]!;
    if (w > c) { dp[i]![c] = leave; push([i, c], [[i - 1, c]], `Item ${i} (w=${w}) doesn't fit in ${c}: copy from above → ${leave}.`, 2); continue; }
    const take = dp[i - 1]![c - w]! + v;
    dp[i]![c] = Math.max(leave, take);
    push([i, c], [[i - 1, c], [i - 1, c - w]], `c=${c}: leave → ${leave}; take → dp[${i - 1}][${c - w}] + ${v} = ${take}. Keep ${dp[i]![c]}.`, 3);
  }
  const path: [number, number][] = [];
  for (let i = n, c = cap; i > 0; i--) if (dp[i]![c] !== dp[i - 1]![c]) { path.push([i, c]); c -= weights[i - 1]!; }
  push([n, cap], [], `Best value: ${dp[n]![cap]}. Highlighted cells show which items were taken. O(n·W) — pseudo-polynomial.`, 4, path);
  return f;
}

export function coinChange(coins: number[], amount: number): Frame[] {
  const dp: (number | string | null)[] = Array(amount + 1).fill(null);
  const f: Frame[] = [];
  const push = (active: [number, number] | undefined, deps: [number, number][], caption: string, code: number) => f.push({ kind: "grid", rowLabels: ["min coins"], colLabels: dp.map((_, i) => String(i)), cells: [[...dp]], active, deps, caption, code });
  push(undefined, [], `Coin Change: fewest coins from [${coins.join(", ")}] summing to ${amount}. dp[a] = min coins for amount a. Greedy fails for some coin sets — DP tries every last coin.`, 0);
  dp[0] = 0; push([0, 0], [], "dp[0] = 0.", 1);
  for (let a = 1; a <= amount; a++) {
    let best = Infinity; const deps: [number, number][] = [];
    for (const c of coins) if (c <= a && typeof dp[a - c] === "number") { deps.push([0, a - c]); best = Math.min(best, (dp[a - c] as number) + 1); }
    dp[a] = best === Infinity ? "∞" : best;
    push([0, a], deps, `a=${a}: try each last coin ${coins.filter((c) => c <= a).map((c) => `${c}→dp[${a - c}]+1`).join(", ") || "(none fits)"} → ${dp[a]}.`, 2);
  }
  push([0, amount], [], `Answer: ${dp[amount]}. O(amount × coins).`, 3);
  return f;
}

// ------------------------------------------------------------------ backtracking & greedy
export function subsets(items: string[]): Frame[] {
  const nodes: GNode[] = [], edges: GraphFrame["edges"] = [];
  const f: Frame[] = [];
  const results: string[] = [];
  const tones: Record<string, Tone> = {};
  const depthY = (d: number) => 30 + d * 70;
  let leafX = 0;
  const leaves = 2 ** items.length;
  const go = (i: number, cur: string[], parent?: string, choice?: string): number => {
    const id = `s${nodes.length}`;
    const node: GNode = { id, x: 0, y: depthY(i), label: `{${cur.join("")}}` };
    nodes.push(node);
    if (parent) edges.push({ from: parent, to: id, label: choice });
    tones[id] = "active";
    f.push({ kind: "graph", nodes: [...nodes], edges: [...edges], tones: { ...tones }, side: [{ title: "results", items: [...results] }], caption: i === items.length ? `Reached a leaf: record {${cur.join(",")}}.` : `Decide on '${items[i]}': include it or not.`, code: i === items.length ? 1 : 2 });
    if (i === items.length) { results.push(`{${cur.join(",")}}`); node.x = 30 + (leafX++ / (leaves - 1)) * 580; tones[id] = "found"; return node.x; }
    const a = go(i + 1, [...cur, items[i]!], id, `+${items[i]}`);
    const b = go(i + 1, cur, id, `−${items[i]}`);
    node.x = (a + b) / 2;
    tones[id] = "visited";
    f.push({ kind: "graph", nodes: [...nodes], edges: [...edges], tones: { ...tones }, side: [{ title: "results", items: [...results] }], caption: `Backtrack from {${cur.join(",")}}.`, code: 3 });
    return node.x;
  };
  go(0, []);
  // nodes in earlier frames have x=0 until laid out; fix by copying final positions
  const pos = new Map(nodes.map((n) => [n.id, n.x]));
  for (const fr of f) { const g = fr as GraphFrame; g.nodes = g.nodes.map((n) => ({ ...n, x: pos.get(n.id)! })); g.height = depthY(items.length) + 40; }
  f.push({ kind: "graph", nodes, edges, tones, side: [{ title: "results", items: results }], caption: `${results.length} subsets = 2^${items.length}. Backtracking = DFS over a decision tree: choose → explore → un-choose.`, code: 4, height: depthY(items.length) + 40 });
  return f;
}

export function intervalScheduling(intervals: [number, number, string][]): Frame[] {
  const sorted = [...intervals].sort((a, b) => a[1] - b[1]);
  const max = Math.max(...intervals.map((i) => i[1])) + 1;
  const tones: Record<string, Tone> = {};
  const snap = (cursor: number | undefined, caption: string, code: number) => ({ kind: "intervals" as const, intervals: sorted.map(([s, e, l]) => ({ start: s, end: e, label: l, tone: tones[l] })), max, cursor, caption, code });
  const f: Frame[] = [snap(undefined, "Max non-overlapping meetings. Greedy choice: always pick the meeting that ENDS earliest — it leaves the most room for the rest. Sorted by end time.", 0)];
  let end = -Infinity, count = 0;
  for (const [s, e, l] of sorted) {
    tones[l] = "compare";
    f.push(snap(end === -Infinity ? undefined : end, `${l} [${s}, ${e}): starts ${s >= end ? "after" : "before"} the last chosen end (${end === -Infinity ? "none" : end}).`, 2));
    if (s >= end) { tones[l] = "found"; end = e; count++; f.push(snap(end, `Take ${l}. Count = ${count}.`, 3)); }
    else { tones[l] = "dim"; f.push(snap(end, `Overlaps: skip ${l}.`, 4)); }
  }
  f.push(snap(end, `Max = ${count}. Sorting dominates: O(n log n). Exchange argument proves the earliest-end choice is never worse.`, 5));
  return f;
}

function range(lo: number, hi: number, tone: Tone): Record<number, Tone> {
  const out: Record<number, Tone> = {};
  for (let i = lo; i <= hi; i++) out[i] = tone;
  return out;
}
