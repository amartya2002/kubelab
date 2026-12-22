import { Info } from "lucide-react";
import { navigate } from "@ui/lib/router";
import { Badge } from "@ui/ui/badge";
import { Banner } from "@ui/ui/banner";
import { Button } from "@ui/ui/button";
import { Metric, MetricBand } from "@ui/ui/metric";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { Panel } from "@ui/ui/panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@ui/ui/tabs";
import type { UsageRow } from "@/shared/api/types";
import { costFromMicros, tokens } from "@/shared/lib/format";
import { ErrorNotice, Loading } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";

function Breakdown({ rows, empty, label }: { rows: UsageRow[]; empty: string; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.costMicros));
  if (rows.length === 0) return <p className="p-4 text-[13px] text-muted-foreground">{empty}</p>;
  return (
    <table className="w-full text-[13px]">
      <thead><tr className="border-b border-border/60 text-left text-xs text-muted-foreground"><th className="px-4 py-2 font-medium">{label}</th><th className="px-4 py-2 text-right font-medium">Runs</th><th className="px-4 py-2 text-right font-medium">Input</th><th className="px-4 py-2 text-right font-medium">Output</th><th className="px-4 py-2 text-right font-medium">Cost (simulated)</th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} className="border-b border-border/40 last:border-0">
            <td className="px-4 py-2"><div className="font-medium">{r.name || r.key}</div><div className="mt-1 h-1 w-full max-w-40 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand" style={{ width: `${(r.costMicros / max) * 100}%` }} /></div></td>
            <td className="px-4 py-2 text-right tabular-nums">{r.events}</td>
            <td className="px-4 py-2 text-right tabular-nums">{tokens(r.inputTokens)}</td>
            <td className="px-4 py-2 text-right tabular-nums">{tokens(r.outputTokens)}</td>
            <td className="px-4 py-2 text-right tabular-nums">{costFromMicros(r.costMicros)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function UsagePage() {
  const { id } = useWorkspace();
  const usage = useWorkspaceRead(["usage"], (a) => a.usage());
  const providers = useWorkspaceRead(["providers"], (a) => a.providers());
  const u = usage.data;
  if (usage.loading && !u) return <Loading shape="cards" page />;
  if (!u) return <ErrorNotice error={usage.error} onRetry={usage.reload} />;
  const maxDay = Math.max(1, ...u.byDay.map((d) => d.costMicros));
  return (
    <PageContainer>
      <PageHeader title="Usage" description={`${u.from} to ${u.to}`} meta={<Badge variant="warning">Simulated</Badge>} />
      <Banner tone="info" title="These numbers are simulated" description={u.note} />
      <MetricBand>
        <Metric label="Runs" value={String(u.totals.events)} />
        <Metric label="Input tokens" value={tokens(u.totals.inputTokens)} />
        <Metric label="Output tokens" value={tokens(u.totals.outputTokens)} />
        <Metric label="Simulated cost" value={costFromMicros(u.totals.costMicros)} />
      </MetricBand>
      <Panel title="Cost per day (simulated)">
        {u.byDay.length === 0 ? <p className="p-4 text-[13px] text-muted-foreground">No usage in this period yet. Run a conversation to generate some.</p> : (
          <div className="flex h-36 items-end gap-1 p-4" role="img" aria-label="Simulated cost per day">
            {u.byDay.map((d) => <div key={d.key} className="group relative flex-1 rounded-t bg-brand/80 hover:bg-brand" style={{ height: `${Math.max(4, (d.costMicros / maxDay) * 100)}%` }} title={`${d.key}: ${costFromMicros(d.costMicros)} · ${d.events} runs`} />)}
          </div>
        )}
      </Panel>
      <Tabs defaultValue="employee">
        <TabsList variant="line"><TabsTrigger value="employee">By employee</TabsTrigger><TabsTrigger value="provider">By provider</TabsTrigger><TabsTrigger value="model">By model</TabsTrigger><TabsTrigger value="project">By project</TabsTrigger></TabsList>
        <TabsContent value="employee" className="mt-4"><Panel flush><Breakdown label="Employee" rows={u.byEmployee} empty="No usage yet." /></Panel></TabsContent>
        <TabsContent value="provider" className="mt-4"><Panel flush><Breakdown label="Provider" rows={u.byProvider} empty="No usage yet." /></Panel></TabsContent>
        <TabsContent value="model" className="mt-4"><Panel flush><Breakdown label="Model" rows={u.byModel} empty="No usage yet." /></Panel></TabsContent>
        <TabsContent value="project" className="mt-4"><Panel flush><Breakdown label="Project" rows={u.byProject} empty="No usage yet." /></Panel></TabsContent>
      </Tabs>
      <Panel title="Providers and models" description="What this machine can run." actions={<Button size="sm" variant="outline" onClick={() => navigate(`/w/${id}/providers`)}>Configure</Button>} flush>
        <ul className="divide-y divide-border/60">
          {(providers.data?.providers ?? []).map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-[13px]" data-testid="provider-row" data-provider={p.id}>
              <div className="min-w-0 flex-1"><div className="font-medium">{p.name}</div><div className="text-xs text-muted-foreground">{p.models.map((m) => m.name).join(", ")}</div></div>
              {p.simulated && <Badge variant="outline">Simulated</Badge>}
              <Badge variant={p.available ? "success" : "neutral"}>{p.available ? "Available" : "Unavailable"}</Badge>
              {!p.available && p.reason && <span className="flex items-center gap-1 text-xs text-muted-foreground"><Info className="size-3.5" />{p.reason}</span>}
            </li>
          ))}
        </ul>
      </Panel>
    </PageContainer>
  );
}
