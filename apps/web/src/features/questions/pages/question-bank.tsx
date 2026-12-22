import { BookOpenCheck, Bookmark, CheckCircle2, Clock, Download, FilePenLine, Search, Shuffle } from "lucide-react";
import * as React from "react";
import { navigate } from "@ui/lib/router";
import { Button } from "@ui/ui/button";
import { EmptyState } from "@ui/ui/empty-state";
import { Input } from "@ui/ui/input";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { Panel } from "@ui/ui/panel";
import { cn } from "@ui/lib/utils";
import { Ring } from "@/features/learning/components/widgets";
import { useLearning } from "@/features/learning/lib/progress";
import { allQuestions, QUESTION_TRACKS } from "@/features/learning/lib/questions";
import { ErrorNotice, Loading, useAction, useDebounced } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";

const DIFF_STYLE: Record<string, string> = {
  beginner: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300", easy: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  intermediate: "bg-amber-500/12 text-amber-700 dark:text-amber-300", medium: "bg-amber-500/12 text-amber-700 dark:text-amber-300",
  advanced: "bg-rose-500/12 text-rose-700 dark:text-rose-300", hard: "bg-rose-500/12 text-rose-700 dark:text-rose-300",
};
const TYPE_ICON: Record<string, string> = { troubleshooting: "🚨", interview: "🎤", implementation: "🛠️" };

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} className={cn("inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors", active ? "border-brand bg-brand text-brand-foreground" : "border-border bg-card hover:bg-muted")}>{children}</button>;
}

