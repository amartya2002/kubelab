import { arr, graph, map, parseNum, stack, Trace } from "./viz-trace";
import type { VizSpec } from "./viz-trace";
import type { DEdge, Tone } from "./viz-types";

export const topologicalSort: VizSpec = {
  id: "topological-sort", title: "Topological sort (Kahn's algorithm)", input: { label: "add a cycle? (yes / no)", value: "no" },
  run(input) {
    const cyc = /^\s*y/i.test(input);
    const names = ["Build", "Test", "Lint", "Package", "Deploy", "Notify"];
    const pos: [number, number][] = [[60, 120], [190, 60], [190, 180], [330, 120], [460, 120], [560, 120]];
    const edges: [number, number][] = [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [4, 5]];
    if (cyc) edges.push([4, 3]);
    const n = names.length;
    const indeg = new Array<number>(n).fill(0);
    edges.forEach(([, b]) => indeg[b]!++);
    const t = new Trace("Topological sort", `
from collections import deque

def topo_order(n, edges):
    indeg = [0] * n
    graph = [[] for _ in range(n)]
    for a, b in edges:                    # a must come before b
        graph[a].append(b)
        indeg[b] += 1
    q = deque(i for i in range(n) if indeg[i] == 0)   # @seed
    order = []
    while q:                              # @loop
        node = q.popleft()                # @pop
        order.append(node)
        for nxt in graph[node]:           # @relax
            indeg[nxt] -= 1
            if indeg[nxt] == 0:           # @ready
                q.append(nxt)
    return order if len(order) == n else []   # @end`, "O(V + E) time · O(V) space");
    const nodes = names.map((nm, i) => ({ k: i, v: nm, x: pos[i]![0], y: pos[i]![1] }));
    const q: number[] = [];
    const order: number[] = [];
    const removed = new Set<string>();
    const view = (cur: number | null, ready: number | null = null) => [
      graph(nodes.map((nd) => ({ ...nd, sub: `in ${indeg[nd.k as number]}` })), edges.map(([a, b]) => ({ a, b, dir: true, tone: removed.has(`${a}-${b}`) ? "dim" as Tone : undefined } as DEdge)), { name: "dependency graph (edge = must run before)", directed: true, w: 620, h: 230, tones: { ...Object.fromEntries(order.map((k) => [k, "ok" as Tone])), ...Object.fromEntries(q.map((k) => [k, "cmp" as Tone])), ...(cur !== null ? { [cur]: "cur" as Tone } : {}), ...(ready !== null ? { [ready]: "hot" as Tone } : {}) } }),
      stack(q.map((k) => names[k]!), { name: "ready queue (in-degree 0)", dir: "h", w: 80, keys: q.map((k) => "q" + k), label: "front → back" }),
      arr(order.map((k) => names[k]!), { name: "order so far", noIdx: true }),
    ];
    t.snap(`${cyc ? "This graph has a cycle (Deploy → Package). " : ""}A step can only run after every step it depends on. The small number under each node is how many unfinished prerequisites remain (in-degree).`, "seed", view(null), {});
    indeg.forEach((d, i) => { if (d === 0) q.push(i); });
    t.snap(`Nodes with in-degree 0 have no prerequisites: ${q.map((k) => names[k]).join(", ")} go into the queue.`, "seed", view(null), {});
    while (q.length) {
      const node = q.shift()!;
      order.push(node);
      t.snap(`Run ${names[node]}. Remove its outgoing edges.`, "pop", view(node), { node: names[node]! });
      for (const [a, b] of edges) {
        if (a !== node) continue;
        indeg[b]!--; removed.add(`${a}-${b}`);
        const ready = indeg[b] === 0;
        if (ready) q.push(b);
        t.snap(ready ? `${names[b]} has no prerequisites left: it is ready, enqueue it.` : `${names[b]} still waits on ${indeg[b]} other step(s).`, ready ? "ready" : "relax", view(node, b), {});
      }
    }
    t.snap(order.length === n ? `All ${n} steps scheduled: ${order.map((k) => names[k]).join(" → ")}. Valid build order.` : `Stuck: ${n - order.length} step(s) still have prerequisites but the queue is empty. That means a cycle: no valid order exists.`, "end", view(null), { done: order.length, total: n });
    return t.done(this.input);
  },
};

