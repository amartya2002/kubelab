import { CheckCircle2, CircleAlert, ServerCog, Trash2 } from "lucide-react";
import * as React from "react";
import { Button } from "@ui/ui/button";
import { Input } from "@ui/ui/input";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { Panel } from "@ui/ui/panel";
import { EmptyState } from "@ui/ui/empty-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui/ui/select";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { ErrorNotice, Loading, useAction } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";
import { app } from "@/shared/api/relay";

export function ClusterManagerPage() {
  const { api } = useWorkspace();
  const [name, setName] = React.useState("kubelab-practice");
  const [runtime, setRuntime] = React.useState<"docker" | "podman">("podman");
  const providers = useWorkspaceRead(["cluster-providers"], () => app.clusterProviders());
  const connections = useWorkspaceRead(["clusters"], (a) => a.clusters());
  const { run, isBusy } = useAction();
  if ((providers.loading && !providers.data) || (connections.loading && !connections.data)) return <Loading shape="cards" page />;
  if (!providers.data) return <ErrorNotice error={providers.error} onRetry={providers.reload} />;
  if (!connections.data) return <ErrorNotice error={connections.error} onRetry={connections.reload} />;
  const kind = providers.data.providers.find((provider) => provider.id === "kind");
  const runtimePrerequisite = kind?.prerequisites.find((item) => item.id === runtime);
  const runtimeReady = !!runtimePrerequisite?.ready;
  return <PageContainer>
    <PageHeader title="Cluster Manager" eyebrow="Workspace" description="Use explicitly selected disposable clusters for hands-on labs. KubeLab never changes your default kubeconfig context." />
    <Panel title="Local providers">
      <div className="grid gap-3 md:grid-cols-2">{providers.data.providers.map((provider) => <div key={provider.id} className="rounded-md border border-border p-3"><div className="flex items-center gap-2 font-medium">{provider.available ? <CheckCircle2 className="size-4 text-emerald-500" /> : <CircleAlert className="size-4 text-amber-500" />}{provider.name}<span className="ml-auto text-xs text-muted-foreground">{provider.available ? "Ready" : "Unavailable"}</span></div><ul className="mt-2 space-y-1 text-xs text-muted-foreground">{provider.prerequisites.map((item) => <li key={item.id}>{item.name}: {item.ready ? item.version || "ready" : item.instructions || (item.installed ? "installed but unavailable" : "missing")}</li>)}</ul></div>)}</div>
    </Panel>
    <Panel title="Provision disposable Kind cluster" description="Creates a uniquely named local cluster and stores its container runtime for safe cleanup.">
      <div className="flex max-w-3xl flex-col gap-2 sm:flex-row">
        <Input value={name} onChange={(event) => setName(event.target.value)} aria-label="Cluster name" placeholder="kubelab-practice" />
        <Select items={[{ value: "podman", label: "Podman" }, { value: "docker", label: "Docker" }]} value={runtime} onValueChange={(value) => { if (value === "docker" || value === "podman") setRuntime(value); }}>
          <SelectTrigger aria-label="Container runtime" className="w-full sm:w-40"><SelectValue /></SelectTrigger>
          <SelectContent>{(item) => <SelectItem value={item.value}>{item.label}</SelectItem>}</SelectContent>
        </Select>
        <Button disabled={!kind?.available || !runtimeReady || !name.trim()} loading={isBusy("provision")} onClick={() => void run(async () => { await api.provisionCluster({ name: name.trim(), runtime }); connections.reload(); }, "Cluster is ready", "provision")}><ServerCog /> Provision</Button>
      </div>
      {!kind?.available && <p className="mt-2 text-xs text-muted-foreground">Kind and at least one supported container runtime must be available.</p>}
      {kind?.available && !runtimeReady && <p className="mt-2 text-xs text-muted-foreground">{runtimePrerequisite?.instructions || "The selected runtime service is unavailable. Select a responsive runtime above."}</p>}
    </Panel>
    <Panel title="Connections" flush>
      {connections.data.items.length === 0 ? <EmptyState icon={<ServerCog />} title="No connected clusters" description="Provision a disposable Kind cluster. Existing cluster connections are not yet supported." /> : <ul className="divide-y divide-border/60">{connections.data.items.map((cluster) => <li key={cluster.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
        <ServerCog className="size-4 shrink-0 text-brand" />
        <span className="min-w-0 flex-1"><span className="block font-medium">{cluster.name}</span><span className="block text-xs text-muted-foreground">{cluster.contextName} · {cluster.safetyClass} · {cluster.runtime ? cluster.runtime : "runtime unknown"}</span></span>
        <span className="text-xs text-muted-foreground">{cluster.status === "deleting" ? "Deletion pending · retryable" : "KubeLab managed"}</span>
        {cluster.runtime ? <ConfirmButton size="sm" variant="outline" destructive title={`${cluster.status === "deleting" ? "Retry deleting" : "Delete"} ${cluster.name}?`} description={`This removes the Kind cluster and all workloads on it using the recorded ${cluster.runtime} runtime. Clean up all lab sessions first.`} confirmLabel={cluster.status === "deleting" ? "Retry deletion" : "Delete cluster"} onConfirm={async () => { await run(async () => { await api.deleteCluster(cluster.id); connections.reload(); }, cluster.status === "deleting" ? "Cluster deletion resumed" : "Cluster deleted", `delete-cluster-${cluster.id}`); }} loading={isBusy(`delete-cluster-${cluster.id}`)}><Trash2 /> {cluster.status === "deleting" ? "Retry" : "Delete"}</ConfirmButton> : <span className="text-xs text-amber-700">Runtime not recorded; safe deletion is disabled.</span>}
      </li>)}</ul>}
    </Panel>
  </PageContainer>;
}
