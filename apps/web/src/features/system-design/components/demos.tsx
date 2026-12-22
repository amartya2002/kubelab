import * as React from "react";
import { Button } from "@ui/ui/button";
import { cn } from "@ui/lib/utils";

/** FNV-1a 32-bit — deterministic, good enough to place keys on a ring for teaching. */
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  // murmur3 fmix32 finalizer: similar inputs (node-a#0, node-b#0) otherwise land close together.
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 0xffffffff;
}
const NODE_COLORS = ["#0ea5e9", "#f59e0b", "#10b981", "#8b5cf6", "#f43f5e", "#14b8a6", "#ec4899", "#84cc16"];

/** Consistent hashing ring: add/remove servers and watch how few keys move. Compare with hash mod N. */
export function HashRingDemo() {
  const [servers, setServers] = React.useState(["node-a", "node-b", "node-c"]);
  const [vnodes, setVnodes] = React.useState(3);
  const [moved, setMoved] = React.useState<{ ring: number; mod: number } | null>(null);
  const keys = React.useMemo(() => Array.from({ length: 40 }, (_, i) => `user:${i * 7 + 3}`), []);
  const ringFor = (list: string[]) => list.flatMap((s, si) => Array.from({ length: vnodes }, (_, v) => ({ server: s, color: NODE_COLORS[si % NODE_COLORS.length]!, pos: hash(`${s}#${v}`) }))).sort((a, b) => a.pos - b.pos);
  const ownerOn = (ring: ReturnType<typeof ringFor>, k: string) => { const p = hash(k); return (ring.find((r) => r.pos >= p) ?? ring[0])!; };
  const ring = ringFor(servers);
  const assign = (list: string[]) => { const r = ringFor(list); return Object.fromEntries(keys.map((k) => [k, ownerOn(r, k).server])); };
  const modAssign = (list: string[]) => Object.fromEntries(keys.map((k) => [k, list[Math.floor(hash(k) * 1e6) % list.length]]));
  const change = (next: string[]) => {
    const a = assign(servers), b = assign(next), ma = modAssign(servers), mb = modAssign(next);
    setMoved({ ring: keys.filter((k) => a[k] !== b[k]).length, mod: keys.filter((k) => ma[k] !== mb[k]).length });
    setServers(next);
  };
  const R = 120, cx = 160, cy = 150;
  const pt = (p: number, r = R) => ({ x: cx + r * Math.sin(p * 2 * Math.PI), y: cy - r * Math.cos(p * 2 * Math.PI) });
  const counts: Record<string, number> = {};
  for (const k of keys) { const o = ownerOn(ring, k).server; counts[o] = (counts[o] ?? 0) + 1; }
  return (
    <div className="grid gap-4 md:grid-cols-[320px_1fr]">
      <svg viewBox="0 0 320 300" className="w-full">
        <circle cx={cx} cy={cy} r={R} fill="none" stroke="currentColor" className="text-border" strokeWidth={10} />
        {keys.map((k) => { const p = pt(hash(k), R - 22); const o = ownerOn(ring, k); return <circle key={k} cx={p.x} cy={p.y} r={3.5} fill={o.color} style={{ transition: "fill .4s" }}><title>{k} → {o.server}</title></circle>; })}
        {ring.map((r, i) => { const p = pt(r.pos); return <g key={i}><circle cx={p.x} cy={p.y} r={8} fill={r.color} stroke="white" strokeWidth={2} /><title>{r.server}</title></g>; })}
        <text x={cx} y={cy} textAnchor="middle" className="fill-muted-foreground text-[11px]">hash space 0 → 2³²</text>
      </svg>
      <div className="space-y-3 text-sm">
        <p className="text-muted-foreground">Servers (big dots) and keys (small dots) are hashed onto the same ring. A key belongs to the first server clockwise. Adding or removing a server only moves the keys in its arc.</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => change([...servers, `node-${String.fromCharCode(97 + servers.length)}`])} disabled={servers.length >= 8}>+ Add server</Button>
          <Button size="sm" variant="outline" onClick={() => change(servers.slice(0, -1))} disabled={servers.length <= 1}>− Remove server</Button>
          <label className="flex items-center gap-2 text-xs">Virtual nodes per server
            <input type="range" min={1} max={20} value={vnodes} onChange={(e) => setVnodes(Number(e.target.value))} className="accent-[var(--brand)]" /> {vnodes}
          </label>
        </div>
        {moved && <div className="grid grid-cols-2 gap-2">
          <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 p-2"><div className="text-2xl font-bold">{moved.ring}/{keys.length}</div><div className="text-xs">keys moved with consistent hashing</div></div>
          <div className="rounded-md border border-rose-500/40 bg-rose-500/10 p-2"><div className="text-2xl font-bold">{moved.mod}/{keys.length}</div><div className="text-xs">keys moved with hash(key) % N</div></div>
        </div>}
        <div className="space-y-1">
          {servers.map((s, i) => <div key={s} className="flex items-center gap-2 text-xs"><span className="size-2.5 rounded-full" style={{ background: NODE_COLORS[i % NODE_COLORS.length] }} /><span className="w-16 font-mono">{s}</span><div className="h-2 flex-1 rounded bg-muted"><div className="h-full rounded" style={{ width: `${((counts[s] ?? 0) / keys.length) * 100}%`, background: NODE_COLORS[i % NODE_COLORS.length] }} /></div><span className="w-8 text-right tabular-nums">{counts[s] ?? 0}</span></div>)}
          <p className="text-[11px] text-muted-foreground">Raise virtual nodes to even out the load bars.</p>
        </div>
      </div>
    </div>
  );
}