export const unionFind: VizSpec = {
  id: "union-find", title: "Union-Find (disjoint set union)", input: { label: "edges a-b, comma separated", value: "1-2, 3-4, 2-3, 5-6, 4-1" },
  run(input) {
    const raw = input.split(/[,;\n]+/).map((p) => p.trim().split(/\s*-\s*/).map(Number)).filter((p) => p.length === 2 && p.every((x) => Number.isInteger(x) && x >= 1 && x <= 8)) as [number, number][];
    const edges = (raw.length ? raw : ([[1, 2], [3, 4], [2, 3], [5, 6], [4, 1]] as [number, number][])).slice(0, 10);
    const n = 8;
    const t = new Trace("Union-Find", `
parent = list(range(n + 1))

def find(x):
    while parent[x] != x:               # @find
        parent[x] = parent[parent[x]]   # path halving
        x = parent[x]
    return x

def union(a, b):
    ra, rb = find(a), find(b)           # @roots
    if ra == rb:                        # @cycle
        return False
    parent[rb] = ra                     # @link
    return True`, "≈ O(α(n)) per operation");
    const parent = Array.from({ length: n + 1 }, (_, i) => i);
    const find = (x: number) => { while (parent[x] !== x) x = parent[x]!; return x; };
    const pos: [number, number][] = [[0, 0], [60, 50], [160, 50], [260, 50], [360, 50], [60, 160], [160, 160], [260, 160], [360, 160]];
    const view = (hl: number[] = [], tone: Tone = "cur") => [
      graph(Array.from({ length: n }, (_, i) => ({ k: i + 1, v: i + 1, x: pos[i + 1]![0] + 20, y: pos[i + 1]![1], sub: parent[i + 1] === i + 1 ? "root" : `→ ${parent[i + 1]}` })), Array.from({ length: n }, (_, i) => i + 1).filter((i) => parent[i] !== i).map((i) => ({ a: i, b: parent[i]!, dir: true, tone: "path" as Tone } as DEdge)), { name: "parent pointers (arrow = parent)", directed: true, w: 460, h: 215, tones: Object.fromEntries(hl.map((k) => [k, tone])) }),
      arr(parent.slice(1), { name: "parent[ ] (index 1..8 shown as 0..7)", noIdx: false }),
    ];
    t.snap("Each node starts as its own root. union(a, b) joins two sets by pointing one root at the other; find(x) climbs parents to the root.", "find", view(), {});
    edges.forEach(([a, b]) => {
      const ra = find(a), rb = find(b);
      t.snap(`Edge ${a}-${b}: find(${a}) = ${ra}, find(${b}) = ${rb}.`, "roots", view([a, b], "cmp"), { a, b, ra, rb });
      if (ra === rb) { t.snap(`Same root ${ra}: ${a} and ${b} are already connected. This edge would create a CYCLE (the redundant connection).`, "cycle", view([a, b], "bad"), { cycle: true }); return; }
      parent[rb] = ra;
      t.snap(`Different roots: link ${rb} under ${ra}. The two sets merge.`, "link", view([ra, rb], "ok"), {});
    });
    const roots = new Set(Array.from({ length: n }, (_, i) => find(i + 1)));
    t.snap(`${roots.size} connected component(s) remain among nodes 1-${n}.`, "link", view(), { components: roots.size });
    void map; void parseNum;
    return t.done(this.input);
  },
};

