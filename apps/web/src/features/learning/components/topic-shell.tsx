import { ArrowLeft, ArrowRight, Eye, Lightbulb } from "lucide-react";
import * as React from "react";
import { navigate } from "@ui/lib/router";
import { Button } from "@ui/ui/button";
import { cn } from "@ui/lib/utils";
import type { LearningKind } from "@/shared/api/relay";
import { useWorkspace } from "@/shared/lib/workspace";
import { useLearning } from "../lib/progress";
import { BookmarkButton, CodeBlock, DoneButton, Ring } from "./widgets";

export interface TopicCardItem { id: string; title: string; emoji: string; summary: string; level: 1 | 2 | 3 }

const DIFF: Record<string, string> = { easy: "text-emerald-600 bg-emerald-500/10", medium: "text-amber-600 bg-amber-500/10", hard: "text-rose-600 bg-rose-500/10" };

/** Practice problem: try first, then reveal hint, then solution. */
export function ProblemCard({ p }: { p: { title: string; difficulty: string; prompt: string; hint: string; solution: string; explain: string } }) {
  const [stage, setStage] = React.useState(0);
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">{p.title}</h3>
        <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium capitalize", DIFF[p.difficulty])}>{p.difficulty}</span>
      </div>
      <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{p.prompt}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {stage < 1 && <Button size="sm" variant="outline" onClick={() => setStage(1)}><Lightbulb /> Hint</Button>}
        {stage < 2 && <Button size="sm" variant="outline" onClick={() => setStage(2)}><Eye /> Show solution</Button>}
      </div>
      {stage >= 1 && <div className="mt-3 rounded-md border-l-4 border-amber-500 bg-amber-500/5 px-3 py-2 text-sm">💡 {p.hint}</div>}
      {stage >= 2 && <div className="mt-3 space-y-2"><CodeBlock code={p.solution} lang="python" /><p className="text-sm text-muted-foreground">{p.explain}</p></div>}
    </div>
  );
}

/** Header with progress controls plus prev/next navigation shared by DSA and system design topic pages. */
export function TopicHeader({ kind, base, topics, id, title, emoji, eyebrow, summary }: { kind: LearningKind; base: string; topics: { id: string; title: string }[]; id: string; title: string; emoji: string; eyebrow: string; summary: string }) {
  const { id: wid } = useWorkspace();
  const learning = useLearning();
  const done = learning.isDone(kind, id);
  const saved = learning.isSaved(kind, id);
  const idx = topics.findIndex((t) => t.id === id);
  const prev = topics[idx - 1], next = topics[idx + 1];
  return (
    <div className="space-y-3">
      <button type="button" onClick={() => navigate(`/w/${wid}/${base}`)} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" /> All topics</button>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand/20 to-brand/5 text-3xl">{emoji}</div>
          <div className="min-w-0">
            <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{eyebrow}</div>
            <h1 className="text-2xl font-bold">{title}</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{summary}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <BookmarkButton saved={saved} onToggle={() => void learning.record(kind, id, saved ? "unbookmark" : "bookmark")} />
          <DoneButton done={done} xp={50} onToggle={() => void learning.record(kind, id, done ? "uncomplete" : "complete")} />
        </div>
      </div>
      <div className="flex justify-between gap-2 text-xs">
        {prev ? <button type="button" className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground" onClick={() => navigate(`/w/${wid}/${base}/${prev.id}`)}><ArrowLeft className="size-3.5" />{prev.title}</button> : <span />}
        {next && <button type="button" className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground" onClick={() => navigate(`/w/${wid}/${base}/${next.id}`)}>{next.title}<ArrowRight className="size-3.5" /></button>}
      </div>
    </div>
  );
}

/** Roadmap grid of topics grouped by category, with done/quiz status. */
export function TopicRoadmap({ kind, base, groups, total }: { kind: LearningKind; base: string; groups: { label: string; items: TopicCardItem[] }[]; total: number }) {
  const { id: wid } = useWorkspace();
  const learning = useLearning();
  const doneCount = groups.flatMap((g) => g.items).filter((t) => learning.isDone(kind, t.id)).length;
  const nextUp = groups.flatMap((g) => g.items).find((t) => !learning.isDone(kind, t.id));
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-5 rounded-xl border border-border bg-gradient-to-r from-brand/10 via-transparent to-transparent p-4">
        <Ring value={doneCount} total={total} size={72} label={<><div className="text-base">{doneCount}</div><div className="text-[10px] font-normal text-muted-foreground">of {total}</div></>} />
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{doneCount === total ? "Track complete! 🎉" : `${total - doneCount} topics to go`}</div>
          <div className="text-sm text-muted-foreground">Each topic: learn the idea → watch it animate → practice → pass the quiz. +50 XP per topic, up to +30 XP per quiz.</div>
        </div>
        {nextUp && <Button onClick={() => navigate(`/w/${wid}/${base}/${nextUp.id}`)}>Continue: {nextUp.title} <ArrowRight /></Button>}
      </div>
      {groups.map((g) => (
        <section key={g.label}>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g.label}</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {g.items.map((t) => {
              const p = learning.get(kind, t.id);
              const done = p?.completed === 1;
              return (
                <button key={t.id} type="button" onClick={() => navigate(`/w/${wid}/${base}/${t.id}`)}
                  className={cn("group relative flex gap-3 rounded-xl border p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-md", done ? "border-emerald-500/40 bg-emerald-500/5" : "border-border bg-card hover:border-brand/50")}>
                  <div className="text-3xl transition-transform group-hover:scale-110">{t.emoji}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-semibold">{t.title}</span>
                      {done && <span className="shrink-0 rounded-full bg-emerald-500 px-1.5 text-[10px] font-bold text-white">✓ DONE</span>}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{t.summary}</p>
                    <div className="mt-2 flex items-center gap-3 text-[11px] text-muted-foreground">
                      <span>{"●".repeat(t.level)}<span className="opacity-30">{"●".repeat(3 - t.level)}</span></span>
                      {p && p.bestScore > 0 && <span>Quiz best: {p.bestScore}%</span>}
                      {p?.bookmarked === 1 && <span>🔖</span>}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
