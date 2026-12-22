import { arr, chain, graph, list, mat, map, note, parseNums, parseStr, stack, tree, treeScene, Trace } from "./viz-trace";
import type { VizSpec } from "./viz-trace";
import type { DEdge, Tone } from "./viz-types";

export const reverseLinkedList: VizSpec = {
  id: "reverse-linked-list", title: "Reverse a linked list", input: { label: "values", value: "1 2 3 4 5" },
  run(input) {
    const vals = parseNums(input, [1, 2, 3, 4, 5], 8);
    const n = vals.length;
    const t = new Trace("Reverse Linked List", `
def reverse_list(head):
    prev, cur = None, head               # @init
    while cur:                           # @loop
        nxt = cur.next                   # @save
        cur.next = prev                  # @flip
        prev, cur = cur, nxt             # @advance
    return prev                          # @done`, "O(n) time · O(1) space");
    // next[i] = index of next node or null
    const next: (number | null)[] = vals.map((_, i) => (i + 1 < n ? i + 1 : null));
    const nodes = vals.map((v, i) => ({ k: i, v, col: i, row: 0 }));
    const scene = (prev: number | null, cur: number | null, nxt: number | null, tones: Record<string, Tone> = {}, flipped: Set<number> = new Set()) => {
      const edges: DEdge[] = next.map((to, i) => ({ a: i, b: to, tone: flipped.has(i) ? "path" as Tone : undefined }));
      const ptrs: Record<string, number> = {};
      if (prev !== null) ptrs.prev = prev; if (cur !== null) ptrs.cur = cur; if (nxt !== null) ptrs.nxt = nxt;
      return list(nodes, edges, { ptrs, tones });
    };
    t.snap("Walk the list once, flipping each next pointer to point backwards. Three pointers: prev, cur and nxt.", "init", [scene(null, 0, null, { "0": "cur" })], {});
    let prev: number | null = null, cur: number | null = 0;
    const flipped = new Set<number>();
    while (cur !== null) {
      const nxt: number | null = next[cur] ?? null;
      t.snap(`Save nxt = cur.next (${nxt === null ? "None" : vals[nxt]}) before breaking the link, or the rest of the list is lost.`, "save", [scene(prev, cur, nxt, { [cur]: "cur", ...(nxt !== null ? { [nxt]: "cmp" } : {}) }, flipped)], { cur: vals[cur]!, prev: prev === null ? "None" : vals[prev]! });
      next[cur] = prev;
      flipped.add(cur);
      t.snap(`Flip: cur.next now points back to ${prev === null ? "None" : vals[prev]}.`, "flip", [scene(prev, cur, nxt, { [cur]: "ok" }, flipped)], {});
      prev = cur; cur = nxt;
      t.snap(`Advance: prev = ${vals[prev!]}, cur = ${cur === null ? "None" : vals[cur]}.`, "advance", [scene(prev, cur, null, { [prev!]: "vis", ...(cur !== null ? { [cur]: "cur" } : {}) }, flipped)], {});
    }
    t.snap(`cur is None, so prev (${vals[prev!]}) is the new head. The list is reversed.`, "done", [scene(prev, null, null, { [prev!]: "ok" }, flipped)], {});
    return t.done(this.input);
  },
};

const LEVEL_DEFAULT = "3 9 20 null null 15 7";
function parseLevel(s: string): (number | null)[] {
  const out = s.split(/[\s,[\]]+/).filter(Boolean).slice(0, 15).map((x) => (x === "null" || x === "n" || x === "#" ? null : Number(x))).map((x) => (x === null || Number.isFinite(x) ? x : null));
  return out.length && out[0] !== null ? out : [3, 9, 20, null, null, 15, 7];
}

