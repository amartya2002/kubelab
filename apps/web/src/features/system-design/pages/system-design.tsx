import { EmptyState } from "@ui/ui/empty-state";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { Panel } from "@ui/ui/panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@ui/ui/tabs";
import { Quiz } from "@/features/learning/components/quiz";
import { TopicHeader, TopicRoadmap } from "@/features/learning/components/topic-shell";
import { useLearning } from "@/features/learning/lib/progress";
import { Loading } from "@/shared/lib/ui";
import { ArchDiagram } from "../components/diagram";
import { HashRingDemo, LruDemo, TokenBucketDemo } from "../components/demos";
import { SD_CATEGORIES, SD_TOPICS, sdTopic } from "../lib/content";

export function SystemDesignPage() {
  const learning = useLearning();
  if (learning.loading) return <Loading shape="cards" page />;
  return (
    <PageContainer>
      <PageHeader eyebrow="Learn" title="System Design" description="Watch requests flow through real architectures step by step, play with interactive building blocks, then test yourself. Every topic links back to what you run on Kubernetes." />
      <TopicRoadmap kind="sysdesign" base="system-design" total={SD_TOPICS.length} groups={SD_CATEGORIES.map((c) => ({ label: c, items: SD_TOPICS.filter((t) => t.category === c) }))} />
    </PageContainer>
  );
}

const DEMOS = { ring: { title: "Interactive: consistent hashing ring", C: HashRingDemo }, bucket: { title: "Interactive: token bucket", C: TokenBucketDemo }, lru: { title: "Interactive: LRU cache", C: LruDemo } };

export function SystemDesignTopicPage({ topicId }: { topicId: string }) {
  const topic = sdTopic(topicId);
  const learning = useLearning();
  if (!topic) return <PageContainer><EmptyState title="Topic not found" description="This system design topic does not exist." /></PageContainer>;
  const best = learning.get("sysdesign", topic.id)?.bestScore ?? 0;
  const demo = topic.demo ? DEMOS[topic.demo] : null;
  return (
    <PageContainer>
      <TopicHeader kind="sysdesign" base="system-design" topics={SD_TOPICS} id={topic.id} title={topic.title} emoji={topic.emoji} eyebrow={`System design · ${topic.category}`} summary={topic.summary} />
      <Tabs defaultValue="animate" className="mt-2">
        <TabsList variant="line" className="w-full border-b border-border">
          <TabsTrigger value="animate">▶️ Watch it flow</TabsTrigger>
          <TabsTrigger value="learn">📖 Concepts</TabsTrigger>
          {demo && <TabsTrigger value="demo">🎮 Play</TabsTrigger>}
          <TabsTrigger value="interview">🎤 Interview</TabsTrigger>
          <TabsTrigger value="quiz">✅ Quiz{best > 0 ? ` · ${best}%` : ""}</TabsTrigger>
        </TabsList>
        <TabsContent value="animate" className="mt-4"><Panel><ArchDiagram diagram={topic.diagram} /></Panel></TabsContent>
        <TabsContent value="learn" className="mt-4 grid gap-4 lg:grid-cols-[1fr_20rem]">
          <div className="space-y-3">
            {topic.concepts.map((c) => (
              <div key={c.title} className="rounded-lg border border-border bg-card p-4">
                <h3 className="font-semibold">{c.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{c.body}</p>
              </div>
            ))}
            {topic.tradeoffs && (
              <Panel title="⚖️ Trade-offs" flush>
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="px-4 py-2">Option</th><th className="px-4 py-2">👍 Good</th><th className="px-4 py-2">👎 Bad</th></tr></thead>
                  <tbody>{topic.tradeoffs.map((t) => <tr key={t.option} className="border-b border-border/60 last:border-0"><td className="px-4 py-2 font-medium">{t.option}</td><td className="px-4 py-2 text-emerald-700 dark:text-emerald-300">{t.good}</td><td className="px-4 py-2 text-rose-700 dark:text-rose-300">{t.bad}</td></tr>)}</tbody>
                </table>
              </Panel>
            )}
          </div>
          <div className="space-y-4">
            <Panel title="☁️ DevOps connection"><p className="text-sm leading-relaxed text-muted-foreground">{topic.devops}</p></Panel>
            {topic.numbers && <Panel title="🔢 Numbers to know"><ul className="space-y-1 font-mono text-xs">{topic.numbers.map((x) => <li key={x}>{x}</li>)}</ul></Panel>}
          </div>
        </TabsContent>
        {demo && <TabsContent value="demo" className="mt-4"><Panel title={demo.title}><demo.C /></Panel></TabsContent>}
        <TabsContent value="interview" className="mt-4">
          <Panel title="What interviewers look for">
            <ul className="space-y-2">{topic.interview.map((x) => <li key={x} className="flex gap-2 text-sm"><span className="text-brand">✓</span>{x}</li>)}</ul>
          </Panel>
        </TabsContent>
        <TabsContent value="quiz" className="mt-4"><Panel><Quiz questions={topic.quiz} bestScore={best} onFinish={(score) => void learning.record("sysdesign", topic.id, "quiz", score)} /></Panel></TabsContent>
      </Tabs>
    </PageContainer>
  );
}
