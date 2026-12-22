import { ArrowLeft, ArrowRight, Clock, Download, Eye, FlaskConical, Lightbulb, ShieldAlert, ThumbsDown, ThumbsUp } from "lucide-react";
import * as React from "react";
import { navigate } from "@ui/lib/router";
import { Button } from "@ui/ui/button";
import { EmptyState } from "@ui/ui/empty-state";
import { PageContainer } from "@ui/ui/page-header";
import { Panel } from "@ui/ui/panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@ui/ui/tabs";
import { cn } from "@ui/lib/utils";
import { BookmarkButton, CodeBlock, DoneButton } from "@/features/learning/components/widgets";
import { useLearning } from "@/features/learning/lib/progress";
import { allQuestions, QUESTION_TRACKS, questionXP } from "@/features/learning/lib/questions";
import { ErrorNotice, Loading } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";

function packageObject(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try { value = JSON.parse(value) as unknown; } catch { return {}; }
  }
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function lines(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    if (typeof item === "string") return item;
    if (item && typeof item === "object") {
      const record = item as Record<string, unknown>;
      return [record.title, record.description, record.text, record.content].find((part) => typeof part === "string") as string | undefined ?? JSON.stringify(item);
    }
    return String(item);
  });
}

const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {});
const CMD = /^(\s*#|kubectl|docker|terraform|helm|argocd|aws|eksctl|gh |git |curl|dig|openssl|ss |sudo|systemctl|journalctl|printf|cat |echo|mkdir|for |python|trivy|cosign|ETCDCTL|etcdutl|ssh|lsof|iostat|vmstat|top|uptime|df |du |: >|time |touch|go |npm|sleep|kill|ps |jq|topk|count\(|prometheus|\(sum)/;

function inlineCommands(value: string) {
  return value.split(/`([^`]+)`/g).map((part, index) => index % 2 === 1 ? <code key={index} className="rounded bg-muted px-1 py-0.5 font-mono text-xs">{part}</code> : part);
}

/** Renders a step as prose, as a command block, or as "label: command". */
function Step({ text }: { text: string }) {
  if (CMD.test(text) || text.includes("\n")) return <CodeBlock code={text} />;
  const m = /^([^:]{3,80}):\s+(.+)$/s.exec(text);
  if (m && CMD.test(m[2]!)) return <div className="space-y-1"><p className="text-sm">{m[1]}</p><CodeBlock code={m[2]!} /></div>;
  return <p className="text-sm">{inlineCommands(text)}</p>;
}

function Numbered({ items }: { items: string[] }) {
  return <ol className="space-y-3">{items.map((t, i) => <li key={`${i}-${t}`} className="flex gap-3"><span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-brand/15 text-xs font-bold text-brand">{i + 1}</span><div className="min-w-0 flex-1"><Step text={t} /></div></li>)}</ol>;
}

function Bullets({ items, tone = "brand" }: { items: string[]; tone?: "brand" | "good" | "bad" | "warn" }) {
  const mark = { brand: "text-brand", good: "text-emerald-600", bad: "text-rose-600", warn: "text-amber-600" }[tone];
  const sym = { brand: "▸", good: "✓", bad: "✗", warn: "!" }[tone];
  return <ul className="space-y-1.5 text-sm">{items.map((t, i) => <li key={`${i}-${t}`} className="flex gap-2"><span className={cn("shrink-0 font-bold", mark)}>{sym}</span><span>{inlineCommands(t)}</span></li>)}</ul>;
}

function Gate({ open, onOpen, label, children }: { open: boolean; onOpen: () => void; label: string; children: React.ReactNode }) {
  if (open) return <>{children}</>;
  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <EmptyState icon={<ShieldAlert />} title="Try it yourself first" description="Work out your approach from the scenario, reproduce it, and investigate. Then reveal." className="items-start px-0 py-2 text-left" />
        <Button variant="outline" onClick={onOpen}><Eye /> {label}</Button>
      </div>
    </Panel>
  );
}

export function QuestionDetailPage({ questionId }: { questionId: string }) {
  const { id } = useWorkspace();
  const learning = useLearning();
  const question = useWorkspaceRead(["question", questionId], (client) => client.question(questionId));
  const list = useWorkspaceRead(["questions", "every"], (a, signal) => allQuestions(a, signal));
  const [revealed, setRevealed] = React.useState(false);
  const [hintCount, setHintCount] = React.useState(0);
  if (question.loading && !question.data) return <Loading shape="detail" page />;
  if (!question.data) return <ErrorNotice error={question.error} onRetry={question.reload} />;

  const item = question.data.question;
  const c = packageObject(item.package);
  const solution = obj(c.solution), analysis = obj(c.solutionAnalysis), validation = obj(c.validation), setup = obj(c.setup);
  const objectives = lines(c.objectives), constraints = lines(c.constraints), hints = lines(c.hints), solutions = lines(c.solutions);
  const symptoms = lines(c.expectedSymptoms), investigate = lines(c.setupCommands), healthy = lines(c.healthyStateChecks), broken = lines(c.brokenStateVerification);
  const manualChecks = lines(validation.checks), manifests = lines(setup.manifests), repro = lines(c.reproductionSteps);
  const fix = lines(c.fixCommands), verify = lines(c.verifyCommands);
  const good = lines(solution.efficientApproach).length ? lines(solution.efficientApproach) : String(analysis.optimized ?? "").split("\n").filter(Boolean);
  const bad = lines(solution.inefficientApproaches).length ? lines(solution.inefficientApproaches) : String(analysis.unoptimized ?? "").split("\n").filter(Boolean);
  const alternatives = lines(solution.alternativeSolutions);
  const rootCause = typeof solution.rootCause === "string" ? solution.rootCause : undefined;
  const domains = obj(c.certificationDomains);
  const cleanup = typeof obj(c.cleanup).instructions === "string" ? String(obj(c.cleanup).instructions) : undefined;
  const cleanupCommands = lines(obj(c.cleanup).commands);
  const walkthrough = (Array.isArray(c.walkthrough) ? c.walkthrough : []).map((w) => obj(w)).map((w) => ({ title: String(w.title ?? ""), why: String(w.why ?? ""), commands: lines(w.commands), expect: String(w.expect ?? "") }));
  const interviewAnswer = typeof c.interviewAnswer === "string" ? c.interviewAnswer : undefined;
  const deepDive = lines(c.deepDive), followUps = lines(c.followUps), mistakes = lines(c.commonMistakes);

  const done = learning.isDone("question", item.packageId);
  const saved = learning.isSaved("question", item.packageId);
  const all = list.data ?? [];
  const idx = all.findIndex((q) => q.id === item.id);
  const prev = idx > 0 ? all[idx - 1] : undefined, next = idx >= 0 ? all[idx + 1] : undefined;
  const go = (qid: string) => navigate(`/w/${id}/questions/${encodeURIComponent(qid)}`);
  const downloadManifests = () => {
    const blob = new Blob([manifests.join("\n---\n") + "\n"], { type: "application/yaml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${item.packageId}.yaml`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const diffTone = { beginner: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300", intermediate: "bg-amber-500/15 text-amber-700 dark:text-amber-300", advanced: "bg-rose-500/15 text-rose-700 dark:text-rose-300" }[item.difficulty] ?? "bg-muted";

  return (
    <PageContainer>
      <div className="flex items-center justify-between gap-2 text-xs">
        <button type="button" onClick={() => navigate(`/w/${id}/questions`)} className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" /> All questions</button>
        <div className="flex gap-3">
          {prev && <button type="button" onClick={() => go(prev.id)} className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" /> Previous</button>}
          {next && <button type="button" onClick={() => go(next.id)} className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">Next <ArrowRight className="size-3.5" /></button>}
        </div>
      </div>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-3xl">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className={cn("rounded px-1.5 py-0.5 font-medium capitalize", diffTone)}>{item.difficulty}</span>
            <span className="rounded bg-muted px-1.5 py-0.5 capitalize">{item.questionType}</span>
            {item.estimatedMinutes > 0 && <span className="flex items-center gap-0.5 text-muted-foreground"><Clock className="size-3" />{item.estimatedMinutes} min</span>}
            {QUESTION_TRACKS.filter((t) => item.collections.includes(t.id)).map((t) => <span key={t.id} className="rounded-full border border-border px-1.5 py-0.5">{t.emoji} {t.label}</span>)}
          </div>
          <h1 className="mt-2 text-2xl font-bold leading-tight">{item.title}</h1>
        </div>
        <div className="flex items-center gap-2">
          {manifests.length > 0 && <Button variant="outline" size="sm" onClick={() => navigate(`/w/${id}/labs`)}><FlaskConical /> Lab</Button>}
          <BookmarkButton saved={saved} onToggle={() => void learning.record("question", item.packageId, saved ? "unbookmark" : "bookmark")} />
          <DoneButton done={done} xp={questionXP} onToggle={() => void learning.record("question", item.packageId, done ? "uncomplete" : "complete")} />
        </div>
      </header>

      <Tabs defaultValue="scenario">
        <TabsList variant="line" className="w-full overflow-x-auto border-b border-border">
          <TabsTrigger value="scenario">📋 Scenario</TabsTrigger>
          <TabsTrigger value="reproduce">🧪 Reproduce</TabsTrigger>
          {walkthrough.length > 0 && <TabsTrigger value="walkthrough">📖 Walkthrough ({walkthrough.length})</TabsTrigger>}
          <TabsTrigger value="investigate">🔎 Investigate</TabsTrigger>
          <TabsTrigger value="hints">💡 Hints{hints.length ? ` (${hintCount}/${hints.length})` : ""}</TabsTrigger>
          <TabsTrigger value="approach">⚖️ Right vs wrong</TabsTrigger>
          <TabsTrigger value="fix">🛠️ Fix & verify</TabsTrigger>
        </TabsList>

        <TabsContent value="scenario" className="mt-4 grid gap-4 lg:grid-cols-[1fr_18rem]">
          <div className="space-y-4">
            <Panel><p className="text-[15px] leading-relaxed">{item.description}</p></Panel>
            {symptoms.length > 0 && <Panel title="🚨 What you observe"><Bullets items={symptoms} tone="warn" /></Panel>}
            {constraints.length > 0 && <Panel title="Constraints"><Bullets items={constraints} /></Panel>}
          </div>
          <div className="space-y-4">
            {objectives.length > 0 && <Panel title="🎯 Objectives"><Bullets items={objectives} /></Panel>}
            {Object.keys(domains).length > 0 && <Panel title="📜 Exam domain"><ul className="space-y-1 text-sm">{Object.entries(domains).map(([k, v]) => <li key={k}><span className="font-semibold uppercase">{k}</span> · {String(v)}</li>)}</ul></Panel>}
          </div>
        </TabsContent>

        <TabsContent value="reproduce" className="mt-4 grid gap-4">
          {repro.length > 0 ? <Panel title="Reproduce it on a disposable cluster" description="Use kind or a lab namespace — never production."><Numbered items={repro} /></Panel>
            : <Panel><EmptyState title="Conceptual question" description="No reproduction steps — this one is about reasoning. Jump to Investigate or Right vs wrong." /></Panel>}
          {manifests.length > 0 && (
            <Panel title="Setup manifests (the broken state)" description="Namespaced and safe for Practice Labs." actions={<Button size="sm" variant="outline" onClick={downloadManifests}><Download /> scenario.yaml</Button>}>
              <div className="space-y-3">{manifests.map((m, i) => { let pretty = m; try { pretty = JSON.stringify(JSON.parse(m), null, 2); } catch { /* YAML stays as is */ } return <CodeBlock key={i} code={pretty} lang={`manifest ${i + 1}`} />; })}</div>
            </Panel>
          )}
          {cleanupCommands.length > 0 && (
            <Panel title="🧹 Delete everything you created" description="Run these when you are done so nothing is left on the cluster.">
              <div className="space-y-2">{cleanupCommands.map((f, i) => <Step key={`${i}-${f}`} text={f} />)}</div>
            </Panel>
          )}
        </TabsContent>

        <TabsContent value="walkthrough" className="mt-4">
          <Panel title="Step-by-step" description="Run each step in order. Every step says why you do it and what you should see.">
            <ol className="space-y-5">
              {walkthrough.map((w, i) => (
                <li key={`${i}-${w.title}`} className="flex gap-3">
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-brand/15 text-xs font-bold text-brand">{i + 1}</span>
                  <div className="min-w-0 flex-1 space-y-2">
                    <h3 className="font-semibold">{w.title}</h3>
                    {w.why && <p className="text-sm text-muted-foreground">{inlineCommands(w.why)}</p>}
                    {w.commands.map((cmd, k) => <CodeBlock key={`${k}-${cmd}`} code={cmd} />)}
                    {w.expect && <div className="rounded-md border-l-4 border-emerald-500 bg-emerald-500/5 px-3 py-1.5 text-sm"><span className="font-semibold">You should see: </span>{w.expect}</div>}
                  </div>
                </li>
              ))}
            </ol>
          </Panel>
          {cleanupCommands.length > 0 && <div className="mt-4"><Panel title="🧹 Delete everything you created"><div className="space-y-2">{cleanupCommands.map((f, i) => <Step key={`${i}-${f}`} text={f} />)}</div></Panel></div>}
        </TabsContent>

        <TabsContent value="investigate" className="mt-4 grid gap-4">
          {investigate.length > 0 && <Panel title="Commands to gather evidence" description="Replace placeholders like NODE, POD, NS with real names."><div className="space-y-2">{investigate.map((cmd, i) => <Step key={`${i}-${cmd}`} text={cmd} />)}</div></Panel>}
          <div className="grid gap-4 md:grid-cols-2">
            {broken.length > 0 && <Panel title="🔴 Confirm it's broken"><Bullets items={broken} tone="bad" /></Panel>}
            {healthy.length > 0 && <Panel title="🟢 What healthy looks like"><Bullets items={healthy} tone="good" /></Panel>}
          </div>
          {investigate.length + broken.length + healthy.length === 0 && <Panel><EmptyState title="No investigation commands" description="This question is conceptual." /></Panel>}
        </TabsContent>

        <TabsContent value="hints" className="mt-4">
          {hints.length === 0 ? <Panel><EmptyState title="No hints" description="Go straight for it." /></Panel> : (
            <Panel title="Hints — one at a time">
              <div className="space-y-2">
                {hints.slice(0, hintCount).map((h, i) => <div key={i} className="rounded-md border-l-4 border-amber-500 bg-amber-500/5 px-3 py-2 text-sm"><span className="mr-1 font-semibold">Hint {i + 1}.</span>{inlineCommands(h)}</div>)}
                {hintCount < hints.length && <Button variant="outline" size="sm" onClick={() => setHintCount(hintCount + 1)}><Lightbulb /> Show hint {hintCount + 1}</Button>}
              </div>
            </Panel>
          )}
        </TabsContent>

        <TabsContent value="approach" className="mt-4 grid gap-4">
          <Gate open={revealed} onOpen={() => setRevealed(true)} label="Reveal approaches">
            {interviewAnswer && <div className="rounded-xl border border-violet-500/40 bg-violet-500/5 p-4"><div className="text-xs font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300">Say this in an interview</div><p className="mt-1 text-sm leading-relaxed">{interviewAnswer}</p></div>}
            {deepDive.length > 0 && <Panel title="🧠 Deep dive"><div className="space-y-3 text-sm leading-relaxed">{deepDive.map((p, i) => <p key={i}>{inlineCommands(p)}</p>)}</div></Panel>}
            {rootCause && <div className="rounded-xl border border-sky-500/40 bg-sky-500/5 p-4"><div className="text-xs font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-300">Root cause</div><p className="mt-1 text-sm leading-relaxed">{rootCause}</p></div>}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border-2 border-emerald-500/40 bg-emerald-500/5 p-4">
                <h3 className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300"><ThumbsUp className="size-4" /> Correct approach</h3>
                <div className="mt-3"><Bullets items={good} tone="good" /></div>
                {typeof analysis.optimizedWhy === "string" && <p className="mt-3 border-t border-emerald-500/20 pt-3 text-sm text-muted-foreground"><strong className="text-foreground">Why it works: </strong>{analysis.optimizedWhy}</p>}
              </div>
              <div className="rounded-xl border-2 border-rose-500/40 bg-rose-500/5 p-4">
                <h3 className="flex items-center gap-2 font-semibold text-rose-700 dark:text-rose-300"><ThumbsDown className="size-4" /> Bad approach</h3>
                <div className="mt-3"><Bullets items={bad} tone="bad" /></div>
                {typeof analysis.unoptimizedWhy === "string" && <p className="mt-3 border-t border-rose-500/20 pt-3 text-sm text-muted-foreground"><strong className="text-foreground">Why it's bad: </strong>{analysis.unoptimizedWhy}</p>}
              </div>
            </div>
            {alternatives.length > 0 && <Panel title="Also valid"><Bullets items={alternatives} /></Panel>}
            {mistakes.length > 0 && <Panel title="⚠️ Common mistakes"><Bullets items={mistakes} tone="bad" /></Panel>}
            {followUps.length > 0 && <Panel title="🎤 Expect these follow-up questions"><Bullets items={followUps} /></Panel>}
            {good.length === 0 && solutions.length > 0 && <Panel title="Answer"><Bullets items={solutions} /></Panel>}
          </Gate>
        </TabsContent>

        <TabsContent value="fix" className="mt-4 grid gap-4">
          <Gate open={revealed} onOpen={() => setRevealed(true)} label="Reveal the fix">
            {fix.length > 0 && <Panel title="🛠️ Fix"><div className="space-y-2">{fix.map((f, i) => <Step key={`${i}-${f}`} text={f} />)}</div></Panel>}
            {verify.length > 0 && <Panel title="✅ Verify the fix"><div className="space-y-2">{verify.map((f, i) => <Step key={`${i}-${f}`} text={f} />)}</div></Panel>}
            {manualChecks.length > 0 && <Panel title="Validation checks"><div className="space-y-2">{manualChecks.map((f, i) => <Step key={`${i}-${f}`} text={f} />)}</div></Panel>}
            {fix.length + verify.length + manualChecks.length === 0 && <Panel title="Solution"><Bullets items={solutions.length ? solutions : good} /></Panel>}
            {cleanup && <Panel title="🧹 Cleanup"><p className="text-sm text-muted-foreground">{cleanup}</p></Panel>}
            {!done && <div className="flex justify-end"><DoneButton done={false} xp={questionXP} onToggle={() => void learning.record("question", item.packageId, "complete")} /></div>}
            {done && next && <div className="flex justify-end"><Button onClick={() => go(next.id)}>Next question <ArrowRight /></Button></div>}
          </Gate>
        </TabsContent>
      </Tabs>
    </PageContainer>
  );
}
