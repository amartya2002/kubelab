import type { QuizQuestion } from "@/features/learning/components/quiz";
import type { DEdge, DNode, Diagram, DScene } from "../components/diagram";

export interface SdTopic {
  id: string;
  title: string;
  emoji: string;
  category: "Approach" | "Building blocks" | "Data" | "Reliability" | "Case studies";
  level: 1 | 2 | 3;
  summary: string;
  concepts: { title: string; body: string }[];
  tradeoffs?: { option: string; good: string; bad: string }[];
  diagram: Diagram;
  demo?: "ring" | "bucket" | "lru";
  numbers?: string[];
  devops: string;
  interview: string[];
  quiz: QuizQuestion[];
}

const n = (id: string, label: string, icon: string, x: number, y: number): DNode => ({ id, label, icon, x, y });
const e = (...pairs: [string, string][]): DEdge[] => pairs.map(([from, to]) => ({ from, to }));
const s = (caption: string, flows: [string, string, string?, string?][] = [], extra: Partial<DScene> = {}): DScene => ({ caption, flows: flows.map(([from, to, label, color]) => ({ from, to, label, color })), ...extra });

export const SD_TOPICS: SdTopic[] = [
  {
    id: "interview-framework", title: "How to approach a design interview", emoji: "🧭", category: "Approach", level: 1,
    summary: "A repeatable 45-minute structure: requirements → estimates → API → high-level design → deep dives → trade-offs.",
    concepts: [
      { title: "1. Clarify requirements (5 min)", body: "Functional: what must users do? Non-functional: scale (DAU, QPS), latency, availability target, consistency needs, read/write ratio. Write them down; they justify every later choice." },
      { title: "2. Back-of-envelope estimates (5 min)", body: "QPS = DAU × actions/day ÷ 86,400 (≈10⁵ s). Peak ≈ 2–3× average. Storage = items/day × size × retention. These numbers decide whether one Postgres is enough or you need sharding." },
      { title: "3. API & data model (5 min)", body: "Define the core endpoints (POST /urls, GET /{code}) and main entities. Choose SQL vs NoSQL from access patterns, not hype." },
      { title: "4. High-level design (10 min)", body: "Draw clients → LB → stateless services → cache → database → async workers. Walk one request end-to-end." },
      { title: "5. Deep dives (15 min)", body: "Pick the hardest parts: hot keys, sharding, consistency, failure handling. Show you know the trade-offs." },
      { title: "6. Wrap up (5 min)", body: "Bottlenecks, monitoring (SLOs), what you'd do with 10× traffic, and what you deliberately left out." },
    ],
    diagram: {
      nodes: [n("req", "Requirements", "📝", 90, 80), n("est", "Estimates", "🧮", 250, 80), n("api", "API + data", "🔌", 410, 80), n("hld", "High-level", "🗺️", 570, 80), n("deep", "Deep dives", "🔬", 570, 250), n("wrap", "Trade-offs", "⚖️", 330, 250)],
      edges: e(["req", "est"], ["est", "api"], ["api", "hld"], ["hld", "deep"], ["deep", "wrap"]),
      height: 330,
      scenes: [
        s("Start by asking questions. Never jump to boxes. 'How many users? Read-heavy? What latency? Global?'", [], { highlight: ["req"] }),
        s("Turn requirements into numbers: 100M DAU × 10 reads = 1B/day ≈ 12k QPS average, ~30k peak.", [["req", "est", "DAU, ratios"]], { highlight: ["est"] }),
        s("Numbers decide the API and the data model.", [["est", "api", "QPS, storage"]], { highlight: ["api"] }),
        s("Draw the simplest design that meets the requirements; walk one request through it.", [["api", "hld"]], { highlight: ["hld"] }),
        s("Deep-dive where it breaks first at scale: hot partitions, cache misses, write amplification.", [["hld", "deep"]], { highlight: ["deep"] }),
        s("Close with trade-offs and what you'd monitor. Interviewers grade reasoning, not a 'correct' diagram.", [["deep", "wrap"]], { highlight: ["wrap"] }),
      ],
    },
    numbers: ["L1 cache ~1 ns", "RAM ~100 ns", "SSD random read ~100 µs", "Same-DC round trip ~0.5 ms", "Disk seek ~10 ms", "Cross-continent RTT ~150 ms", "1 day ≈ 86,400 s ≈ 10⁵ s", "1M req/day ≈ 12 QPS"],
    devops: "This is the same flow as an RFC/design doc for a platform change: requirements, capacity estimates, interfaces, rollout, risks.",
    interview: ["Say your assumptions out loud.", "Prefer boring, proven components.", "Quantify: 'Redis handles ~100k ops/s per node, so 3 nodes cover peak.'", "Always mention monitoring and failure modes."],
    quiz: [
      { q: "100M daily active users each make 20 requests/day. Average QPS?", options: ["~2,300", "~23,000", "~230,000", "~2,300,000"], answer: 1, why: "2×10⁹ / ~10⁵ s ≈ 2×10⁴ ≈ 23k QPS. Peak maybe 50–70k." },
      { q: "What should you do first in a design interview?", options: ["Draw microservices", "Clarify requirements and scale", "Pick a database", "Discuss Kubernetes"], answer: 1, why: "Requirements drive every decision that follows." },
      { q: "Which is slowest?", options: ["RAM read", "SSD random read", "Same-datacenter round trip", "Cross-continent round trip"], answer: 3, why: "~150 ms — physics (speed of light in fibre) dominates." },
    ],
  },
  {
    id: "scaling-basics", title: "Scaling: vertical vs horizontal", emoji: "📈", category: "Building blocks", level: 1,
    summary: "From one server to many: stateless services behind a load balancer, with state pushed to dedicated stores.",
    concepts: [
      { title: "Vertical scaling", body: "Bigger machine. Simple, no code changes, but has a ceiling, is a single point of failure, and gets expensive." },
      { title: "Horizontal scaling", body: "More machines. Needs a load balancer and STATELESS app servers: sessions go to Redis/DB, files to object storage." },
      { title: "Statelessness", body: "Any request can hit any instance. That's what makes autoscaling, rolling deploys and failover trivial — exactly what Kubernetes Deployments assume." },
    ],
    tradeoffs: [{ option: "Vertical", good: "Simple, strong consistency, no network hops", bad: "Ceiling, SPOF, downtime to resize" }, { option: "Horizontal", good: "Near-unlimited, fault tolerant, cheaper commodity nodes", bad: "Distributed complexity, state must move out" }],
    diagram: {
      nodes: [n("u", "Users", "👥", 70, 170), n("dns", "DNS", "🌐", 200, 60), n("lb", "Load balancer", "⚖️", 230, 170), n("a1", "App 1", "🖥️", 420, 80), n("a2", "App 2", "🖥️", 420, 170), n("a3", "App 3", "🖥️", 420, 260), n("cache", "Redis", "⚡", 620, 100), n("db", "Database", "🗄️", 620, 240)],
      edges: e(["u", "dns"], ["u", "lb"], ["lb", "a1"], ["lb", "a2"], ["lb", "a3"], ["a1", "cache"], ["a2", "cache"], ["a3", "cache"], ["a1", "db"], ["a2", "db"], ["a3", "db"]),
      scenes: [
        s("User resolves the domain via DNS → gets the load balancer IP.", [["u", "dns", "lookup"], ["dns", "u", "LB IP", "res"]]),
        s("LB spreads requests across identical, stateless app servers.", [["u", "lb", "HTTPS"], ["lb", "a1"], ["lb", "a2", undefined, "req"], ["lb", "a3"]]),
        s("Session/state lives in Redis, so any server can handle any user.", [["a1", "cache", "session"], ["a3", "cache", "session"]], { highlight: ["cache"] }),
        s("App 2 crashes. Health checks fail → LB stops routing to it. Users don't notice.", [["lb", "a1"], ["lb", "a3"]], { down: ["a2"] }),
        s("Traffic doubles: autoscaler adds instances. The database is now the bottleneck → read replicas, caching, sharding (next topics).", [["a1", "db", "SQL", "write"], ["a3", "db", "SQL", "write"]], { highlight: ["db"] }),
      ],
    },
    devops: "HPA + Deployment = horizontal scaling; VPA = vertical. Sticky sessions on an Ingress are a smell that the app keeps local state.",
    interview: ["State the bottleneck after each scaling step.", "Mention health checks and connection draining.", "Stateless app tier is a prerequisite for autoscaling."],
    quiz: [
      { q: "Why must app servers be stateless to scale horizontally?", options: ["Faster CPUs", "Any instance can serve any request, enabling LB, autoscaling and failover", "Saves disk", "Required by HTTP"], answer: 1, why: "Local state pins users to instances and is lost on crash." },
      { q: "After scaling app servers to 50, what typically becomes the bottleneck?", options: ["DNS", "The single database", "The CDN", "TLS"], answer: 1, why: "All instances share one database; it needs caching/replicas/sharding." },
    ],
  },
  {
    id: "load-balancing", title: "Load balancing", emoji: "⚖️", category: "Building blocks", level: 1,
    summary: "Distribute traffic, detect unhealthy backends, terminate TLS. L4 vs L7, algorithms, and health checks.",
    concepts: [
      { title: "L4 vs L7", body: "L4 (TCP/UDP) forwards connections by IP:port — fast, protocol-agnostic (AWS NLB, kube-proxy). L7 (HTTP) reads requests: route by host/path/header, retries, TLS termination (ALB, Nginx, Envoy, Ingress)." },
      { title: "Algorithms", body: "Round robin (simple), least connections (uneven request cost), weighted (canaries), consistent hash (cache affinity), power-of-two-choices (pick the less loaded of two random backends — great at scale)." },
      { title: "Health checks", body: "Active probes + passive outlier detection. Remove failing backends fast, add back slowly. Kubernetes readiness probes feed the same idea into EndpointSlices." },
    ],
    diagram: {
      nodes: [n("c", "Clients", "👥", 70, 170), n("lb", "L7 LB", "⚖️", 250, 170), n("b1", "api v1", "🖥️", 460, 70), n("b2", "api v1", "🖥️", 460, 170), n("b3", "api v2 (canary)", "🐤", 460, 270), n("hc", "Health checker", "🩺", 250, 300)],
      edges: [...e(["c", "lb"], ["lb", "b1"], ["lb", "b2"], ["lb", "b3"]), { from: "hc", to: "b1", dashed: true }, { from: "hc", to: "b2", dashed: true }, { from: "hc", to: "b3", dashed: true }],
      scenes: [
        s("Round robin: requests rotate across backends.", [["c", "lb"], ["lb", "b1", "#1"], ["lb", "b2", "#2"], ["lb", "b3", "#3"]]),
        s("Health checker probes /healthz on every backend.", [["hc", "b1", "GET /healthz", "async"], ["hc", "b2", undefined, "async"], ["hc", "b3", undefined, "async"]]),
        s("b2 fails 3 checks in a row → removed from rotation.", [["hc", "b2", "timeout", "err"], ["lb", "b1"], ["lb", "b3"]], { down: ["b2"] }),
        s("Weighted routing: 95% stable, 5% canary. Watch canary error rate before shifting more.", [["lb", "b1", "95%"], ["lb", "b3", "5%", "async"]], { highlight: ["b3"] }),
        s("L7 can route by path: /api → API pool, /static → CDN/object store. L4 can't see paths.", [["c", "lb", "GET /api/orders"], ["lb", "b1", "/api/*"]]),
      ],
    },
    devops: "Service (L4, kube-proxy/iptables/IPVS/eBPF) vs Ingress/Gateway API (L7). Readiness probe failures remove Pods from EndpointSlices — your LB health check inside the cluster.",
    interview: ["Say L4 or L7 and why.", "LBs themselves need redundancy (active-passive with VIP, or anycast / cloud-managed).", "Mention connection draining during deploys."],
    quiz: [
      { q: "Route /images to one pool and /api to another. Which LB?", options: ["L4", "L7", "DNS round robin", "Either"], answer: 1, why: "Only L7 parses the HTTP path." },
      { q: "Requests vary hugely in cost (some take 5s). Best algorithm?", options: ["Round robin", "Least connections / least outstanding requests", "Random", "IP hash"], answer: 1, why: "Avoids piling new requests onto busy backends." },
    ],
  },
  {
    id: "caching", title: "Caching", emoji: "⚡", category: "Building blocks", level: 2,
    summary: "Keep hot data close and in memory. Cache-aside, write strategies, eviction, invalidation, and stampedes.",
    concepts: [
      { title: "Cache-aside (lazy loading)", body: "App checks cache → miss → read DB → populate cache with TTL. Most common pattern; cache failure degrades to DB reads." },
      { title: "Write strategies", body: "Write-through (write cache + DB synchronously: fresh, slower writes). Write-back (cache first, DB later: fast, risk of loss). Write-around (DB only; cache filled on read)." },
      { title: "Eviction", body: "LRU (least recently used) is the default. LFU for skewed popularity. TTLs bound staleness." },
      { title: "Invalidation & stampedes", body: "'Two hard things': delete the key on write (not update) to avoid races. Hot key expiry → thousands of misses hit the DB at once (stampede): use request coalescing, jittered TTLs, or early refresh." },
    ],
    tradeoffs: [{ option: "Short TTL", good: "Fresher data", bad: "More DB load" }, { option: "Long TTL", good: "High hit ratio", bad: "Stale reads; invalidation matters more" }],
    diagram: {
      nodes: [n("app", "App server", "🖥️", 120, 170), n("cache", "Redis", "⚡", 380, 80), n("db", "Postgres", "🗄️", 380, 270), n("u", "User", "👤", 120, 40)],
      edges: e(["u", "app"], ["app", "cache"], ["app", "db"]),
      scenes: [
        s("GET /product/42 — check the cache first.", [["u", "app", "GET"], ["app", "cache", "GET product:42"]]),
        s("Cache MISS: read from the database (~10–50 ms).", [["cache", "app", "nil", "err"], ["app", "db", "SELECT", "req"]]),
        s("Store the result with a TTL, return to the user.", [["db", "app", "row", "res"], ["app", "cache", "SET ttl=300", "write"], ["app", "u", "200", "res"]]),
        s("Next request: cache HIT (~1 ms). Database not touched.", [["app", "cache", "GET"], ["cache", "app", "hit", "res"]], { highlight: ["cache"] }),
        s("Product updated: write DB, then DELETE the cache key (not update) to avoid stale races.", [["app", "db", "UPDATE", "write"], ["app", "cache", "DEL product:42", "err"]]),
        s("Stampede risk: a hot key expires and 10k requests miss at once. Use single-flight locks or refresh-ahead.", [["app", "db", "×10k", "err"]], { highlight: ["db"] }),
      ],
    },
    demo: "lru",
    devops: "Redis/Memcached clusters, CDN edge caches, kubelet image cache, and Docker layer cache all follow these rules. Monitor hit ratio and eviction rate.",
    interview: ["State what you cache, the key, TTL and invalidation path.", "Estimate memory: 1M items × 1 KB = 1 GB.", "Mention hot keys and stampede protection."],
    quiz: [
      { q: "On update, why delete the cache key instead of writing the new value?", options: ["Faster", "Avoids races where an older value overwrites a newer one", "Saves memory", "Redis requires it"], answer: 1, why: "Concurrent updates can interleave; deleting forces the next read to fetch fresh data." },
      { q: "Write-back caching risks…", options: ["Stale reads", "Data loss if the cache fails before flushing", "Higher write latency", "Lower hit ratio"], answer: 1, why: "Writes are acknowledged before reaching durable storage." },
      { q: "Hot key expires; DB overloaded by simultaneous misses. This is…", options: ["Cache stampede (thundering herd)", "Cache poisoning", "Write amplification", "Split brain"], answer: 0, why: "Fix with request coalescing, jittered TTLs, or refresh-ahead." },
    ],
  },
  {
    id: "replication-sharding", title: "Database replication & sharding", emoji: "🗄️", category: "Data", level: 2,
    summary: "Replicas scale reads and add redundancy; shards scale writes and storage by splitting data.",
    concepts: [
      { title: "Leader–follower replication", body: "Writes go to the leader; followers replicate the log and serve reads. Async replication → replication lag (read-your-writes issues). Sync → slower writes, stronger durability." },
      { title: "Failover", body: "Promote a follower when the leader dies. Danger: split brain (two leaders). Use consensus/fencing (Patroni + etcd, RDS Multi-AZ)." },
      { title: "Sharding (partitioning)", body: "Split rows by a shard key across databases. Range-based (easy scans, hot spots) vs hash-based (even spread, no range queries). Choose a key with high cardinality that matches access patterns (user_id)." },
      { title: "Pain points", body: "Cross-shard joins/transactions, resharding, hot partitions (celebrity user). Do it late; exhaust caching, replicas and vertical scaling first." },
    ],
    diagram: {
      nodes: [n("app", "App", "🖥️", 90, 170), n("router", "Shard router", "🧭", 260, 170), n("s1l", "Shard 1 leader", "👑", 470, 70), n("s1f", "Shard 1 replica", "📄", 650, 70), n("s2l", "Shard 2 leader", "👑", 470, 270), n("s2f", "Shard 2 replica", "📄", 650, 270)],
      edges: e(["app", "router"], ["router", "s1l"], ["router", "s2l"], ["s1l", "s1f"], ["s2l", "s2f"], ["router", "s1f"], ["router", "s2f"]),
      scenes: [
        s("Write for user 1001: hash(user_id) % 2 = 1 → shard 1 leader.", [["app", "router", "INSERT user 1001"], ["router", "s1l", "shard 1", "write"]]),
        s("Leader streams its WAL to the replica asynchronously.", [["s1l", "s1f", "WAL", "async"]]),
        s("Reads go to replicas to offload the leader.", [["app", "router", "SELECT"], ["router", "s1f", "read", "req"], ["router", "s2f", "read", "req"]]),
        s("Replication lag: a user writes then immediately reads from a lagging replica and doesn't see their change. Fix: read-your-writes from leader for a short window.", [["router", "s1f", "stale!", "err"]], { highlight: ["s1f"] }),
        s("Shard 2 leader dies → failover promotes the replica (with fencing to avoid split brain).", [["router", "s2f", "promoted", "write"]], { down: ["s2l"], highlight: ["s2f"] }),
      ],
    },
    devops: "StatefulSets + operators (CloudNativePG, Vitess, Strimzi) automate this on Kubernetes. Watch replication lag metrics; PodDisruptionBudgets protect quorum during node drains.",
    interview: ["Pick a shard key and defend it.", "Mention resharding strategy (consistent hashing, directory service).", "Explain how you handle replication lag."],
    quiz: [
      { q: "Read replicas primarily help with…", options: ["Write throughput", "Read throughput and availability", "Storage size", "Cross-shard joins"], answer: 1, why: "All writes still go to one leader." },
      { q: "Range sharding by created_at causes…", options: ["Even load", "A hot shard receiving all new writes", "No range queries", "Data loss"], answer: 1, why: "All recent timestamps land in the newest range." },
    ],
  },
  {
    id: "consistent-hashing", title: "Consistent hashing", emoji: "💍", category: "Data", level: 2,
    summary: "Distribute keys across nodes so adding/removing a node moves only ~1/N of the keys.",
    concepts: [
      { title: "Problem with hash % N", body: "Change N from 4 to 5 and ~80% of keys map to a different node → cache wiped / massive data movement." },
      { title: "The ring", body: "Hash servers and keys onto the same circle. A key belongs to the next server clockwise. Adding a server steals keys only from its neighbour." },
      { title: "Virtual nodes", body: "Each physical server appears many times on the ring, smoothing load and letting bigger servers take more vnodes." },
    ],
    diagram: {
      nodes: [n("c", "Client", "👤", 90, 170), n("lb", "Router", "🧭", 260, 170), n("a", "Cache A", "🟦", 470, 60), n("b", "Cache B", "🟨", 560, 190), n("cc", "Cache C", "🟩", 430, 300), n("d", "Cache D (new)", "🟪", 650, 300)],
      edges: e(["c", "lb"], ["lb", "a"], ["lb", "b"], ["lb", "cc"], ["lb", "d"]),
      scenes: [
        s("Keys map to the next node clockwise on the ring.", [["c", "lb", "user:42"], ["lb", "b", "→ B"]]),
        s("Add Cache D: only keys in D's arc move (from C). Everything else still hits.", [["lb", "d", "→ D", "write"]], { highlight: ["d"] }),
        s("Cache A fails: its keys move to the next node only; other nodes are untouched.", [["lb", "b", "A's keys", "write"]], { down: ["a"] }),
      ],
    },
    demo: "ring",
    devops: "Used by DynamoDB/Cassandra partitioning, Envoy/Nginx ring-hash load balancing (cache affinity), memcached clients, and Kafka-like partitioners.",
    interview: ["Contrast with modulo hashing numerically.", "Mention virtual nodes and replication to the next K nodes."],
    quiz: [
      { q: "With modulo hashing, going from 4 to 5 servers moves about…", options: ["20% of keys", "~80% of keys", "0%", "50%"], answer: 1, why: "A key stays only if hash%4 == hash%5, roughly 1 in 5." },
      { q: "Why virtual nodes?", options: ["Encryption", "Smoother key distribution and weighting", "Fewer servers", "Faster hashing"], answer: 1, why: "Many points per server average out uneven arcs." },
    ],
  },
  {
    id: "cap-consistency", title: "CAP, consistency & transactions", emoji: "🔺", category: "Data", level: 3,
    summary: "During a network partition you choose consistency or availability. Plus the spectrum of consistency models.",
    concepts: [
      { title: "CAP", body: "Partitions WILL happen, so the real choice is C or A during one. CP (etcd, ZooKeeper, Spanner): refuse writes without quorum. AP (Cassandra, DynamoDB default): accept writes, reconcile later." },
      { title: "PACELC", body: "Even without partitions: trade Latency vs Consistency. Synchronous cross-region replication is consistent but slow." },
      { title: "Consistency models", body: "Strong/linearizable > sequential > causal > read-your-writes > eventual. Choose per feature: bank balance strong; like counts eventual." },
      { title: "Quorums", body: "N replicas, write to W, read from R. If R + W > N, reads see the latest write. etcd uses Raft majority (3 nodes tolerate 1 failure, 5 tolerate 2)." },
      { title: "Distributed transactions", body: "2PC blocks on coordinator failure. Prefer sagas (local transactions + compensations) and the outbox pattern for microservices." },
    ],
    diagram: {
      nodes: [n("c1", "Client EU", "👤", 80, 90), n("c2", "Client US", "👤", 80, 260), n("n1", "Replica EU", "🗄️", 320, 90), n("n2", "Replica US", "🗄️", 320, 260), n("n3", "Replica Asia", "🗄️", 560, 175)],
      edges: e(["c1", "n1"], ["c2", "n2"], ["n1", "n2"], ["n1", "n3"], ["n2", "n3"]),
      scenes: [
        s("Healthy: writes replicate to a majority (2 of 3) before acknowledging.", [["c1", "n1", "write x=1"], ["n1", "n2", "replicate", "write"], ["n1", "n3", "replicate", "write"]]),
        s("Partition: EU is cut off from US and Asia.", [], { down: ["n1"] }),
        s("CP choice: EU has no majority → rejects the write (unavailable but consistent).", [["c1", "n1", "write x=2"], ["n1", "c1", "503 no quorum", "err"]]),
        s("AP choice: accept on both sides → conflicting values, reconciled later (last-write-wins, CRDTs, vector clocks).", [["c1", "n1", "x=2", "write"], ["c2", "n2", "x=3", "write"]], { highlight: ["n1", "n2"] }),
        s("Majority side (US+Asia) keeps serving in a CP system like etcd — this is why control planes use odd-sized quorums.", [["c2", "n2", "write ok", "res"], ["n2", "n3", "replicate", "write"]]),
      ],
    },
    devops: "etcd is CP: lose quorum and the Kubernetes API becomes read-only/unavailable. That's why you run 3 or 5 control-plane etcd members across zones, never 2 or 4.",
    interview: ["Pick consistency per feature, not per system.", "Know quorum math.", "Mention idempotency keys for retries."],
    quiz: [
      { q: "A 3-node etcd cluster loses 2 nodes. What happens?", options: ["Keeps writing", "No quorum: writes fail", "Promotes a new leader", "Switches to AP"], answer: 1, why: "Raft needs a majority (2 of 3) to commit." },
      { q: "N=3, W=2, R=2. Are reads guaranteed to see the latest acknowledged write?", options: ["Yes, R + W > N", "No", "Only with caching", "Only if W = N"], answer: 0, why: "Read and write sets must overlap in at least one replica." },
      { q: "Why run 3 etcd members instead of 4?", options: ["Cost only", "4 tolerates the same 1 failure as 3 but adds latency/cost", "4 is not allowed", "Even numbers are faster"], answer: 1, why: "Majority of 4 is 3, so it still tolerates only 1 failure." },
    ],
  },
  {
    id: "message-queues", title: "Message queues & event streaming", emoji: "📨", category: "Building blocks", level: 2,
    summary: "Decouple producers and consumers, absorb spikes, and process work asynchronously and reliably.",
    concepts: [
      { title: "Queue vs log", body: "Queues (SQS, RabbitMQ): each message consumed once, deleted after ack. Logs (Kafka, Kinesis): append-only, retained, many consumer groups replay at their own offset." },
      { title: "Delivery semantics", body: "At-most-once (may lose), at-least-once (may duplicate — default), exactly-once (expensive, scoped). Make consumers IDEMPOTENT." },
      { title: "Ordering & partitions", body: "Kafka orders only within a partition. Use a key (order_id) so related events land in the same partition. Parallelism = number of partitions." },
      { title: "Back-pressure & DLQ", body: "Queue depth is your autoscaling signal (KEDA). Poison messages go to a dead-letter queue after N retries." },
    ],
    diagram: {
      nodes: [n("api", "Order API", "🛒", 90, 170), n("q", "Kafka topic", "📨", 300, 170), n("pay", "Payments", "💳", 520, 60), n("mail", "Email", "✉️", 520, 170), n("ana", "Analytics", "📊", 520, 280), n("dlq", "DLQ", "☠️", 300, 300)],
      edges: e(["api", "q"], ["q", "pay"], ["q", "mail"], ["q", "ana"], ["mail", "dlq"]),
      scenes: [
        s("Checkout publishes OrderPlaced and returns 202 immediately — user doesn't wait for email/analytics.", [["api", "q", "OrderPlaced", "async"]]),
        s("Each consumer group reads independently at its own pace.", [["q", "pay", undefined, "async"], ["q", "mail", undefined, "async"], ["q", "ana", undefined, "async"]]),
        s("Black Friday spike: queue buffers; consumers autoscale on lag (KEDA) instead of the API falling over.", [["api", "q", "×50", "async"], ["q", "pay", "lag 40k", "err"]], { highlight: ["q"] }),
        s("Email consumer crashes mid-batch; on restart it re-reads from its last committed offset → duplicates. Idempotency key prevents double sends.", [["q", "mail", "redeliver", "async"]], { down: ["mail"] }),
        s("A malformed message fails 5 times → moved to the DLQ for inspection, the rest keep flowing.", [["mail", "dlq", "poison msg", "err"]]),
      ],
    },
    devops: "Argo Events, KEDA ScaledObjects on queue length, Kafka on Strimzi. Alert on consumer lag, not just broker health.",
    interview: ["Explain at-least-once + idempotent consumers.", "Partition key for ordering.", "Use the outbox pattern to publish events atomically with DB writes."],
    quiz: [
      { q: "Kafka guarantees ordering…", options: ["Globally", "Within a partition", "Never", "Per consumer group"], answer: 1, why: "Use a message key so related events share a partition." },
      { q: "Default practical delivery guarantee, so consumers must be…", options: ["Stateless", "Idempotent", "Synchronous", "Single-threaded"], answer: 1, why: "At-least-once means duplicates happen on retries/rebalances." },
      { q: "Best autoscaling signal for a queue consumer?", options: ["CPU", "Queue depth / consumer lag", "Memory", "Pod count"], answer: 1, why: "Lag directly measures unprocessed work." },
    ],
  },
  {
    id: "rate-limiting", title: "Rate limiting", emoji: "🚦", category: "Reliability", level: 2,
    summary: "Protect services from abuse and overload: token bucket, leaky bucket, fixed and sliding windows, distributed counters.",
    concepts: [
      { title: "Token bucket", body: "Tokens refill at rate r up to capacity b. Each request consumes one. Allows bursts up to b, sustained r. Used by AWS API Gateway, Envoy, Kubernetes client-go." },
      { title: "Leaky bucket", body: "Requests drain at a constant rate — smooths output, queues bursts." },
      { title: "Windows", body: "Fixed window counters are simple but allow 2× bursts at window edges. Sliding window log/counter fixes that." },
      { title: "Distributed", body: "Central Redis counter with INCR + EXPIRE (or Lua script) so all gateway instances share limits. Return 429 with Retry-After." },
    ],
    diagram: {
      nodes: [n("c", "Clients", "👥", 80, 170), n("gw", "API gateway", "🚦", 280, 170), n("r", "Redis counters", "⚡", 280, 310), n("svc", "Service", "🖥️", 500, 170)],
      edges: e(["c", "gw"], ["gw", "r"], ["gw", "svc"]),
      scenes: [
        s("Each request: gateway atomically checks/decrements the client's bucket in Redis.", [["c", "gw", "GET"], ["gw", "r", "EVAL token-bucket", "write"], ["r", "gw", "allowed", "res"], ["gw", "svc", undefined, "req"]]),
        s("Burst beyond capacity → 429 Too Many Requests with Retry-After.", [["c", "gw", "×100"], ["gw", "c", "429", "err"]]),
        s("Limits per API key/user/IP, tighter for expensive endpoints. The service stays healthy.", [["gw", "svc", "within budget", "req"]], { highlight: ["svc"] }),
      ],
    },
    demo: "bucket",
    devops: "Ingress-nginx limit-rps annotations, Envoy local/global rate limit, API Priority and Fairness in kube-apiserver (protects the control plane from noisy controllers).",
    interview: ["Where to enforce (edge/gateway) and the key (user/IP/API key).", "Atomicity in Redis (Lua).", "Fail-open vs fail-closed if Redis is down."],
    quiz: [
      { q: "Allow bursts of 20 but an average of 5 req/s. Configure a token bucket with…", options: ["capacity 5, rate 20/s", "capacity 20, rate 5/s", "capacity 1, rate 5/s", "capacity 20, rate 20/s"], answer: 1, why: "Capacity = burst, refill rate = sustained." },
      { q: "Fixed-window counter weakness:", options: ["Too slow", "Up to 2× the limit around window boundaries", "Needs ML", "Can't use Redis"], answer: 1, why: "Requests at the end of one window and the start of the next both pass." },
    ],
  },
  {
    id: "cdn-edge", title: "CDNs & object storage", emoji: "🌍", category: "Building blocks", level: 1,
    summary: "Serve static and cacheable content from the edge, close to users; store blobs in object storage.",
    concepts: [
      { title: "CDN", body: "Points of presence cache content near users: lower latency, offloaded origin, DDoS absorption. Control with Cache-Control headers and versioned asset URLs (app.3f9a.js)." },
      { title: "Object storage", body: "S3/GCS: cheap, durable (11 nines), HTTP-addressable. Store media, backups, artifacts. Use pre-signed URLs so clients upload directly without passing through your servers." },
      { title: "Invalidation", body: "Prefer immutable, fingerprinted URLs over purging. Short TTL for HTML, long TTL for assets." },
    ],
    diagram: {
      nodes: [n("u1", "User (Mumbai)", "👤", 80, 80), n("u2", "User (Mumbai)", "👤", 80, 260), n("edge", "CDN edge Mumbai", "🌍", 300, 170), n("origin", "Origin (us-east-1)", "🏢", 540, 90), n("s3", "S3 bucket", "🪣", 540, 260)],
      edges: e(["u1", "edge"], ["u2", "edge"], ["edge", "origin"], ["edge", "s3"]),
      scenes: [
        s("First request: edge miss → fetches from S3 across the world (~250 ms).", [["u1", "edge", "GET logo.png"], ["edge", "s3", "miss", "req"], ["s3", "edge", "200", "res"]]),
        s("Second user nearby: edge hit (~15 ms). Origin untouched.", [["u2", "edge", "GET logo.png"], ["edge", "u2", "HIT", "res"]], { highlight: ["edge"] }),
        s("Dynamic API calls still go to origin, but over the CDN's optimized backbone with TLS terminated at the edge.", [["u1", "edge", "/api"], ["edge", "origin", "/api", "req"]]),
        s("Uploads: app hands out a pre-signed S3 URL; the client uploads straight to S3.", [["u2", "s3", "PUT (pre-signed)", "write"]]),
      ],
    },
    devops: "CloudFront/Cloudflare in front of an ALB/Ingress; Terraform-managed cache behaviours; container registries are also served via CDNs (that's why image pulls are fast).",
    interview: ["Cache-Control strategy.", "Versioned assets instead of purges.", "Pre-signed URLs to keep large uploads off app servers."],
    quiz: [
      { q: "Best way to roll out a new JS bundle without stale CDN copies?", options: ["Purge everything", "Fingerprinted filenames (app.<hash>.js)", "TTL 0 everywhere", "Disable the CDN"], answer: 1, why: "New content = new URL; old URLs can be cached forever." },
      { q: "Users upload 2 GB videos. Best design?", options: ["Through app servers", "Pre-signed URL direct to object storage", "Store in the DB", "Email them"], answer: 1, why: "Keeps app servers stateless and avoids proxying huge bodies." },
    ],
  },
  {
    id: "microservices-gateway", title: "Microservices, API gateway & service mesh", emoji: "🧩", category: "Building blocks", level: 2,
    summary: "Split by business capability; a gateway at the edge; a mesh for service-to-service traffic, mTLS and observability.",
    concepts: [
      { title: "When to split", body: "Independent deploys, scaling and ownership. Cost: network calls, distributed failures, data consistency. Start with a modular monolith unless team size demands otherwise." },
      { title: "API gateway", body: "Single entry: auth, rate limiting, routing, request aggregation (BFF). Kong, AWS API Gateway, Envoy Gateway, Kubernetes Gateway API." },
      { title: "Service mesh", body: "Sidecar or ambient proxies (Istio, Linkerd, Cilium) add mTLS, retries, timeouts, traffic splitting and golden-signal metrics without app code." },
      { title: "Database per service", body: "Each service owns its data; others go through its API or events. Avoid a shared database that couples deploys." },
    ],
    diagram: {
      nodes: [n("c", "Mobile/Web", "📱", 70, 170), n("gw", "API gateway", "🚪", 230, 170), n("auth", "Auth", "🔐", 230, 310), n("ord", "Orders", "🛒", 440, 80), n("inv", "Inventory", "📦", 440, 260), n("odb", "Orders DB", "🗄️", 640, 80), n("idb", "Inventory DB", "🗄️", 640, 260)],
      edges: e(["c", "gw"], ["gw", "auth"], ["gw", "ord"], ["ord", "inv"], ["ord", "odb"], ["inv", "idb"]),
      scenes: [
        s("Gateway authenticates (JWT) once at the edge.", [["c", "gw", "POST /orders"], ["gw", "auth", "verify JWT"], ["auth", "gw", "ok", "res"]]),
        s("Routes to Orders, which calls Inventory over mTLS via the mesh.", [["gw", "ord"], ["ord", "inv", "reserve (mTLS)"]]),
        s("Each service owns its own database.", [["ord", "odb", undefined, "write"], ["inv", "idb", undefined, "write"]]),
        s("Inventory is slow: mesh enforces a 300 ms timeout + circuit breaker so Orders degrades gracefully instead of hanging.", [["ord", "inv", "timeout", "err"]], { highlight: ["inv"] }),
      ],
    },
    devops: "Gateway API HTTPRoutes, Istio VirtualService/DestinationRule, Linkerd ServiceProfiles. Mesh telemetry gives per-route latency without instrumenting code.",
    interview: ["Justify service boundaries.", "Timeouts, retries with backoff + jitter, circuit breakers.", "Distributed tracing with a correlation ID."],
    quiz: [
      { q: "Main argument AGAINST microservices for a 4-person startup?", options: ["They're slow", "Operational complexity outweighs benefits at that team size", "No Kubernetes support", "Security"], answer: 1, why: "Independent deployability matters when many teams step on each other." },
      { q: "What does a service mesh add without code changes?", options: ["Business logic", "mTLS, retries, timeouts, traffic metrics", "Database migrations", "UI"], answer: 1, why: "The proxy handles network concerns transparently." },
    ],
  },
  {
    id: "reliability", title: "Reliability: SLOs, retries & circuit breakers", emoji: "🛡️", category: "Reliability", level: 2,
    summary: "Design for failure: timeouts, retries with backoff, circuit breakers, bulkheads, graceful degradation and SLOs.",
    concepts: [
      { title: "SLI / SLO / error budget", body: "SLI: measured (99.95% of requests < 300 ms). SLO: target. Error budget = 1 − SLO; spend it on releases, freeze when exhausted." },
      { title: "Timeouts & retries", body: "Every network call needs a timeout. Retry only idempotent operations, with exponential backoff + jitter, and a retry budget — or retries amplify outages (retry storms)." },
      { title: "Circuit breaker", body: "After repeated failures, fail fast for a cool-down, then half-open to probe. Protects both caller and callee." },
      { title: "Bulkheads & degradation", body: "Isolate resources per dependency (separate pools). Serve cached or partial results instead of errors." },
      { title: "Redundancy", body: "Multi-AZ by default, multi-region for strict RTO/RPO. Availability of serial dependencies multiplies: 99.9% × 99.9% = 99.8%." },
    ],
    diagram: {
      nodes: [n("c", "Caller", "🖥️", 100, 170), n("cb", "Circuit breaker", "🔌", 320, 170), n("dep", "Recommendations", "🎯", 560, 170), n("fb", "Cached fallback", "📦", 320, 310)],
      edges: e(["c", "cb"], ["cb", "dep"], ["cb", "fb"]),
      scenes: [
        s("CLOSED: calls pass through normally.", [["c", "cb"], ["cb", "dep", "call"], ["dep", "cb", "200", "res"]], { notes: { cb: "CLOSED" } }),
        s("Dependency degrades: timeouts pile up; error rate crosses 50%.", [["cb", "dep", "timeout", "err"]], { down: ["dep"], notes: { cb: "errors 5/10" } }),
        s("OPEN: fail fast for 30 s and serve a cached fallback. Threads aren't exhausted waiting.", [["c", "cb"], ["cb", "fb", "fallback", "res"]], { down: ["dep"], notes: { cb: "OPEN" } }),
        s("HALF-OPEN: let one probe request through.", [["cb", "dep", "probe"]], { notes: { cb: "HALF-OPEN" } }),
        s("Probe succeeds → CLOSED again. Traffic resumes gradually.", [["cb", "dep", "call"], ["dep", "cb", "200", "res"]], { notes: { cb: "CLOSED" } }),
      ],
    },
    devops: "Istio outlierDetection = circuit breaking; PDBs + topology spread = bulkheads across failure domains; SLO burn-rate alerts in Prometheus/Sloth.",
    interview: ["Quantify availability targets (99.9% ≈ 43 min/month).", "Retry policy with jitter and budget.", "Graceful degradation per dependency."],
    quiz: [
      { q: "99.9% availability allows roughly how much downtime per month?", options: ["4 min", "43 min", "7 hours", "1 day"], answer: 1, why: "0.1% × 30 days × 24 h × 60 min ≈ 43 min." },
      { q: "Why add jitter to retry backoff?", options: ["Security", "Prevent synchronized retry waves (thundering herd)", "Lower latency", "Ordering"], answer: 1, why: "Clients retrying at the same instants hammer the recovering service." },
      { q: "Two serial dependencies each 99.9% available. Combined?", options: ["99.9%", "~99.8%", "99.99%", "~99%"], answer: 1, why: "Availabilities multiply for serial dependencies." },
    ],
  },
  {
    id: "case-url-shortener", title: "Case study: URL shortener", emoji: "🔗", category: "Case studies", level: 2,
    summary: "Read-heavy key-value service: ID generation, encoding, caching and redirects at 100:1 read/write.",
    concepts: [
      { title: "Requirements & numbers", body: "100M new URLs/month (~40 writes/s), 100:1 reads (~4k reads/s, peak 10k). 5 years × 1.2B × 500 B ≈ 3 TB." },
      { title: "Short code", body: "Base62 of a unique ID: 7 chars = 62⁷ ≈ 3.5 trillion codes. IDs from a counter service handing out ranges (no collisions), or Snowflake IDs. Hashing (MD5 prefix) needs collision checks." },
      { title: "Storage", body: "Simple key-value: code → long_url, created, owner. DynamoDB/Cassandra or sharded Postgres by code." },
      { title: "Read path", body: "Cache hot codes in Redis; CDN can cache 301s. Use 302 if you need click analytics on every hit; emit click events to Kafka asynchronously." },
    ],
    diagram: {
      nodes: [n("u", "User", "👤", 70, 170), n("api", "Shortener API", "🔗", 250, 170), n("idg", "ID range service", "🔢", 250, 310), n("cache", "Redis", "⚡", 470, 70), n("db", "KV store", "🗄️", 470, 250), n("k", "Click events", "📨", 660, 170)],
      edges: e(["u", "api"], ["api", "idg"], ["api", "cache"], ["api", "db"], ["api", "k"]),
      scenes: [
        s("POST /urls: API takes the next ID from its pre-allocated range (e.g. 1,000,000–1,000,999).", [["u", "api", "POST long URL"], ["api", "idg", "range", "req"], ["idg", "api", "[1M,1M+1k)", "res"]]),
        s("Encode ID 125 in base62 → 'cb'. Store code → URL.", [["api", "db", "PUT cb", "write"], ["api", "u", "sho.rt/cb", "res"]]),
        s("GET /cb: check Redis first (hot links).", [["u", "api", "GET /cb"], ["api", "cache", "GET cb"], ["cache", "api", "hit", "res"]]),
        s("Respond 302 redirect, publish click event asynchronously for analytics.", [["api", "u", "302 Location", "res"], ["api", "k", "click", "async"]]),
      ],
    },
    devops: "A perfect stateless Deployment + HPA behind an Ingress, Redis via operator, KV store managed. Ideal homework to build on Kind with KubeLab.",
    interview: ["Show the capacity math.", "Explain ID generation without collisions.", "301 vs 302 trade-off.", "Custom aliases and expiry."],
    quiz: [
      { q: "How many unique codes with 7 base62 characters?", options: ["~62 million", "~3.5 trillion", "~1 billion", "~7 million"], answer: 1, why: "62⁷ ≈ 3.52 × 10¹²." },
      { q: "Why might you return 302 instead of 301?", options: ["Faster", "301 is cached by browsers, so you lose per-click analytics", "301 is deprecated", "SEO"], answer: 1, why: "Permanent redirects are cached; temporary ones hit you every time." },
    ],
  },
  {
    id: "case-chat", title: "Case study: chat / messaging", emoji: "💬", category: "Case studies", level: 3,
    summary: "Real-time delivery with WebSockets, presence, message ordering, fan-out and offline delivery.",
    concepts: [
      { title: "Connections", body: "Persistent WebSocket per client to a gateway fleet. A connection registry (Redis: user → gateway node) lets any service find where a user is connected." },
      { title: "Message flow", body: "Persist first (Cassandra partitioned by conversation_id, clustered by message_id/time), then fan out to online recipients via pub/sub; push notifications for offline users." },
      { title: "Ordering & IDs", body: "Per-conversation monotonic IDs (Snowflake/sequence) give ordering; clients dedupe by client-generated message IDs for at-least-once delivery." },
      { title: "Presence", body: "Heartbeats with TTL keys; publish presence changes lazily to avoid storms in large groups." },
    ],
    diagram: {
      nodes: [n("a", "Alice", "👩", 70, 90), n("b", "Bob", "👨", 70, 270), n("g1", "WS gateway 1", "🔌", 260, 90), n("g2", "WS gateway 2", "🔌", 260, 270), n("chat", "Chat service", "💬", 460, 180), n("reg", "Session registry", "📇", 460, 320), n("store", "Message store", "🗄️", 660, 100), n("push", "Push (APNs/FCM)", "🔔", 660, 280)],
      edges: e(["a", "g1"], ["b", "g2"], ["g1", "chat"], ["g2", "chat"], ["chat", "reg"], ["chat", "store"], ["chat", "push"]),
      scenes: [
        s("Alice and Bob hold WebSocket connections to different gateway nodes; the registry knows who is where.", [["g1", "chat", "alice@g1", "async"], ["g2", "chat", "bob@g2", "async"]]),
        s("Alice sends a message: persisted first (durability), assigned an ordered ID.", [["a", "g1", "msg"], ["g1", "chat"], ["chat", "store", "INSERT", "write"]]),
        s("Look up Bob's gateway and push it over his socket.", [["chat", "reg", "where is bob?"], ["chat", "g2", "deliver", "res"], ["g2", "b", "msg", "res"]]),
        s("Bob offline → send a mobile push notification; he syncs from the store on reconnect using his last-seen message ID.", [["chat", "push", "notify", "async"]], { down: ["b"] }),
      ],
    },
    devops: "WebSocket gateways need long connection draining on deploys (high terminationGracePeriodSeconds, preStop), sticky L4 load balancing, and per-node connection limits.",
    interview: ["Persist before deliver.", "How a message finds the recipient's connection.", "Group chat fan-out costs.", "Offline sync with cursors."],
    quiz: [
      { q: "Why persist the message before delivering?", options: ["Speed", "So it isn't lost if delivery or a node fails", "Ordering only", "Encryption"], answer: 1, why: "Delivery can be retried from durable storage." },
      { q: "Deploying WebSocket gateways on Kubernetes, the main concern is…", options: ["CPU limits", "Draining long-lived connections gracefully", "Image size", "DNS"], answer: 1, why: "Killing pods drops thousands of sockets; clients must reconnect smoothly." },
    ],
  },
  {
    id: "case-news-feed", title: "Case study: news feed", emoji: "📰", category: "Case studies", level: 3,
    summary: "Fan-out on write vs on read, the celebrity problem, ranking, and caching timelines.",
    concepts: [
      { title: "Fan-out on write (push)", body: "When a user posts, insert the post ID into each follower's precomputed feed (Redis list). Reads are O(1); writes cost O(followers)." },
      { title: "Fan-out on read (pull)", body: "Build the feed at read time by merging recent posts from followees. Cheap writes, expensive reads." },
      { title: "Hybrid", body: "Push for normal users; pull for celebrities (millions of followers) and merge at read time. That's what large social networks do." },
      { title: "Ranking & pagination", body: "Store IDs, hydrate post content from cache. Cursor-based pagination, not offsets." },
    ],
    diagram: {
      nodes: [n("u", "Author", "✍️", 70, 170), n("post", "Post service", "📝", 240, 170), n("q", "Fan-out queue", "📨", 420, 80), n("w", "Fan-out workers", "⚙️", 600, 80), n("feed", "Feed cache", "⚡", 600, 260), n("r", "Reader", "👀", 420, 300)],
      edges: e(["u", "post"], ["post", "q"], ["q", "w"], ["w", "feed"], ["r", "feed"], ["r", "post"]),
      scenes: [
        s("Author posts; the post is stored and a fan-out job is queued.", [["u", "post", "new post"], ["post", "q", "fanout(postId)", "async"]]),
        s("Workers push the post ID into each follower's feed list.", [["q", "w", undefined, "async"], ["w", "feed", "LPUSH ×followers", "write"]]),
        s("Reader opens the app: feed is a single fast read.", [["r", "feed", "LRANGE 0 50"], ["feed", "r", "ids", "res"]]),
        s("Celebrity with 50M followers: skip fan-out; reader pulls their recent posts and merges at read time.", [["r", "post", "celebrity posts", "req"]], { highlight: ["post"] }),
      ],
    },
    devops: "Fan-out workers are a classic KEDA-scaled queue consumer; feed cache is a Redis cluster sized by followers × feed length × 8 bytes.",
    interview: ["Compare push vs pull with numbers.", "Celebrity problem → hybrid.", "Cache sizing and eviction for inactive users."],
    quiz: [
      { q: "Main drawback of fan-out on write?", options: ["Slow reads", "Huge write cost for users with millions of followers", "No caching", "Ordering"], answer: 1, why: "One post becomes millions of inserts." },
      { q: "Hybrid feed approach uses pull for…", options: ["All users", "High-follower accounts", "New users", "Nobody"], answer: 1, why: "Avoids the celebrity write explosion while keeping reads fast for most." },
    ],
  },
  {
    id: "case-cicd-platform", title: "Case study: multi-region platform on Kubernetes", emoji: "☸️", category: "Case studies", level: 3,
    summary: "Design a resilient, multi-region deployment platform: GitOps, global traffic, data replication and failover.",
    concepts: [
      { title: "Topology", body: "Per-region EKS/GKE clusters across 3 AZs, identical via GitOps (Argo CD ApplicationSets). Global DNS/anycast (Route 53 latency/failover, Cloudflare) routes users to the nearest healthy region." },
      { title: "Data", body: "Stateless tiers active-active. Data: either single-writer region with async replicas (simpler, RPO > 0) or globally distributed DB (Spanner, CockroachDB, DynamoDB global tables) for active-active writes." },
      { title: "Delivery", body: "Build once, sign, push to a replicated registry. Progressive rollout: one region canary → others, gated by SLO metrics (Argo Rollouts analysis)." },
      { title: "Failover", body: "Health-checked DNS failover; runbooks and regular game days. Define RTO/RPO up front." },
    ],
    diagram: {
      nodes: [n("u", "Global users", "🌐", 70, 170), n("dns", "Geo DNS / GSLB", "🧭", 230, 170), n("eu", "EU cluster", "☸️", 450, 80), n("us", "US cluster", "☸️", 450, 260), n("git", "Git + Argo CD", "🐙", 660, 170), n("dbeu", "DB EU", "🗄️", 660, 50), n("dbus", "DB US", "🗄️", 660, 300)],
      edges: [...e(["u", "dns"], ["dns", "eu"], ["dns", "us"], ["eu", "dbeu"], ["us", "dbus"], ["dbeu", "dbus"]), { from: "git", to: "eu", dashed: true }, { from: "git", to: "us", dashed: true }],
      scenes: [
        s("Users are routed to the nearest healthy region by latency-based DNS.", [["u", "dns"], ["dns", "eu", "EU users"], ["dns", "us", "US users"]]),
        s("Argo CD syncs the same Git state into both clusters — no snowflakes.", [["git", "eu", "sync", "async"], ["git", "us", "sync", "async"]]),
        s("Writes land in the EU primary; replicated asynchronously to US.", [["eu", "dbeu", "write", "write"], ["dbeu", "dbus", "replicate", "async"]]),
        s("EU region outage: health checks fail, DNS shifts all users to US; US replica is promoted (RPO = replication lag).", [["dns", "us", "all traffic"], ["us", "dbus", "promoted", "write"]], { down: ["eu", "dbeu"] }),
      ],
    },
    devops: "Everything here is your day job: ApplicationSets, external-dns, cert-manager, Velero backups, cluster-autoscaler/Karpenter, SLO-gated rollouts.",
    interview: ["State RTO/RPO and how the design meets them.", "Active-active vs active-passive trade-offs.", "How you test failover (game days)."],
    quiz: [
      { q: "Async cross-region DB replication means on regional failover…", options: ["Zero data loss", "Possible loss of the last few seconds of writes (RPO > 0)", "No downtime ever", "Writes are duplicated"], answer: 1, why: "Unreplicated writes in the failed region are lost or delayed." },
      { q: "Best way to keep two regional clusters identical?", options: ["kubectl apply by hand", "GitOps (Argo CD/Flux) from one repo", "Copy etcd", "Helm on laptops"], answer: 1, why: "Declarative, audited, continuously reconciled." },
    ],
  },
];

export const SD_CATEGORIES = ["Approach", "Building blocks", "Data", "Reliability", "Case studies"] as const;
export const sdTopic = (id: string) => SD_TOPICS.find((t) => t.id === id);