export const treeTraversals: VizSpec = {
  id: "tree-traversals", title: "Binary tree DFS traversals", input: { label: "level-order (null = empty)", value: "4 2 6 1 3 5 7" },
  run(input) {
    const lv = parseLevel(input);
    const tr = tree(lv);
    const t = new Trace("Tree traversals", `
def inorder(node, out):
    if not node:                         # @base
        return
    inorder(node.left, out)              # @left
    out.append(node.val)                 # @visit
    inorder(node.right, out)             # @right

# preorder: visit BEFORE the two recursive calls
# postorder: visit AFTER them`, "O(n) time · O(h) stack");
    const order: number[] = [];
    const tones: Record<number, Tone> = {};
    const view = (cur: number | null, path: number[]) => [
      treeScene(tr, { name: "binary tree (in-order)", tones: { ...tones, ...Object.fromEntries(path.map((k) => [k, "win" as Tone])), ...(cur !== null ? { [cur]: "cur" } : {}) } }),
      arr(order.map((k) => tr.val[k]!), { name: "visited so far", noIdx: true }),
    ];
    t.snap("In-order: go left, visit the node, then go right. For a BST this prints values in sorted order.", "base", view(null, []), {});
    const rec = (k: number | null | undefined, path: number[]) => {
      if (k === null || k === undefined) return;
      const p = [...path, k];
      t.snap(`Enter node ${tr.val[k]}. First recurse into its left subtree.`, "left", view(k, p), { node: tr.val[k]! });
      rec(tr.left[k], p);
      order.push(k); tones[k] = "ok";
      t.snap(`Left subtree done. Visit ${tr.val[k]} → append to output.`, "visit", view(k, p), { node: tr.val[k]! });
      t.snap(`Now recurse into the right subtree of ${tr.val[k]}.`, "right", view(k, p), { node: tr.val[k]! });
      rec(tr.right[k], p);
    };
    rec(tr.root, []);
    t.snap(`In-order result: [${order.map((k) => tr.val[k]).join(", ")}].`, "visit", view(null, []), {});
    return t.done(this.input);
  },
};

export const levelOrder: VizSpec = {
  id: "tree-bfs", title: "Binary tree level-order traversal (BFS)", input: { label: "level-order (null = empty)", value: LEVEL_DEFAULT },
  run(input) {
    const lv = parseLevel(input);
    const tr = tree(lv);
    const t = new Trace("Level order traversal", `
from collections import deque

def level_order(root):
    if not root:
        return []
    q, res = deque([root]), []           # @init
    while q:                             # @loop
        level = []
        for _ in range(len(q)):          # @level
            node = q.popleft()           # @pop
            level.append(node.val)
            if node.left:  q.append(node.left)    # @push
            if node.right: q.append(node.right)
        res.append(level)                # @emit
    return res`, "O(n) time · O(w) space (w = max width)");
    const q: number[] = tr.root === null ? [] : [tr.root];
    const done: number[][] = [];
    const tones: Record<number, Tone> = {};
    const view = (cur: number | null, level: number[]) => [
      treeScene(tr, { name: "tree", tones: { ...tones, ...Object.fromEntries(q.map((k) => [k, "cmp" as Tone])), ...(cur !== null ? { [cur]: "cur" } : {}) } }),
      stack(q.map((k) => tr.val[k]!), { name: "queue", dir: "h", keys: q.map((k) => "q" + k), label: "front → back" }),
      arr(level.map((k) => tr.val[k]!), { name: "current level", noIdx: true }),
      arr(done.map((l) => `[${l.join(",")}]`), { name: "result", noIdx: true }),
    ];
    t.snap("BFS visits the tree one level at a time using a queue. Process exactly the nodes that are in the queue at the start of each round.", "init", view(null, []), {});
    while (q.length) {
      const size = q.length;
      const level: number[] = [];
      t.snap(`New level: the queue holds ${size} node(s). Process exactly that many.`, "level", view(null, level), { size });
      for (let i = 0; i < size; i++) {
        const k = q.shift()!;
        level.push(k); tones[k] = "ok";
        const kids = [tr.left[k], tr.right[k]].filter((x): x is number => x !== null && x !== undefined);
        kids.forEach((c) => q.push(c));
        t.snap(`Pop ${tr.val[k]}.${kids.length ? ` Enqueue its children: ${kids.map((c) => tr.val[c]).join(", ")}.` : " It is a leaf."}`, "pop", view(k, level), { node: tr.val[k]! });
      }
      done.push(level.map((k) => tr.val[k] as number));
      t.snap(`Level finished: [${level.map((k) => tr.val[k]).join(", ")}].`, "emit", view(null, level), {});
    }
    t.snap(`Result: ${JSON.stringify(done)}.`, "emit", view(null, []), {});
    return t.done(this.input);
  },
};