export const dijkstra: VizSpec = {
  id: "dijkstra", title: "Dijkstra's shortest paths", input: { label: "source node (A-F)", value: "A" },
  run(input) {
    const names = "ABCDEF".split("");
    const src = Math.max(0, names.indexOf((input.trim()[0] ?? "A").toUpperCase()));
    const pos: [number, number][] = [[50, 110], [180, 40], [180, 180], [330, 40], [330, 180], [470, 110]];
    const E: [number, number, number][] = [[0, 1, 7], [0, 2, 9], [0, 5, 14], [1, 2, 10], [1, 3, 15], [2, 3, 11], [2, 5, 2], [3, 4, 6], [4, 5, 9]];
    const adj: [number, number][][] = names.map(() => []);
    E.forEach(([a, b, w]) => { adj[a]!.push([b, w]); adj[b]!.push([a, w]); });
    const t = new Trace("Dijkstra", `
import heapq

def dijkstra(graph, src):
    dist = {src: 0}                          # @init
    heap = [(0, src)]
    done = set()
    while heap:                              # @loop
        d, node = heapq.heappop(heap)        # @pop
        if node in done:
            continue
        done.add(node)
        for nxt, w in graph[node]:           # @relax
            nd = d + w
            if nd < dist.get(nxt, float('inf')):   # @better
                dist[nxt] = nd
                heapq.heappush(heap, (nd, nxt))
    return dist`, "O(E log V) time · O(V) space");
    const dist = new Array<number>(6).fill(Infinity);
    const prev = new Array<number>(6).fill(-1);
    dist[src] = 0;
    const done = new Set<number>();
    const heap: [number, number][] = [[0, src]];
    const fmt = (d: number) => (d === Infinity ? "∞" : String(d));
    const view = (cur: number | null, nb: number | null = null) => [
      graph(names.map((nm, i) => ({ k: i, v: nm, x: pos[i]![0] + 20, y: pos[i]![1], sub: `d=${fmt(dist[i]!)}` })), E.map(([a, b, w]) => ({ a, b, label: w, tone: (prev[b] === a || prev[a] === b) && done.has(prev[b] === a ? b : a) ? "path" as Tone : undefined } as DEdge)), { name: "weighted graph (green = shortest-path tree)", w: 560, h: 230, tones: { ...Object.fromEntries([...done].map((k) => [k, "ok" as Tone])), ...Object.fromEntries(heap.map(([, k]) => [k, "cmp" as Tone])), ...(cur !== null ? { [cur]: "cur" as Tone } : {}), ...(nb !== null ? { [nb]: "hot" as Tone } : {}) } }),
      stack(heap.slice().sort((x, y) => x[0] - y[0]).map(([d, k]) => `${names[k]}:${d}`), { name: "priority queue (distance:node, smallest first)", dir: "h", w: 78, keys: heap.map(([d, k], i) => `h${d}${k}${i}`), label: "min →" }),
    ];
    t.snap(`Find the shortest distance from ${names[src]} to every node. Always expand the unfinished node with the smallest known distance; it can never improve later because weights are non-negative.`, "init", view(null), {});
    let guard = 0;
    while (heap.length && guard++ < 60) {
      heap.sort((a, b) => a[0] - b[0]);
      const [d, node] = heap.shift()!;
      if (done.has(node)) { t.snap(`Pop stale entry ${names[node]}:${d} (already finalised). Skip.`, "pop", view(null), {}); continue; }
      done.add(node);
      t.snap(`Pop ${names[node]} with distance ${d}. Its distance is now final.`, "pop", view(node), { node: names[node]!, d });
      for (const [nxt, w] of adj[node]!) {
        if (done.has(nxt)) continue;
        const nd = d + w;
        if (nd < dist[nxt]!) {
          const old = dist[nxt]!;
          dist[nxt] = nd; prev[nxt] = node; heap.push([nd, nxt]);
          t.snap(`${names[node]} → ${names[nxt]} costs ${d} + ${w} = ${nd}${old === Infinity ? "" : `, better than ${old}`}. Update.`, "better", view(node, nxt), {});
        } else {
          t.snap(`${names[node]} → ${names[nxt]} costs ${nd}, not better than ${fmt(dist[nxt]!)}. Keep.`, "relax", view(node, nxt), {});
        }
      }
    }
    t.snap(`Done. Distances: ${names.map((nm, i) => `${nm}=${fmt(dist[i]!)}`).join(", ")}.`, "loop", view(null), {});
    return t.done(this.input);
  },
};

export const GRAPH_VIZ = [topologicalSort, unionFind, dijkstra];
