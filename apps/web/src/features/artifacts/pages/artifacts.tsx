import { FileText, Plus, Search } from "lucide-react";
import * as React from "react";
import { useLocation } from "@ui/lib/router";
import { Button } from "@ui/ui/button";
import { AnimatedSelectionList } from "@ui/lib/animated-selection";
import { EmptyState } from "@ui/ui/empty-state";
import { Input } from "@ui/ui/input";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { Choice } from "@/shared/components/choice";
import { FormDialog } from "@/shared/components/form-dialog";
import { Labeled } from "@/shared/components/labeled";
import { NewConversationDialog } from "@/shared/components/new-conversation-dialog";
import { MarkdownEditor } from "@/shared/patterns/markdown-editor";
import { relativeTime } from "@/shared/lib/format";
import { ErrorNotice, Loading, useDebounced } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";
import { ArtifactDialog } from "../components/artifact-dialog";
import { ARTIFACT_TYPES, TypeBadge, TypeIcon } from "../components/artifact-parts";

const ALL = "all";

function NewArtifactDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (id: string) => void }) {
  const { api } = useWorkspace();
  const [form, setForm] = React.useState({ name: "", type: "notes", content: "" });
  React.useEffect(() => { if (open) setForm({ name: "", type: "notes", content: "" }); }, [open]);
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title="New artifact" description="Write notes you want to keep and reuse in conversations." submitLabel="Create" wide onSubmit={async () => { const a = await api.createArtifact({ ...form, type: form.type as "notes" }); onCreated(a.id); }}>
      {(errors) => (
        <>
          <div className="grid gap-4 sm:grid-cols-[1fr_11rem]">
            <Labeled label="Name" htmlFor="na-name" error={errors.name}><Input id="na-name" required autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Labeled>
            <Labeled label="Type"><Choice aria-label="Type" value={form.type} onChange={(v) => setForm({ ...form, type: v })} options={ARTIFACT_TYPES.map((t) => ({ value: t.value, label: t.label }))} /></Labeled>
          </div>
          <Labeled label="Content" error={errors.content}><MarkdownEditor aria-label="Content" rows={10} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} /></Labeled>
        </>
      )}
    </FormDialog>
  );
}

/** Every artifact in the workspace: search, filter, open, edit, and start a conversation with some attached. */
export function ArtifactsPage() {
  const [q, setQ] = React.useState("");
  const [type, setType] = React.useState(ALL);
  const search = useDebounced(q.trim(), 250);
  const list = useWorkspaceRead(["artifacts", "list", type, search], (a) => a.artifacts({ type: type === ALL ? undefined : type, q: search || undefined, limit: 100 }));
  const loc = useLocation();
  const [open, setOpen] = React.useState<string | null>(() => new URLSearchParams(loc.search).get("open"));
  const [creating, setCreating] = React.useState(false);
  const [using, setUsing] = React.useState<string[] | null>(null);
  const items = list.data?.items ?? [];
  return (
    <PageContainer>
      <PageHeader title="Artifacts" description="Summaries, handoffs, decisions and notes you have kept. Attach them to a conversation to give the AI background." actions={<Button onClick={() => setCreating(true)}><Plus /> New artifact</Button>} />
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-56 flex-1 sm:max-w-sm"><Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" /><Input aria-label="Search artifacts" placeholder="Search names and content" className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="w-44"><Choice aria-label="Type" value={type} onChange={setType} options={[{ value: ALL, label: "All types" }, ...ARTIFACT_TYPES.map((t) => ({ value: t.value, label: t.label }))]} /></div>
      </div>
      {list.loading && !list.data ? <Loading shape="rows" /> : !list.data ? <ErrorNotice error={list.error} onRetry={list.reload} /> : items.length === 0 ? (
        <EmptyState icon={<FileText />} title={search || type !== ALL ? "No matches" : "No artifacts yet"} description={search || type !== ALL ? "Try different words or another type." : "Open a conversation and choose Create artifact, or write one yourself."} action={!search && type === ALL ? <Button onClick={() => setCreating(true)}><Plus /> New artifact</Button> : undefined} />
      ) : (
        <AnimatedSelectionList active={null} className="divide-y divide-border/60 rounded-xl border-hair bg-card" aria-label="Artifacts">
          {items.map((a) => (
            <div key={a.id} data-selection-item="" data-active="false">
              <button type="button" onClick={() => setOpen(a.id)} className="relative z-10 flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-transparent" data-testid="artifact-row">
                <TypeIcon type={a.type} />
                <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium">{a.name}</span><span className="block truncate text-xs text-muted-foreground">{[a.projectName, a.conversationTitle, a.authorName && `by ${a.authorName}`].filter(Boolean).join(" · ") || "Written by you"}</span></span>
                <TypeBadge type={a.type} /><span className="hidden w-8 text-xs text-muted-foreground sm:block">v{a.version}</span><span className="hidden w-24 text-right text-xs text-muted-foreground sm:block">{relativeTime(a.updatedAt)}</span>
              </button>
            </div>
          ))}
        </AnimatedSelectionList>
      )}
      <NewArtifactDialog open={creating} onOpenChange={setCreating} onCreated={(aid) => { list.reload(); setOpen(aid); }} />
      <ArtifactDialog artifactId={open} onClose={() => setOpen(null)} onChanged={list.reload} onUse={(aid) => { setOpen(null); setUsing([aid]); }} />
      <NewConversationDialog open={!!using} onOpenChange={(o) => !o && setUsing(null)} artifactIds={using ?? []} />
    </PageContainer>
  );
}
