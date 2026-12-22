import { ArrowUpRight, Eye, FlaskConical, RotateCcw, TerminalSquare, Trash2 } from "lucide-react";
import * as React from "react";
import { navigate } from "@ui/lib/router";
import { Button } from "@ui/ui/button";
import { EmptyState } from "@ui/ui/empty-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui/ui/select";
import { Banner } from "@ui/ui/banner";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { Panel } from "@ui/ui/panel";
import type { KubeLabResource } from "@/shared/api/relay";
import { LabTerminal } from "@/features/labs/components/lab-terminal";
import { ErrorNotice, Loading, useAction } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";

export function LabsPage() {
  const { id, api } = useWorkspace();
  const [questionId, setQuestionId] = React.useState<string | null>(null);
  const [clusterId, setClusterId] = React.useState<string | null>(null);
  const [resourcesBySession, setResourcesBySession] = React.useState<Record<string, KubeLabResource[]>>({});
  const questions = useWorkspaceRead(["questions", "for-labs"], (client) => client.questions({ limit: 100 }));
  const clusters = useWorkspaceRead(["clusters"], (client) => client.clusters());
  const sessions = useWorkspaceRead(["labs"], (client) => client.labs());
  const { run, isBusy } = useAction();

  if ((questions.loading && !questions.data) || (clusters.loading && !clusters.data) || (sessions.loading && !sessions.data)) return <Loading shape="rows" page />;
  if (!questions.data) return <ErrorNotice error={questions.error} onRetry={questions.reload} />;
  if (!clusters.data) return <ErrorNotice error={clusters.error} onRetry={clusters.reload} />;
  if (!sessions.data) return <ErrorNotice error={sessions.error} onRetry={sessions.reload} />;

  const eligibleClusters = clusters.data.items.filter((cluster) => cluster.safetyClass === "disposable");
  const titleFor = (id: string) => questions.data!.items.find((question) => question.id === id)?.title ?? id;
  const start = () => {
    if (!questionId || !clusterId) return;
    void run(async () => {
      await api.createLab({ questionId, clusterConnectionId: clusterId });
      sessions.reload();
    }, "Isolated lab namespace created", "create-lab");
  };

  return <PageContainer>
    <PageHeader title="Practice Labs" eyebrow="Workspace" description="Create and clean up isolated namespaces for question work." />
    <Banner tone="info" title="Manifest setup and interactive terminals are available" description="Initialize applies validated, namespaced workload manifests. A real shell can be opened in a running container in the lab namespace. Readiness checks, reset, and automated validation are still in development." />
    <Panel title="Create a session" description="Choose a question and disposable cluster. Creating the owned namespace does not apply question content until you initialize the session.">
      {questions.data.items.length === 0 ? <EmptyState icon={<FlaskConical />} title="Import a question first" description="Question packages appear here after you import them in Question Studio." action={<Button variant="outline" onClick={() => navigate(`/w/${id}/question-studio`)}>Open Question Studio <ArrowUpRight /></Button>} /> : eligibleClusters.length === 0 ? <EmptyState icon={<FlaskConical />} title="No disposable cluster available" description="Provision a Kind cluster in Cluster Manager. Restricted and production connections cannot host lab sessions." action={<Button variant="outline" onClick={() => navigate(`/w/${id}/clusters`)}>Open Cluster Manager <ArrowUpRight /></Button>} /> : <div className="flex flex-col gap-3 md:flex-row md:items-end">
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-xs font-medium text-muted-foreground">Question
          <Select items={questions.data.items.map((question) => ({ value: question.id, label: `${question.title} · ${question.status}` }))} value={questionId} onValueChange={setQuestionId}>
            <SelectTrigger aria-label="Question" className="w-full"><SelectValue placeholder="Select a question" /></SelectTrigger>
            <SelectContent>{(question, index) => <SelectItem key={`${question.value}-${index}`} value={question.value}>{question.label}</SelectItem>}</SelectContent>
          </Select>
        </label>
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-xs font-medium text-muted-foreground">Disposable cluster
          <Select items={eligibleClusters.map((cluster) => ({ value: cluster.id, label: `${cluster.name} · ${cluster.contextName}` }))} value={clusterId} onValueChange={setClusterId}>
            <SelectTrigger aria-label="Disposable cluster" className="w-full"><SelectValue placeholder="Select a cluster" /></SelectTrigger>
            <SelectContent>{(cluster, index) => <SelectItem key={`${cluster.value}-${index}`} value={cluster.value}>{cluster.label}</SelectItem>}</SelectContent>
          </Select>
        </label>
        <Button disabled={!questionId || !clusterId} loading={isBusy("create-lab")} onClick={start}><FlaskConical /> Create lab session</Button>
      </div>}
    </Panel>
    <Panel title="Sessions" flush>
      {sessions.data.items.length === 0 ? <EmptyState icon={<FlaskConical />} title="No lab sessions" description="Created namespaces will be listed here with their question and cleanup action." /> : <ul className="divide-y divide-border/60">{sessions.data.items.map((session) => <li key={session.id} className="px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
        <FlaskConical className="size-4 shrink-0 text-brand" />
        <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{titleFor(session.questionId)}</div><div className="mt-0.5 text-xs text-muted-foreground">{session.namespace} · {session.status}{session.setupAppliedAt ? " · setup applied" : ""} · {new Date(session.createdAt).toLocaleString()}</div></div>
        {session.status !== "TERMINATED" && <Button size="sm" variant="outline" loading={isBusy(`resources-${session.id}`)} onClick={() => void run(async () => { const result = await api.labResources(session.id); setResourcesBySession((current) => ({ ...current, [session.id]: result.items })); }, "Lab resources loaded", `resources-${session.id}`)}><Eye /> Inspect</Button>}
        {resourcesBySession[session.id]?.some((resource) => resource.kind === "Pod") && <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><TerminalSquare className="size-3.5" /> Terminal below</span>}
        {(session.status === "CREATED" || session.status === "FAILED") && !session.setupAppliedAt && <Button size="sm" variant="outline" loading={isBusy(`initialize-${session.id}`)} onClick={() => void run(async () => { await api.initializeLab(session.id); sessions.reload(); }, "Question manifests applied", `initialize-${session.id}`)}><FlaskConical /> Initialize</Button>}
        {session.status !== "TERMINATED" && <Button size="sm" variant="outline" loading={isBusy(`cleanup-${session.id}`)} onClick={() => void run(async () => { await api.cleanupLab(session.id); sessions.reload(); }, "Lab namespace cleaned up", `cleanup-${session.id}`)}><Trash2 /> Clean up</Button>}
        {session.status === "FAILED" && <Button size="sm" variant="ghost" onClick={() => sessions.reload()}><RotateCcw /> Refresh</Button>}
        </div>
        {resourcesBySession[session.id] && <div className="mt-3 rounded-md border border-border/60 bg-muted/20 p-3">
          <div className="mb-2 text-xs font-medium text-muted-foreground">{resourcesBySession[session.id].length} namespaced resources · Secrets are excluded</div>
          {resourcesBySession[session.id].length === 0 ? <div className="text-sm text-muted-foreground">No supported resources found.</div> : <ul className="space-y-1">{resourcesBySession[session.id].map((resource) => <li key={`${resource.apiVersion}/${resource.kind}/${resource.metadata.name}`}>
            <details className="text-sm"><summary className="cursor-pointer"><span className="font-medium">{resource.kind}</span> <span className="text-muted-foreground">{resource.metadata.name}</span></summary><pre className="mt-2 max-h-72 overflow-auto rounded bg-background p-3 text-xs">{JSON.stringify(resource, null, 2)}</pre></details>
          </li>)}</ul>}
          <div className="mt-4"><LabTerminal workspaceId={id} labId={session.id} resources={resourcesBySession[session.id]} /></div>
        </div>}
      </li>)}</ul>}
    </Panel>
  </PageContainer>;
}
