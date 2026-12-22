import { ArrowRight, Binary, Bookmark, Download, GraduationCap, Network, Target } from "lucide-react";
import * as React from "react";
import { navigate } from "@ui/lib/router";
import { Button } from "@ui/ui/button";
import { PageContainer } from "@ui/ui/page-header";
import { Panel } from "@ui/ui/panel";
import { cn } from "@ui/lib/utils";
import { DSA_TOPICS } from "@/features/dsa/lib/content";
import { SD_TOPICS } from "@/features/system-design/lib/content";
import { Heatmap, Ring, StreakFlame, TrophyCase, XPBar } from "@/features/learning/components/widgets";
import { badges, todayXP, useLearning } from "@/features/learning/lib/progress";
import { allQuestions } from "@/features/learning/lib/questions";
import { relativeTime } from "@/shared/lib/format";
import { ErrorNotice, Loading, useAction } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";

const DAILY_GOAL = 100;

function TrackCard({ icon, title, done, total, color, cta, onOpen, onContinue }: { icon: React.ReactNode; title: string; done: number; total: number; color: string; cta?: string; onOpen: () => void; onContinue?: () => void }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="flex flex-col rounded-xl border border-border bg-card p-4 transition-shadow hover:shadow-md">
      <button type="button" onClick={onOpen} className="flex items-center gap-3 text-left">
        <div className="grid size-10 place-items-center rounded-lg text-white [&_svg]:size-5" style={{ background: color }}>{icon}</div>
        <div className="min-w-0 flex-1"><div className="font-semibold">{title}</div><div className="text-xs text-muted-foreground">{done} of {total} done</div></div>
        <span className="text-lg font-bold tabular-nums">{pct}%</span>
      </button>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${pct}%`, background: color }} /></div>
      {cta && onContinue && <button type="button" onClick={onContinue} className="mt-3 flex items-center gap-1 self-start text-xs font-medium text-brand hover:underline">Next: {cta} <ArrowRight className="size-3" /></button>}
    </div>
  );
}

export function HomePage() {
  const { id, api } = useWorkspace();
  const { data, loading, error, reload, isDone } = useLearning();
  const questions = useWorkspaceRead(["questions", "every"], (a, signal) => allQuestions(a, signal));
  const { run, isBusy } = useAction();
  if (loading || (questions.loading && !questions.data)) return <Loading shape="cards" page />;
  if (error && !data.items.length && !data.days.length) return <ErrorNotice error={error} onRetry={reload} />;
  const qs = questions.data ?? [];
  const qDone = qs.filter((q) => isDone("question", q.packageId)).length;
  const dDone = DSA_TOPICS.filter((t) => isDone("dsa", t.id)).length;
  const sDone = SD_TOPICS.filter((t) => isDone("sysdesign", t.id)).length;
  const today = todayXP(data);
  const dayIndex = Math.floor(Date.now() / 86_400_000);
  const openQs = qs.filter((q) => !isDone("question", q.packageId));
  const nextQ = openQs.length ? openQs[dayIndex % openQs.length] : undefined;
  const nextD = DSA_TOPICS.find((t) => !isDone("dsa", t.id));
  const nextS = SD_TOPICS.find((t) => !isDone("sysdesign", t.id));
  const saved = data.items.filter((i) => i.bookmarked === 1);
  const nameOf = (kind: string, itemId: string) => kind === "dsa" ? DSA_TOPICS.find((t) => t.id === itemId)?.title : kind === "sysdesign" ? SD_TOPICS.find((t) => t.id === itemId)?.title : qs.find((q) => q.packageId === itemId)?.title;
  const open = (kind: string, itemId: string) => {
    if (kind === "dsa") return navigate(`/w/${id}/dsa/${itemId}`);
    if (kind === "sysdesign") return navigate(`/w/${id}/system-design/${itemId}`);
    const q = qs.find((x) => x.packageId === itemId);
    if (q) navigate(`/w/${id}/questions/${encodeURIComponent(q.id)}`);
  };
  const greeting = new Date().getHours() < 12 ? "Good morning" : new Date().getHours() < 18 ? "Good afternoon" : "Good evening";
  const missions = [
    nextQ && { icon: "🔧", label: "Solve a scenario", title: nextQ.title, xp: 25, go: () => navigate(`/w/${id}/questions/${encodeURIComponent(nextQ.id)}`) },
    nextD && { icon: nextD.emoji, label: "Learn a DSA pattern", title: nextD.title, xp: 50, go: () => navigate(`/w/${id}/dsa/${nextD.id}`) },
    nextS && { icon: nextS.emoji, label: "Design a system", title: nextS.title, xp: 50, go: () => navigate(`/w/${id}/system-design/${nextS.id}`) },
  ].filter(Boolean) as { icon: string; label: string; title: string; xp: number; go: () => void }[];

  return (
    <PageContainer>
      <section className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-brand/15 via-card to-card p-5">
        <div className="pointer-events-none absolute -right-10 -top-10 size-48 rounded-full bg-brand/10 blur-2xl" />
        <div className="relative flex flex-wrap items-center gap-6">
          <div className="min-w-64 flex-1">
            <h1 className="text-2xl font-bold">{greeting} 👋</h1>
            <p className="mb-4 text-sm text-muted-foreground">{today >= DAILY_GOAL ? "Daily goal smashed. Anything more is bonus XP." : data.stats.streak > 0 ? `Keep your ${data.stats.streak}-day streak alive — earn ${Math.max(0, DAILY_GOAL - today)} more XP today.` : "Start a streak today: finish one mission below."}</p>
            <XPBar summary={data} />
          </div>
          <StreakFlame streak={data.stats.streak} longest={data.stats.longestStreak} />
          <div className="flex flex-col items-center">
            <Ring value={today} total={DAILY_GOAL} size={76} color="#f97316" label={<><div className="text-sm">{today}</div><div className="text-[9px] font-normal text-muted-foreground">/ {DAILY_GOAL} XP</div></>} />
            <span className="mt-1 text-[11px] text-muted-foreground">Today's goal</span>
          </div>
        </div>
      </section>

      {missions.length > 0 && (
        <section>
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Target className="size-4 text-brand" /> Today's missions</h2>
          <div className="grid gap-3 md:grid-cols-3">
            {missions.map((m) => (
              <button key={m.label} type="button" onClick={m.go} className="group flex items-center gap-3 rounded-xl border border-border bg-card p-4 text-left transition-all hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-md">
                <span className="text-3xl transition-transform group-hover:scale-110">{m.icon}</span>
                <span className="min-w-0 flex-1"><span className="block text-[11px] uppercase tracking-wide text-muted-foreground">{m.label}</span><span className="line-clamp-2 text-sm font-semibold">{m.title}</span></span>
                <span className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-bold text-amber-700 dark:text-amber-300">+{m.xp}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="grid gap-3 md:grid-cols-3">
        <TrackCard icon={<GraduationCap />} title="DevOps & K8s questions" done={qDone} total={qs.length} color="#0ea5e9" cta={nextQ?.title} onOpen={() => navigate(`/w/${id}/questions`)} onContinue={nextQ ? () => navigate(`/w/${id}/questions/${encodeURIComponent(nextQ.id)}`) : undefined} />
        <TrackCard icon={<Binary />} title="Data structures & algorithms" done={dDone} total={DSA_TOPICS.length} color="#8b5cf6" cta={nextD?.title} onOpen={() => navigate(`/w/${id}/dsa`)} onContinue={nextD ? () => navigate(`/w/${id}/dsa/${nextD.id}`) : undefined} />
        <TrackCard icon={<Network />} title="System design" done={sDone} total={SD_TOPICS.length} color="#10b981" cta={nextS?.title} onOpen={() => navigate(`/w/${id}/system-design`)} onContinue={nextS ? () => navigate(`/w/${id}/system-design/${nextS.id}`) : undefined} />
      </section>

      {qs.length === 0 && (
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><div className="font-semibold">Load the question library</div><p className="text-sm text-muted-foreground">Add the bundled Kubernetes, DevOps and troubleshooting questions to this workspace.</p></div>
            <Button loading={isBusy("starter")} onClick={() => void run(async () => { await api.importStarterQuestions(); questions.reload(); }, "Question library loaded", "starter")}><Download /> Load questions</Button>
          </div>
        </Panel>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <Panel title="Activity" description={`${data.days.length} active days · best streak ${data.stats.longestStreak}`}><Heatmap days={data.days} /></Panel>
        <Panel title="Recent" flush>
          {data.recent.length === 0 ? <p className="p-4 text-sm text-muted-foreground">Your completed topics, quizzes and bookmarks show here.</p> : (
            <ul className="max-h-48 divide-y divide-border/60 overflow-y-auto">
              {data.recent.slice(0, 10).map((r) => (
                <li key={r.id}><button type="button" onClick={() => open(r.itemKind, r.itemId)} className="flex w-full items-center gap-2 px-4 py-2 text-left text-xs hover:bg-accent/40">
                  <span className="w-16 shrink-0 capitalize text-muted-foreground">{r.action}</span>
                  <span className="min-w-0 flex-1 truncate">{nameOf(r.itemKind, r.itemId) ?? r.itemId}</span>
                  {r.xp > 0 && <span className="font-bold text-amber-600">+{r.xp}</span>}
                  <span className="text-muted-foreground">{relativeTime(r.createdAt)}</span>
                </button></li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {saved.length > 0 && (
        <Panel title="Bookmarked for revision" actions={<Bookmark className="size-4 text-amber-500" />}>
          <div className="flex flex-wrap gap-2">
            {saved.map((b) => <button key={`${b.itemKind}:${b.itemId}`} type="button" onClick={() => open(b.itemKind, b.itemId)} className={cn("rounded-full border border-border px-3 py-1 text-xs hover:bg-muted")}>{b.itemKind === "dsa" ? "🧩" : b.itemKind === "sysdesign" ? "📐" : "🔧"} {nameOf(b.itemKind, b.itemId) ?? b.itemId}</button>)}
          </div>
        </Panel>
      )}

      <Panel title="Achievements"><TrophyCase items={badges(data, { dsa: DSA_TOPICS.length, sysdesign: SD_TOPICS.length })} /></Panel>
    </PageContainer>
  );
}
