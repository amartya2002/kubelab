import { navigate } from "@ui/lib/router";
import { Button } from "@ui/ui/button";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { useWorkspace } from "@/shared/lib/workspace";
import { PROBLEMS } from "../lib/problems";
import { EmptyState } from "@ui/ui/empty-state";
import { Panel } from "@ui/ui/panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@ui/ui/tabs";
import { Quiz } from "@/features/learning/components/quiz";
import { ProblemCard, TopicHeader, TopicRoadmap } from "@/features/learning/components/topic-shell";
import { CodeBlock } from "@/features/learning/components/widgets";
import { useLearning } from "@/features/learning/lib/progress";
import { Loading } from "@/shared/lib/ui";
import { Visualizer } from "../components/visualizer";
import { DSA_CATEGORIES, DSA_TOPICS, dsaTopic } from "../lib/content";

export function DsaPage() {
  const learning = useLearning();
  const { id: wid } = useWorkspace();
  if (learning.loading) return <Loading shape="cards" page />;
  return (
    <PageContainer>
      <PageHeader eyebrow="Learn" title="Data Structures & Algorithms" description="Patterns, not memorization. Every topic animates a real run of the algorithm so you can see why it works — then practice and quiz yourself." />
      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-gradient-to-r from-brand/10 via-transparent to-transparent p-4">
        <div className="min-w-0 flex-1"><div className="font-semibold">🧩 Interview problems <span className="text-xs font-normal text-muted-foreground">· {PROBLEMS.length} LeetCode classics</span></div><div className="text-sm text-muted-foreground">Blind 75 / NeetCode 150 style, with hints, solutions and animated walkthroughs.</div></div>
        <Button onClick={() => navigate(`/w/${wid}/dsa/problems`)}>Browse problems</Button>
      </div>
      <TopicRoadmap kind="dsa" base="dsa" total={DSA_TOPICS.length} groups={DSA_CATEGORIES.map((c) => ({ label: c, items: DSA_TOPICS.filter((t) => t.category === c) }))} />
    </PageContainer>
  );
}

export function DsaTopicPage({ topicId }: { topicId: string }) {
  const topic = dsaTopic(topicId);
  const learning = useLearning();
  if (!topic) return <PageContainer><EmptyState title="Topic not found" description="This DSA topic does not exist." /></PageContainer>;
  const best = learning.get("dsa", topic.id)?.bestScore ?? 0;
  return (
    <PageContainer>
      <TopicHeader kind="dsa" base="dsa" topics={DSA_TOPICS} id={topic.id} title={topic.title} emoji={topic.emoji} eyebrow={`DSA · ${topic.category}`} summary={topic.summary} />
      <Tabs defaultValue="learn" className="mt-2">
        <TabsList variant="line" className="w-full border-b border-border">
          <TabsTrigger value="learn">📖 Learn</TabsTrigger>
          <TabsTrigger value="visualize">▶️ Visualize</TabsTrigger>
          <TabsTrigger value="practice">🧩 Practice ({topic.problems.length})</TabsTrigger>
          <TabsTrigger value="quiz">✅ Quiz{best > 0 ? ` · ${best}%` : ""}</TabsTrigger>
        </TabsList>
        <TabsContent value="learn" className="mt-4 grid gap-4 lg:grid-cols-[1fr_20rem]">
          <div className="space-y-4">
            <Panel title="The idea">
              <div className="space-y-3 text-sm leading-relaxed">{topic.intuition.map((p) => <p key={p}>{p}</p>)}</div>
            </Panel>
            <Panel title="How to solve it — step by step">
              <ol className="space-y-2">{topic.recipe.map((r, i) => <li key={r} className="flex gap-3 text-sm"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand/15 text-xs font-bold text-brand">{i + 1}</span><span className="pt-0.5">{r.replace(/^\d+\.\s*/, "")}</span></li>)}</ol>
            </Panel>
            <Panel title="Template" description={topic.complexity}><CodeBlock code={topic.template} lang="python" /></Panel>
          </div>
          <div className="space-y-4">
            <Panel title="🔎 Recognize it when you see…"><ul className="space-y-1.5 text-sm">{topic.signals.map((s) => <li key={s} className="flex gap-2"><span className="text-brand">▸</span>{s}</li>)}</ul></Panel>
            <Panel title="☁️ DevOps connection"><p className="text-sm leading-relaxed text-muted-foreground">{topic.devops}</p></Panel>
            <Panel title="⚠️ Pitfalls"><ul className="space-y-1.5 text-sm">{topic.pitfalls.map((s) => <li key={s} className="flex gap-2"><span className="text-rose-500">✗</span>{s}</li>)}</ul></Panel>
          </div>
        </TabsContent>
        <TabsContent value="visualize" className="mt-4"><Panel><Visualizer variants={topic.viz} /></Panel></TabsContent>
        <TabsContent value="practice" className="mt-4 grid gap-3">
          <p className="text-sm text-muted-foreground">Try each on paper or in a REPL first. Reveal the hint only when stuck, the solution only after an honest attempt.</p>
          {topic.problems.map((p) => <ProblemCard key={p.title} p={p} />)}
        </TabsContent>
        <TabsContent value="quiz" className="mt-4"><Panel><Quiz questions={topic.quiz} bestScore={best} onFinish={(score) => void learning.record("dsa", topic.id, "quiz", score)} /></Panel></TabsContent>
      </Tabs>
    </PageContainer>
  );
}
