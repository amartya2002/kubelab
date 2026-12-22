import { ArrowLeft, Check, Lightbulb, Search } from "lucide-react";
import * as React from "react";
import { cn } from "@ui/lib/utils";
import { navigate } from "@ui/lib/router";
import { Button } from "@ui/ui/button";
import { EmptyState } from "@ui/ui/empty-state";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { Panel } from "@ui/ui/panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@ui/ui/tabs";
import { BookmarkButton, CodeBlock, DoneButton, Ring } from "@/features/learning/components/widgets";
import { useLearning } from "@/features/learning/lib/progress";
import { Loading } from "@/shared/lib/ui";
import { useWorkspace } from "@/shared/lib/workspace";
import { VizFrame } from "../components/viz-frame";
import { PROBLEMS, problemById } from "../lib/problems";
import { PATTERNS, type Difficulty, type DsaProblem, type ProblemList } from "../lib/problem-types";
import { vizSpec } from "../lib/viz-registry";

const DIFF: Record<Difficulty, string> = {
  easy: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  medium: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  hard: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
};
const LISTS: { id: ProblemList | "all"; label: string }[] = [{ id: "all", label: "All" }, { id: "blind75", label: "Blind 75" }, { id: "neetcode150", label: "NeetCode 150" }];

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} className={cn("rounded-full border px-3 py-1 text-xs font-medium transition-colors", active ? "border-brand bg-brand text-brand-foreground" : "border-border hover:bg-muted")}>{children}</button>;
}