export const invertTree: VizSpec = {
  id: "invert-tree", title: "Invert a binary tree", input: { label: "level-order (null = empty)", value: "4 2 7 1 3 6 9" },
  run(input) {
    const lv = parseLevel(input);
    const tr = tree(lv);
    const t = new Trace("Invert Binary Tree", `
def invert_tree(node):
    if not node:                          # @base
        return None
    node.left, node.right = invert_tree(node.right), invert_tree(node.left)   # @swap
    return node`, "O(n) time · O(h) stack");
    const done = new Set<number>();
    const view = (cur: number | null) => treeScene(tr, { tones: { ...Object.fromEntries([...done].map((k) => [k, "ok" as Tone])), ...(cur !== null ? { [cur]: "cur" } : {}) } });
    t.snap("Mirror the tree: every node swaps its left and right children. Recursion handles the subtrees.", "base", [view(null)], {});
    const rec = (k: number | null | undefined) => {
      if (k === null || k === undefined) return;
      t.snap(`At node ${tr.val[k]}: invert both subtrees, then swap the children.`, "swap", [view(k)], { node: tr.val[k]! });
      rec(tr.left[k]); rec(tr.right[k]);
      const l = tr.left[k] ?? null, r = tr.right[k] ?? null;
      tr.left[k] = r; tr.right[k] = l;
      const nd = tr.nodes.find((n) => n.k === k)!;
      nd.ch = [r, l];
      done.add(k);
      t.snap(`Swapped the children of ${tr.val[k]}.`, "swap", [view(k)], { node: tr.val[k]! });
    };
    rec(tr.root);
    t.snap("The whole tree is mirrored.", "swap", [view(null)], {});
    return t.done(this.input);
  },
};

// ------------------------------------------------------------------ graphs
const GRID_DEFAULT = "11000\n11000\n00100\n00011";
function parseGrid(s: string): number[][] {
  const rows = s.split(/[\n;/]+/).map((r) => r.replace(/[^01]/g, "")).filter(Boolean).slice(0, 7).map((r) => r.slice(0, 9).split("").map(Number));
  const w = Math.max(0, ...rows.map((r) => r.length));
  return rows.length && w ? rows.map((r) => [...r, ...Array(w - r.length).fill(0)]) : parseGrid(GRID_DEFAULT);
}

export const numberOfIslands: VizSpec = {
  id: "number-of-islands", title: "Number of islands — DFS flood fill", input: { label: "grid rows (use ; between rows)", value: "11000;11000;00100;00011" },
  run(input) {
    const g = parseGrid(input);
    const R = g.length, C = g[0]!.length;
    const t = new Trace("Number of Islands", `
def num_islands(grid):
    rows, cols = len(grid), len(grid[0])
    count = 0
    def dfs(r, c):
        if r < 0 or c < 0 or r >= rows or c >= cols or grid[r][c] != '1':
            return                                  # @out
        grid[r][c] = '0'                            # @sink
        dfs(r + 1, c); dfs(r - 1, c); dfs(r, c + 1); dfs(r, c - 1)   # @spread
    for r in range(rows):                           # @scan
        for c in range(cols):
            if grid[r][c] == '1':                   # @found
                count += 1
                dfs(r, c)
    return count`, "O(m·n) time · O(m·n) recursion worst case");
    const id: number[][] = g.map((row) => row.map(() => 0));
    let count = 0;
    const palette: Tone[] = ["cur", "hot", "new", "win", "cmp", "ok"];
    const view = (cur?: [number, number], label: Record<string, string> = {}) => mat(g.map((row, r) => row.map((v, c) => (id[r]![c] ? String(id[r]![c]) : v === 0 ? "·" : "1"))), { tones: Object.fromEntries(g.flatMap((row, r) => row.map((v, c) => [`${r},${c}`, cur && cur[0] === r && cur[1] === c ? "cur" : v === 0 ? (id[r]![c] ? palette[(id[r]![c]! - 1) % palette.length]! : "dim") : "vis"] as [string, Tone]))), size: 38, ...label });
    t.snap("Scan every cell. When an unvisited land cell (1) appears, that is a NEW island: count it, then flood-fill the whole island so it is not counted again.", "scan", [view()], { count });
    const visit = (r: number, c: number) => {
      if (r < 0 || c < 0 || r >= R || c >= C || g[r]![c] !== 1) return;
      g[r]![c] = 0; id[r]![c] = count;
      t.snap(`Sink (${r},${c}) as part of island ${count}, then spread to its 4 neighbours.`, "sink", [view([r, c])], { island: count });
      visit(r + 1, c); visit(r - 1, c); visit(r, c + 1); visit(r, c - 1);
    };
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      if (g[r]![c] === 1) { count++; t.snap(`Found unvisited land at (${r},${c}): island #${count}.`, "found", [view([r, c])], { count }); visit(r, c); }
    }
    t.snap(`Scan complete. ${count} island${count === 1 ? "" : "s"}.`, "scan", [view()], { count });
    return t.done(this.input);
  },
};