export function QuestionBankPage() {
  const { id, api } = useWorkspace();
  const learning = useLearning();
  const questions = useWorkspaceRead(["questions", "every"], (a, signal) => allQuestions(a, signal));
  const { run, isBusy } = useAction();
  const [query, setQuery] = React.useState("");
  const [track, setTrack] = React.useState("all");
  const [status, setStatus] = React.useState<"all" | "todo" | "done" | "saved">("all");
  const [difficulty, setDifficulty] = React.useState("");
  const [type, setType] = React.useState("");
  const [topic, setTopic] = React.useState("");
  const search = useDebounced(query, 150).trim().toLowerCase();

  if (questions.loading && !questions.data) return <Loading shape="cards" page />;
  if (!questions.data) return <ErrorNotice error={questions.error} onRetry={questions.reload} />;
  const all = questions.data;
  const known = new Set(QUESTION_TRACKS.map((t) => t.id));
  const inTrack = (q: (typeof all)[number], t: string) => t === "all" || (t === "custom" ? q.collections.every((c) => !known.has(c) && c !== "kubernetes-interview-foundations") : q.collections.includes(t));
  const done = (pid: string) => learning.isDone("question", pid);
  const items = all.filter((q) => inTrack(q, track))
    .filter((q) => status === "all" || (status === "done" ? done(q.packageId) : status === "todo" ? !done(q.packageId) : learning.isSaved("question", q.packageId)))
    .filter((q) => !difficulty || q.difficulty === difficulty)
    .filter((q) => !type || q.questionType === type)
    .filter((q) => !topic || q.tags.includes(topic))
    .filter((q) => !search || `${q.title} ${q.description} ${q.tags.join(" ")}`.toLowerCase().includes(search));
  const topics = [...new Set(all.flatMap((q) => q.tags))].sort();
  const solved = all.filter((q) => done(q.packageId)).length;
  const random = () => {
    const pool = items.filter((q) => !done(q.packageId));
    const pick = (pool.length ? pool : items)[Math.floor(Math.random() * Math.max(1, (pool.length ? pool : items).length))];
    if (pick) navigate(`/w/${id}/questions/${encodeURIComponent(pick.id)}`);
  };
  const sync = () => void run(async () => { const r = await api.importStarterQuestions(); questions.reload(); return r; }, "Question library synchronized", "starter-pack");

  return (
    <PageContainer>
      <PageHeader eyebrow="Learn" title="DevOps & Kubernetes Questions"
        description="Certification tasks, interview questions and reproducible production incidents — each with the correct approach, the bad approach and why, commands to reproduce, and the fix."
        actions={<><Button variant="outline" loading={isBusy("starter-pack")} onClick={sync}><Download /> Sync starter library</Button><Button variant="outline" onClick={() => navigate(`/w/${id}/question-studio`)}><FilePenLine /> Studio</Button><Button onClick={random} disabled={items.length === 0}><Shuffle /> Random</Button></>} />

      {all.length === 0 ? (
        <Panel><EmptyState icon={<BookOpenCheck />} title="No questions yet" description="Load the bundled library (Kubernetes, CKA/CKAD/CKS, Docker, Linux, Terraform, CI/CD, observability, AWS) or import your own in Question Studio." action={<Button loading={isBusy("starter-pack")} onClick={sync}><Download /> Load starter library</Button>} /></Panel>
      ) : (
        <>
          <div className="flex items-center gap-4 rounded-xl border border-border bg-gradient-to-r from-sky-500/10 via-transparent to-transparent p-4">
            <Ring value={solved} total={all.length} size={64} color="#0ea5e9" />
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{solved} of {all.length} solved</div>
              <div className="text-xs text-muted-foreground">+25 XP per question solved. Use Random for interview-style drills.</div>
            </div>
          </div>

          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 scrollbar-thin">
            <Chip active={track === "all"} onClick={() => setTrack("all")}>All · {all.length}</Chip>
            {QUESTION_TRACKS.map((t) => {
              const inT = all.filter((q) => q.collections.includes(t.id));
              if (!inT.length) return null;
              const d = inT.filter((q) => done(q.packageId)).length;
              return <Chip key={t.id} active={track === t.id} onClick={() => setTrack(t.id)}>{t.emoji} {t.label} <span className="opacity-70">{d}/{inT.length}</span></Chip>;
            })}
            {all.some((q) => inTrack(q, "custom")) && <Chip active={track === "custom"} onClick={() => setTrack("custom")}>📦 Custom</Chip>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-56 flex-1">
              <Search aria-hidden className="pointer-events-none absolute left-2.5 top-2 size-4 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search title, description, tags…" aria-label="Search questions" className="pl-8" />
            </div>
            {(["all", "todo", "done", "saved"] as const).map((s) => <Chip key={s} active={status === s} onClick={() => setStatus(s)}>{{ all: "All", todo: "To do", done: "✓ Solved", saved: "🔖 Saved" }[s]}</Chip>)}
            <select aria-label="Difficulty" value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="h-8 rounded-md border border-border bg-background px-2 text-xs"><option value="">Any difficulty</option>{[...new Set(all.map((q) => q.difficulty))].map((d) => <option key={d} value={d} className="capitalize">{d}</option>)}</select>
            <select aria-label="Question type" value={type} onChange={(e) => setType(e.target.value)} className="h-8 rounded-md border border-border bg-background px-2 text-xs"><option value="">Any type</option>{[...new Set(all.map((q) => q.questionType))].map((d) => <option key={d} value={d}>{d}</option>)}</select>
            <select aria-label="Topic" value={topic} onChange={(e) => setTopic(e.target.value)} className="h-8 max-w-40 rounded-md border border-border bg-background px-2 text-xs"><option value="">Any topic</option>{topics.map((t) => <option key={t} value={t}>{t}</option>)}</select>
          </div>

          {items.length === 0 ? <Panel><EmptyState icon={<BookOpenCheck />} title="No matching questions" description="Try another track or clear filters." /></Panel> : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {items.map((q) => {
                const isDone = done(q.packageId);
                const isSaved = learning.isSaved("question", q.packageId);
                return (
                  <button key={q.id} type="button" onClick={() => navigate(`/w/${id}/questions/${encodeURIComponent(q.id)}`)}
                    className={cn("group flex flex-col rounded-xl border p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", isDone ? "border-emerald-500/40 bg-emerald-500/5" : "border-border bg-card hover:border-brand/50")}>
                    <div className="flex items-start gap-2">
                      <span className="text-xl" title={q.questionType}>{TYPE_ICON[q.questionType] ?? "📘"}</span>
                      <h2 className="min-w-0 flex-1 text-sm font-semibold leading-snug">{q.title}</h2>
                      {isSaved && <Bookmark className="size-4 shrink-0 fill-amber-400 text-amber-500" />}
                      {isDone && <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />}
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">{q.description}</p>
                    <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3 text-[11px]">
                      <span className={cn("rounded px-1.5 py-0.5 font-medium capitalize", DIFF_STYLE[q.difficulty] ?? "bg-muted")}>{q.difficulty}</span>
                      <span className="rounded bg-muted px-1.5 py-0.5 capitalize">{q.questionType}</span>
                      {q.estimatedMinutes > 0 && <span className="flex items-center gap-0.5 text-muted-foreground"><Clock className="size-3" />{q.estimatedMinutes}m</span>}
                      <span className="ml-auto flex gap-0.5">{QUESTION_TRACKS.filter((t) => q.collections.includes(t.id)).slice(0, 4).map((t) => <span key={t.id} title={t.label}>{t.emoji}</span>)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </PageContainer>
  );
}
