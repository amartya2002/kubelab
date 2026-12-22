import { Pencil, Plus, Trash2, Wrench } from "lucide-react";
import * as React from "react";
import { Badge } from "@ui/ui/badge";
import { Button } from "@ui/ui/button";
import { EmptyState } from "@ui/ui/empty-state";
import { Input } from "@ui/ui/input";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { Panel } from "@ui/ui/panel";
import { Textarea } from "@ui/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@ui/ui/toggle-group";
import type { OpsKind, OpsRecord } from "@/shared/api/types";
import { PriorityBadge } from "@/shared/components/badges";
import { Choice } from "@/shared/components/choice";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { FormDialog } from "@/shared/components/form-dialog";
import { Labeled } from "@/shared/components/labeled";
import { isOverdue, label, shortDate } from "@/shared/lib/format";
import { ErrorNotice, Loading, useAction } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";

const ALL = "all";
const statuses = [{ value: "open", label: "Open" }, { value: "in_progress", label: "In progress" }, { value: "done", label: "Done" }];
const priorityOpts = ["low", "medium", "high", "urgent"].map((p) => ({ value: p, label: label(p) }));

/** The body the server expects when updating (PUT replaces the record). */
const bodyOf = (r: OpsRecord, over: Partial<OpsRecord> = {}) => { const m = { ...r, ...over }; return { kind: m.kind, title: m.title, status: m.status, priority: m.priority, ownerId: m.ownerId ?? "", dueDate: m.dueDate, details: m.details, data: m.data }; };

function RecordDialog({ open, onOpenChange, record, kinds, defaultKind, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; record?: OpsRecord; kinds: OpsKind[]; defaultKind: string; onSaved: () => void }) {
  const { api } = useWorkspace();
  const [f, setF] = React.useState({ kind: "", title: "", status: "open" as OpsRecord["status"], priority: "medium" as OpsRecord["priority"], dueDate: "", details: "", data: {} as Record<string, string> });
  React.useEffect(() => {
    if (!open) return;
    setF(record ? { kind: record.kind, title: record.title, status: record.status, priority: record.priority, dueDate: record.dueDate, details: record.details, data: Object.fromEntries(Object.entries(record.data ?? {}).map(([k, v]) => [k, String(v)])) } : { kind: defaultKind !== ALL ? defaultKind : kinds[0]?.id ?? "", title: "", status: "open", priority: "medium", dueDate: "", details: "", data: {} });
  }, [open, record, kinds, defaultKind]);
  const kind = kinds.find((k) => k.id === f.kind);
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={record ? "Edit record" : "New record"} wide submitDisabled={!f.kind}
      onSubmit={async () => {
        const data = Object.fromEntries((kind?.fields ?? []).filter((x) => f.data[x.key] !== undefined && f.data[x.key] !== "").map((x) => [x.key, x.type === "number" ? Number(f.data[x.key]) : f.data[x.key]]));
        const body = { kind: f.kind, title: f.title, status: f.status, priority: f.priority, dueDate: f.dueDate, details: f.details, data };
        if (record) await api.updateOpsRecord(record.id, body); else await api.createOpsRecord(body);
        onSaved();
      }}>
      {(e) => (<>
        <div className="grid gap-4 sm:grid-cols-2">
          <Labeled label="Kind" error={e.kind}><Choice aria-label="Kind" value={f.kind} disabled={!!record} onChange={(v) => setF({ ...f, kind: v, data: {} })} options={kinds.map((k) => ({ value: k.id, label: k.label }))} /></Labeled>
          <Labeled label="Title" htmlFor="op-t" error={e.title}><Input id="op-t" required value={f.title} onChange={(x) => setF({ ...f, title: x.target.value })} autoFocus /></Labeled>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Labeled label="Status"><Choice aria-label="Status" value={f.status} onChange={(v) => setF({ ...f, status: v as OpsRecord["status"] })} options={statuses} /></Labeled>
          <Labeled label="Priority"><Choice aria-label="Priority" value={f.priority} onChange={(v) => setF({ ...f, priority: v as OpsRecord["priority"] })} options={priorityOpts} /></Labeled>
          <Labeled label="Due date" htmlFor="op-d" error={e.dueDate}><Input id="op-d" type="date" value={f.dueDate} onChange={(x) => setF({ ...f, dueDate: x.target.value })} /></Labeled>
        </div>
        {(kind?.fields ?? []).length > 0 && <div className="grid gap-4 sm:grid-cols-2">{kind!.fields.map((fl) => <Labeled key={fl.key} label={fl.label} htmlFor={`op-f-${fl.key}`}><Input id={`op-f-${fl.key}`} type={fl.type === "number" ? "number" : fl.type === "date" ? "date" : "text"} value={f.data[fl.key] ?? ""} onChange={(x) => setF({ ...f, data: { ...f.data, [fl.key]: x.target.value } })} /></Labeled>)}</div>}
        <Labeled label="Details" htmlFor="op-det" error={e.details}><Textarea id="op-det" rows={3} value={f.details} onChange={(x) => setF({ ...f, details: x.target.value })} /></Labeled>
      </>)}
    </FormDialog>
  );
}