export const bfsGraph: VizSpec = {
  id: "graph-bfs", title: "Graph BFS vs DFS", input: { label: "start node (0-7)", value: "0" },
  run(input) {
    const start = Math.max(0, Math.min(7, Math.round(Number(input) || 0)));
    const pos = [[70, 40], [200, 40], [330, 40], [460, 40], [70, 150], [200, 150], [330, 150], [460, 150]];
    const names = "ABCDEFGH".split("");
    const adj: number[][] = [[1, 4], [0, 2, 5], [1, 3, 6], [2, 7], [0, 5], [1, 4, 6], [2, 5, 7], [3, 6]];
    const edgesAll: DEdge[] = [];
    adj.forEach((nb, a) => nb.forEach((b) => { if (a < b) edgesAll.push({ a, b }); }));
    const nodes = pos.map(([x, y], i) => ({ k: i, v: names[i]!, x: x!, y: y! }));
    const t = new Trace("Graph BFS", `
from collections import deque

def bfs(graph, start):
    seen = {start}                        # @init
    q = deque([start])
    order = []
    while q:                              # @loop
        node = q.popleft()                # @pop
        order.append(node)
        for nb in graph[node]:            # @nbrs
            if nb not in seen:            # @check
                seen.add(nb)
                q.append(nb)              # @push
    return order`, "O(V + E) time · O(V) space");
    const seen = new Set([start]);
    const q = [start];
    const order: number[] = [];
    const used = new Set<string>();
    const view = (cur: number | null, nbr: number | null = null) => [
      graph(nodes, edgesAll.map((e) => ({ ...e, tone: used.has(`${Math.min(+e.a, +(e.b ?? 0))}-${Math.max(+e.a, +(e.b ?? 0))}`) ? "path" as Tone : undefined })), { name: "graph", w: 540, h: 190, tones: { ...Object.fromEntries(order.map((k) => [k, "ok" as Tone])), ...Object.fromEntries(q.map((k) => [k, "cmp" as Tone])), ...(cur !== null ? { [cur]: "cur" as Tone } : {}), ...(nbr !== null ? { [nbr]: "hot" as Tone } : {}) } }),
      stack(q.map((k) => names[k]!), { name: "queue", dir: "h", keys: q.map((k) => "q" + k), label: "front → back" }),
      arr(order.map((k) => names[k]!), { name: "visit order", noIdx: true }),
    ];
    t.snap(`BFS from ${names[start]}: explore all nodes at distance 1, then distance 2, and so on. The queue enforces that order.`, "init", view(null), {});
    while (q.length) {
      const node = q.shift()!;
      order.push(node);
      t.snap(`Dequeue ${names[node]} and mark it visited.`, "pop", view(node), { node: names[node]! });
      for (const nb of adj[node]!) {
        if (seen.has(nb)) { t.snap(`${names[nb]} is already seen: skip.`, "check", view(node, nb), {}); continue; }
        seen.add(nb); q.push(nb); used.add(`${Math.min(node, nb)}-${Math.max(node, nb)}`);
        t.snap(`${names[nb]} is new: mark it seen and enqueue it.`, "push", view(node, nb), {});
      }
    }
    t.snap(`BFS order: ${order.map((k) => names[k]).join(" → ")}. Highlighted edges form the BFS tree (shortest paths in an unweighted graph).`, "loop", view(null), {});
    return t.done(this.input);
  },
};

export const STRUCTURES = [reverseLinkedList, treeTraversals, levelOrder, invertTree, numberOfIslands, bfsGraph];
void chain; void map; void note; void parseStr;
