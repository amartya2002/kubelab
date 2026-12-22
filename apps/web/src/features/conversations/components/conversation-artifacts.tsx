import { FilePlus2, Paperclip, X } from "lucide-react";
import * as React from "react";
import { Button } from "@ui/ui/button";
import { EmptyState } from "@ui/ui/empty-state";
import { MultiSelect } from "@ui/ui/multi-select";
import { ArtifactDialog } from "@/features/artifacts/components/artifact-dialog";
import { TypeBadge, TypeIcon } from "@/features/artifacts/components/artifact-parts";
import { relativeTime } from "@/shared/lib/format";
import { ErrorNotice, Loading, useAction } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";

/** The Artifacts tab of a conversation: what was written from it, and what is attached to it as background for the AI. */
export function ConversationArtifacts({ conversationId, onCreate }: { conversationId: string; onCreate: () => void }) {
  const { api } = useWorkspace();
  const data = useWorkspaceRead(["artifacts", "conversation", conversationId], (a) => a.conversationArtifacts(conversationId));
  const all = useWorkspaceRead(["artifacts", "options"], (a) => a.artifacts({ limit: 100 }));
  const [open, setOpen] = React.useState<string | null>(null);
  const { run } = useAction();
  if (data.loading && !data.data) return <Loading shape="rows" />;
  if (!data.data) return <ErrorNotice error={data.error} onRetry={data.reload} />;
  const { created, attached } = data.data;
  const setAttached = (ids: string[]) => run(async () => { await api.setConversationArtifacts(conversationId, ids); data.reload(); }, undefined, "attach");
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-8 px-4 py-6 lg:px-8" data-testid="artifacts-tab">
      <section className="grid gap-3">
        <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><h3 className="text-sm font-semibold">Created here</h3><p className="text-xs text-muted-foreground">Documents written from this conversation.</p></div><Button size="sm" onClick={onCreate}><FilePlus2 /> Create artifact</Button></div>
        {created.length === 0 ? <EmptyState className="py-8" icon={<FilePlus2 />} title="Nothing saved yet" description="Create a summary, handoff or report from this conversation." /> : (
          <ul className="divide-y divide-border/60 rounded-xl border-hair">{created.map((a) => <li key={a.id}><button type="button" onClick={() => setOpen(a.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-accent/40"><TypeIcon type={a.type} /><span className="min-w-0 flex-1 truncate text-[13px] font-medium">{a.name}</span><TypeBadge type={a.type} /><span className="hidden text-xs text-muted-foreground sm:block">{relativeTime(a.updatedAt)}</span></button></li>)}</ul>
        )}
      </section>
      <section className="grid gap-3">
        <div><h3 className="text-sm font-semibold">Attached as background</h3><p className="text-xs text-muted-foreground">Their content is sent to the AI with every message in this conversation. Nothing is searched or added automatically.</p></div>
        <MultiSelect aria-label="Attached artifacts" placeholder="Attach artifacts" value={attached.map((a) => a.id)} onChange={(ids) => void setAttached(ids)} options={(all.data?.items ?? []).map((a) => ({ value: a.id, label: `${a.name} · ${a.type}` }))} />
        {attached.length > 0 && <ul className="grid gap-1.5">{attached.map((a) => <li key={a.id} className="flex items-center gap-2 rounded-lg border-hair px-3 py-2 text-[13px]"><Paperclip className="size-3.5 text-muted-foreground" /><button type="button" className="min-w-0 flex-1 truncate text-left hover:underline" onClick={() => setOpen(a.id)}>{a.name}</button><Button size="icon-xs" variant="ghost" aria-label={`Detach ${a.name}`} onClick={() => void setAttached(attached.filter((x) => x.id !== a.id).map((x) => x.id))}><X /></Button></li>)}</ul>}
      </section>
      <ArtifactDialog artifactId={open} onClose={() => setOpen(null)} onChanged={data.reload} />
    </div>
  );
}