/** Simple operational records (vendors, equipment, compliance and so on). New kinds are added in the backend's registry, not here. */
export function OperationsPage() {
  const { api } = useWorkspace();
  const [kind, setKind] = React.useState(ALL);
  const kinds = useWorkspaceRead(["ops", "kinds"], (a) => a.opsKinds());
  const records = useWorkspaceRead(["ops", "records", kind], (a) => a.opsRecords({ kind: kind === ALL ? undefined : kind, limit: 500 }));
  const [dialog, setDialog] = React.useState<{ record?: OpsRecord } | null>(null);
  const { run } = useAction();
  if (records.loading && !records.data) return <Loading shape="rows" page />;
  if (!records.data || !kinds.data) return <ErrorNotice error={records.error ?? kinds.error} onRetry={records.reload} />;
  const kindLabel = new Map(kinds.data.items.map((k) => [k.id, k.label]));
  const items = records.data.items;
  return (
    <PageContainer>
      <PageHeader title="Operations" description="Operational records and the work to keep them in order." actions={<Button onClick={() => setDialog({})}><Plus /> New record</Button>} />
      <ToggleGroup value={[kind]} onValueChange={(v) => v[0] && setKind(v[0])} aria-label="Kind"><ToggleGroupItem value={ALL}>All</ToggleGroupItem>{kinds.data.items.map((k) => <ToggleGroupItem key={k.id} value={k.id}>{k.label}</ToggleGroupItem>)}</ToggleGroup>
      <Panel flush>
        {items.length === 0 ? <EmptyState icon={<Wrench />} title="No records" description="Track vendors, equipment, compliance items and other operational work." action={<Button onClick={() => setDialog({})}><Plus /> New record</Button>} /> : (
          <ul className="divide-y divide-border/60">
            {items.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-[13px]" data-testid="ops-row">
                <div className="min-w-0 flex-1"><div className="font-medium">{r.title}</div><div className="truncate text-xs text-muted-foreground">{[kindLabel.get(r.kind) ?? r.kind, r.details].filter(Boolean).join(" · ")}</div></div>
                {r.dueDate && <span className={isOverdue(r.dueDate, r.status) ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>Due {shortDate(r.dueDate)}</span>}
                <PriorityBadge priority={r.priority} />
                <Choice size="sm" className="w-36" aria-label={`Status of ${r.title}`} value={r.status} onChange={(v) => void run(async () => { await api.updateOpsRecord(r.id, bodyOf(r, { status: v as OpsRecord["status"] })); records.reload(); }, undefined, `st-${r.id}`)} options={statuses} />
                {r.status === "done" && <Badge variant="success">Done</Badge>}
                <Button size="icon-sm" variant="ghost" aria-label={`Edit ${r.title}`} onClick={() => setDialog({ record: r })}><Pencil /></Button>
                <ConfirmButton size="icon-sm" variant="ghost" aria-label={`Delete ${r.title}`} title={`Delete ${r.title}?`} confirmLabel="Delete record" destructive onConfirm={async () => { await api.deleteOpsRecord(r.id); records.reload(); }}><Trash2 /></ConfirmButton>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <RecordDialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)} record={dialog?.record} kinds={kinds.data.items} defaultKind={kind} onSaved={records.reload} />
    </PageContainer>
  );
}