/** Token bucket rate limiter: refills continuously; each request spends a token. */
export function TokenBucketDemo() {
  const [capacity, setCapacity] = React.useState(5);
  const [rate, setRate] = React.useState(1);
  const [tokens, setTokens] = React.useState(5);
  const [log, setLog] = React.useState<{ t: number; ok: boolean }[]>([]);
  React.useEffect(() => {
    const id = window.setInterval(() => setTokens((t) => Math.min(capacity, t + rate / 10)), 100);
    return () => window.clearInterval(id);
  }, [capacity, rate]);
  const send = (n: number) => {
    let t = tokens;
    const out: { t: number; ok: boolean }[] = [];
    for (let i = 0; i < n; i++) { const ok = t >= 1; if (ok) t -= 1; out.push({ t: Date.now() + i, ok }); }
    setTokens(t);
    setLog((l) => [...out.reverse(), ...l].slice(0, 30));
  };
  const allowed = log.filter((l) => l.ok).length;
  return (
    <div className="grid gap-4 md:grid-cols-[200px_1fr]">
      <div className="flex flex-col items-center">
        <div className="text-xs text-muted-foreground">+{rate} token/s</div>
        <div className="text-xl">💧</div>
        <div className="relative h-48 w-28 overflow-hidden rounded-b-3xl border-4 border-t-0 border-foreground/40">
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-sky-600 to-sky-400 transition-[height] duration-100" style={{ height: `${(tokens / capacity) * 100}%` }} />
          <div className="absolute inset-0 grid place-items-center text-lg font-bold text-foreground mix-blend-difference">{tokens.toFixed(1)}</div>
        </div>
        <div className="mt-1 text-xs text-muted-foreground">capacity {capacity}</div>
      </div>
      <div className="space-y-3 text-sm">
        <p className="text-muted-foreground">Capacity = allowed burst. Refill rate = sustained requests per second. A request is allowed only if a whole token is available — otherwise HTTP 429.</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => send(1)}>Send 1 request</Button>
          <Button size="sm" variant="outline" onClick={() => send(8)}>Burst of 8</Button>
          <Button size="sm" variant="ghost" onClick={() => setLog([])}>Clear</Button>
        </div>
        <div className="flex flex-wrap gap-4 text-xs">
          <label className="flex items-center gap-2">Capacity <input type="range" min={1} max={20} value={capacity} onChange={(e) => { setCapacity(Number(e.target.value)); setTokens((t) => Math.min(Number(e.target.value), t)); }} className="accent-[var(--brand)]" />{capacity}</label>
          <label className="flex items-center gap-2">Refill/s <input type="range" min={0.5} max={10} step={0.5} value={rate} onChange={(e) => setRate(Number(e.target.value))} className="accent-[var(--brand)]" />{rate}</label>
        </div>
        <div className="flex flex-wrap gap-1">
          {log.map((l) => <span key={l.t} className={cn("rounded px-1.5 py-0.5 font-mono text-[10px] font-bold", l.ok ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-rose-500/15 text-rose-700 dark:text-rose-300")}>{l.ok ? "200" : "429"}</span>)}
        </div>
        {log.length > 0 && <p className="text-xs text-muted-foreground">{allowed} allowed, {log.length - allowed} throttled.</p>}
      </div>
    </div>
  );
}

/** LRU cache: get/put with capacity; shows recency order and evictions. */
export function LruDemo() {
  const [cap, setCap] = React.useState(4);
  const [items, setItems] = React.useState<string[]>([]);
  const [msg, setMsg] = React.useState("Request keys. Hits move to the front (most recent). On a miss the key is loaded from the DB; if full, the least recently used item (back) is evicted.");
  const [stats, setStats] = React.useState({ hit: 0, miss: 0 });
  const [flash, setFlash] = React.useState<string | null>(null);
  const access = (k: string) => {
    setFlash(k);
    setItems((cur) => {
      if (cur.includes(k)) { setMsg(`HIT ${k}: served from cache in ~1 ms, moved to the front.`); setStats((s) => ({ ...s, hit: s.hit + 1 })); return [k, ...cur.filter((x) => x !== k)]; }
      setStats((s) => ({ ...s, miss: s.miss + 1 }));
      if (cur.length >= cap) { setMsg(`MISS ${k}: read DB (~20 ms). Cache full → evict LRU '${cur[cur.length - 1]}'.`); return [k, ...cur.slice(0, cap - 1)]; }
      setMsg(`MISS ${k}: read DB (~20 ms) and cache it.`);
      return [k, ...cur];
    });
  };
  const total = stats.hit + stats.miss;
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap gap-1.5">{["A", "B", "C", "D", "E", "F"].map((k) => <Button key={k} size="sm" variant="outline" onClick={() => access(k)}>GET {k}</Button>)}
        <label className="ml-2 flex items-center gap-2 text-xs">capacity <input type="range" min={2} max={6} value={cap} onChange={(e) => { setCap(Number(e.target.value)); setItems((i) => i.slice(0, Number(e.target.value))); }} className="accent-[var(--brand)]" />{cap}</label>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">MRU →</span>
        {Array.from({ length: cap }, (_, i) => items[i]).map((k, i) => (
          <div key={i} className={cn("grid size-14 place-items-center rounded-lg border-2 text-lg font-bold transition-all duration-300", k ? "border-brand bg-brand/10" : "border-dashed border-border text-muted-foreground", k && k === flash && i === 0 && "scale-110")}>{k ?? "·"}</div>
        ))}
        <span className="text-xs text-muted-foreground">← LRU (evicted next)</span>
      </div>
      <div className="rounded-md bg-muted/60 px-3 py-2">{msg}</div>
      {total > 0 && <p className="text-xs text-muted-foreground">Hit ratio {Math.round((stats.hit / total) * 100)}% ({stats.hit}/{total}). Implementation: hash map (O(1) lookup) + doubly linked list (O(1) move/evict).</p>}
    </div>
  );
}