export function ProblemsPage() {
  const { id: wid } = useWorkspace();
  const learning = useLearning();
  const [q, setQ] = React.useState("");
  const [diff, setDiff] = React.useState<Difficulty | "all">("all");
  const [pattern, setPattern] = React.useState<string>("all");
  const [list, setList] = React.useState<ProblemList | "all">("all");
  const [status, setStatus] = React.useState<"all" | "todo" | "done" | "saved">("all");
  if (learning.loading) return <Loading shape="rows" page />;
  const done = PROBLEMS.filter((p) => learning.isDone("problem", p.id)).length;
  const count = (d: Difficulty) => ({ done: PROBLEMS.filter((p) => p.difficulty === d && learning.isDone("problem", p.id)).length, total: PROBLEMS.filter((p) => p.difficulty === d).length });
  const needle = q.trim().toLowerCase();
  const rows = PROBLEMS.filter((p) =>
    (diff === "all" || p.difficulty === diff) && (pattern === "all" || p.pattern === pattern) && (list === "all" || p.lists.includes(list)) &&
    (status === "all" || (status === "done" ? learning.isDone("problem", p.id) : status === "todo" ? !learning.isDone("problem", p.id) : learning.isSaved("problem", p.id))) &&
    (!needle || p.title.toLowerCase().includes(needle) || String(p.n) === needle || p.pattern.toLowerCase().includes(needle)));
  const present = PATTERNS.filter((pt) => PROBLEMS.some((p) => p.pattern === pt));
  return (
    <PageContainer>
      <button type="button" onClick={() => navigate(`/w/${wid}/dsa`)} className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" /> DSA topics</button>
      <PageHeader eyebrow="Learn · DSA" title="Interview problems" description="Classic LeetCode problems with progressive hints, a step-by-step approach, a commented Python solution, complexity, pitfalls and — for the key patterns — an animated visualization you can run on your own input." />
      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
          <Ring value={done} total={PROBLEMS.length} size={56} label={<span className="text-sm">{done}</span>} />
          <div className="text-xs text-muted-foreground"><div className="text-sm font-semibold text-foreground">{done} / {PROBLEMS.length}</div>solved</div>
        </div>
        {(["easy", "medium", "hard"] as const).map((d) => { const c = count(d); return (
          <div key={d} className="rounded-xl border border-border bg-card p-3">
            <div className={cn("inline-block rounded px-1.5 py-0.5 text-[11px] font-medium capitalize", DIFF[d])}>{d}</div>
            <div className="mt-1 text-sm font-semibold">{c.done} / {c.total}</div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${c.total ? (c.done / c.total) * 100 : 0}%` }} /></div>
          </div>); })}
      </div>
      <div className="mb-4 space-y-3">
        <div className="relative max-w-md"><Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title, number or pattern" aria-label="Search problems" className="h-9 w-full rounded-md border border-border bg-background pl-8 pr-2 text-sm" /></div>
        <div className="flex flex-wrap gap-1.5">{LISTS.map((l) => <Chip key={l.id} active={list === l.id} onClick={() => setList(l.id)}>{l.label}</Chip>)}<span className="mx-1 w-px bg-border" />{(["all", "easy", "medium", "hard"] as const).map((d) => <Chip key={d} active={diff === d} onClick={() => setDiff(d)}><span className="capitalize">{d}</span></Chip>)}<span className="mx-1 w-px bg-border" />{(["all", "todo", "done", "saved"] as const).map((s) => <Chip key={s} active={status === s} onClick={() => setStatus(s)}><span className="capitalize">{s}</span></Chip>)}</div>
        <div className="flex flex-wrap gap-1.5"><Chip active={pattern === "all"} onClick={() => setPattern("all")}>All patterns</Chip>{present.map((pt) => <Chip key={pt} active={pattern === pt} onClick={() => setPattern(pt)}>{pt}</Chip>)}</div>
      </div>
      {rows.length === 0 ? <EmptyState title="No problems match" description="Clear a filter or change the search." /> : (
        <div className="overflow-hidden rounded-xl border border-border">
          {rows.map((p) => {
            const isDone = learning.isDone("problem", p.id);
            return (
              <button key={p.id} type="button" onClick={() => navigate(`/w/${wid}/dsa/problems/${p.id}`)} className="flex w-full items-center gap-3 border-b border-border bg-card px-4 py-2.5 text-left text-sm last:border-b-0 hover:bg-muted/50">
                <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border", isDone ? "border-emerald-500 bg-emerald-500 text-white" : "border-border")}>{isDone && <Check className="size-3" />}</span>
                <span className="w-10 shrink-0 text-xs tabular-nums text-muted-foreground">{p.n}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{p.title}</span>
                {p.viz && <span className="hidden rounded bg-brand/10 px-1.5 py-0.5 text-[11px] font-medium text-brand sm:inline">▶ visual</span>}
                <span className="hidden text-xs text-muted-foreground md:inline">{p.pattern}</span>
                <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium capitalize", DIFF[p.difficulty])}>{p.difficulty}</span>
              </button>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}

function Hints({ hints }: { hints: string[] }) {
  const [shown, setShown] = React.useState(0);
  return (
    <div className="space-y-2">
      {hints.slice(0, shown).map((h, i) => <div key={h} className="rounded-md border-l-4 border-amber-500 bg-amber-500/5 px-3 py-2 text-sm"><b>Hint {i + 1}.</b> {h}</div>)}
      {shown < hints.length && <Button size="sm" variant="outline" onClick={() => setShown(shown + 1)}><Lightbulb /> {shown === 0 ? "Need a hint?" : "Another hint"} ({shown}/{hints.length})</Button>}
    </div>
  );
}

function Statement({ p }: { p: DsaProblem }) {
  return (
    <div className="space-y-4">
      <Panel title="Problem"><p className="text-sm leading-relaxed">{p.statement}</p></Panel>
      <Panel title="Examples">
        <div className="space-y-3">{p.examples.map(([i, o, why]) => (
          <div key={i} className="rounded-lg border border-border bg-muted/30 p-3 font-mono text-xs">
            <div><span className="text-muted-foreground">Input:</span> {i}</div>
            <div><span className="text-muted-foreground">Output:</span> {o}</div>
            {why && <div className="mt-1 font-sans text-muted-foreground">{why}</div>}
          </div>))}</div>
      </Panel>
      <Panel title="Constraints"><ul className="list-disc space-y-1 pl-5 text-sm">{p.constraints.map((c) => <li key={c}>{c}</li>)}</ul></Panel>
      <Panel title="Hints" description="Try first. Reveal one at a time."><Hints hints={p.hints} /></Panel>
    </div>
  );
}

export function ProblemDetailPage({ problemId }: { problemId: string }) {
  const { id: wid } = useWorkspace();
  const learning = useLearning();
  const p = problemById(problemId);
  if (!p) return <PageContainer><EmptyState title="Problem not found" description="This problem does not exist." /></PageContainer>;
  const idx = PROBLEMS.findIndex((x) => x.id === p.id);
  const prev = PROBLEMS[idx - 1], next = PROBLEMS[idx + 1];
  const done = learning.isDone("problem", p.id), saved = learning.isSaved("problem", p.id);
  const spec = p.viz ? vizSpec(p.viz) : undefined;
  return (
    <PageContainer>
      <button type="button" onClick={() => navigate(`/w/${wid}/dsa/problems`)} className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" /> All problems</button>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">#{p.n} · {p.pattern}</div>
          <h1 className="text-2xl font-bold">{p.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className={cn("rounded px-1.5 py-0.5 font-medium capitalize", DIFF[p.difficulty])}>{p.difficulty}</span>
            {p.lists.includes("blind75") && <span className="rounded bg-muted px-1.5 py-0.5">Blind 75</span>}
            {p.lists.includes("neetcode150") && <span className="rounded bg-muted px-1.5 py-0.5">NeetCode 150</span>}
            <span className="text-muted-foreground">Time {p.time} · Space {p.space}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <BookmarkButton saved={saved} onToggle={() => void learning.record("problem", p.id, saved ? "unbookmark" : "bookmark")} />
          <DoneButton done={done} xp={20} onToggle={() => void learning.record("problem", p.id, done ? "uncomplete" : "complete")} />
        </div>
      </div>
      <div className="mt-2 flex justify-between gap-2 text-xs">
        {prev ? <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => navigate(`/w/${wid}/dsa/problems/${prev.id}`)}>← {prev.title}</button> : <span />}
        {next && <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => navigate(`/w/${wid}/dsa/problems/${next.id}`)}>{next.title} →</button>}
      </div>
      <Tabs defaultValue="problem" className="mt-3">
        <TabsList variant="line" className="w-full border-b border-border">
          <TabsTrigger value="problem">📝 Problem</TabsTrigger>
          <TabsTrigger value="approach">🧭 Approach</TabsTrigger>
          <TabsTrigger value="solution">💻 Solution</TabsTrigger>
          {spec && <TabsTrigger value="visualize">▶️ Visualize</TabsTrigger>}
          <TabsTrigger value="notes">⚠️ Pitfalls &amp; follow-ups</TabsTrigger>
        </TabsList>
        <TabsContent value="problem" className="mt-4"><Statement p={p} /></TabsContent>
        <TabsContent value="approach" className="mt-4 space-y-4">
          <Panel title="The key insight"><p className="text-sm leading-relaxed">💡 {p.insight}</p></Panel>
          <Panel title="From brute force to optimal"><ol className="space-y-2">{p.approach.map((a, i) => <li key={a} className="flex gap-3 text-sm"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand/15 text-xs font-bold text-brand">{i + 1}</span><span className="pt-0.5">{a}</span></li>)}</ol></Panel>
          <Panel title="Complexity"><div className="flex gap-6 text-sm"><div><div className="text-xs text-muted-foreground">Time</div><b>{p.time}</b></div><div><div className="text-xs text-muted-foreground">Space</div><b>{p.space}</b></div></div></Panel>
        </TabsContent>
        <TabsContent value="solution" className="mt-4 space-y-4">
          {p.setup && <Panel title="Given definitions"><CodeBlock code={p.setup} lang="python" /></Panel>}
          <Panel title="Optimal solution (Python)"><CodeBlock code={p.code} lang="python" /></Panel>
          {p.brute && <Panel title="Naive version" description={p.brute.why}><CodeBlock code={p.brute.code} lang="python" /></Panel>}
        </TabsContent>
        {spec && <TabsContent value="visualize" className="mt-4"><Panel title="Watch it run" description="Edit the input and press Run. Use ← → to step, Space to play."><VizFrame spec={spec} /></Panel></TabsContent>}
        <TabsContent value="notes" className="mt-4 grid gap-4 md:grid-cols-2">
          <Panel title="Common pitfalls"><ul className="space-y-1.5 text-sm">{p.pitfalls.map((s) => <li key={s} className="flex gap-2"><span className="text-rose-500">✗</span>{s}</li>)}</ul></Panel>
          <Panel title="Follow-ups & variations">{p.followUps?.length ? <ul className="space-y-1.5 text-sm">{p.followUps.map((s) => <li key={s} className="flex gap-2"><span className="text-brand">▸</span>{s}</li>)}</ul> : <p className="text-sm text-muted-foreground">None listed.</p>}</Panel>
        </TabsContent>
      </Tabs>
    </PageContainer>
  );
}
