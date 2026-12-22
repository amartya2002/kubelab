import { History, MessagesSquare, Trash2 } from "lucide-react";
import * as React from "react";
import { navigate } from "@ui/lib/router";
import { Button } from "@ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@ui/ui/dialog";
import { Input } from "@ui/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@ui/ui/tabs";
import { Choice } from "@/shared/components/choice";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { Labeled } from "@/shared/components/labeled";
import { MarkdownEditor } from "@/shared/patterns/markdown-editor";
import { Markdown } from "@/shared/patterns/markdown";
import { relativeTime } from "@/shared/lib/format";
import { ErrorNotice, Loading, useAction } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";
import { ARTIFACT_TYPES, TypeBadge } from "./artifact-parts";

/** Open, rename, edit, version, reuse and delete one artifact. Every save keeps the previous version. */
export function ArtifactDialog({ artifactId, onClose, onChanged, onUse }: { artifactId: string | null; onClose: () => void; onChanged: () => void; onUse?: (artifactId: string) => void }) {
  const { api, id } = useWorkspace();
  const detail = useWorkspaceRead(["artifact", artifactId], (a) => a.artifact(artifactId!), { enabled: !!artifactId });
  const [form, setForm] = React.useState({ name: "", type: "notes", content: "" });
  const [editing, setEditing] = React.useState(false);
  const { run, isBusy } = useAction();
  const d = detail.data;
  React.useEffect(() => { if (d) { setForm({ name: d.artifact.name, type: d.artifact.type, content: d.artifact.content }); setEditing(false); } }, [d?.artifact.id, d?.artifact.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const a = d?.artifact;
  const dirty = !!a && (form.name !== a.name || form.type !== a.type || form.content !== a.content);
  const save = () => run(async () => { await api.updateArtifact(a!.id, { name: form.name, type: form.type as "notes", content: form.content }); detail.reload(); onChanged(); }, "Saved as a new version", "save");
  return (
    <Dialog open={!!artifactId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex h-[min(46rem,calc(100dvh-2rem))] flex-col gap-0 p-0 sm:max-w-3xl" data-testid="artifact-dialog">
        <DialogHeader className="border-b border-border px-6 py-4 pr-14">
          <DialogTitle className="flex items-center gap-2 truncate">{a?.name ?? "Artifact"}{a && <TypeBadge type={a.type} />}</DialogTitle>
          <DialogDescription>{a ? `Version ${a.version} · updated ${relativeTime(a.updatedAt)}${d?.author ? ` · by ${d.author.name}` : ""}` : "Loading"}</DialogDescription>
        </DialogHeader>
        {detail.loading && !d ? <div className="p-6"><Loading shape="detail" /></div> : !d || !a ? <div className="p-6"><ErrorNotice error={detail.error} onRetry={detail.reload} /></div> : (
          <Tabs defaultValue="content" className="min-h-0 flex-1 gap-0">
            <TabsList variant="line" className="w-full shrink-0 border-b border-border px-5"><TabsTrigger value="content">Content</TabsTrigger><TabsTrigger value="versions"><History /> Versions ({d.versions.length})</TabsTrigger></TabsList>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 scrollbar-thin">
              <TabsContent value="content" className="grid gap-4">
                <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
                  <Labeled label="Name" htmlFor="a-name"><Input id="a-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Labeled>
                  <Labeled label="Type"><Choice aria-label="Type" value={form.type} onChange={(v) => setForm({ ...form, type: v })} options={ARTIFACT_TYPES.map((t) => ({ value: t.value, label: t.label }))} /></Labeled>
                </div>
                {editing ? <MarkdownEditor aria-label="Content" rows={16} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} /> : (
                  <div className="rounded-lg border-hair p-4"><div className="mb-3 flex justify-end"><Button size="sm" variant="outline" onClick={() => setEditing(true)}>Edit content</Button></div>{form.content.trim() ? <Markdown>{form.content}</Markdown> : <p className="text-[13px] text-muted-foreground">Empty.</p>}</div>
                )}
                {d.conversation && <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><MessagesSquare className="size-3.5" /> From <button type="button" className="underline-offset-2 hover:underline" onClick={() => { onClose(); navigate(`/w/${id}/conversations/${d.conversation!.id}`); }}>{d.conversation.title}</button></p>}
              </TabsContent>
              <TabsContent value="versions">
                <ul className="divide-y divide-border/60 rounded-lg border-hair">
                  {d.versions.map((v) => (
                    <li key={v.version} className="flex items-center gap-3 px-3 py-2.5 text-[13px]"><span className="w-10 font-medium">v{v.version}</span><span className="min-w-0 flex-1 truncate">{v.name}</span><span className="text-xs text-muted-foreground">{relativeTime(v.createdAt)}</span>
                      {v.version !== a.version && <Button size="xs" variant="outline" loading={isBusy(`restore-${v.version}`)} onClick={() => run(async () => { await api.updateArtifact(a.id, { name: v.name, content: v.content }); detail.reload(); onChanged(); }, `Restored v${v.version} as a new version`, `restore-${v.version}`)}>Restore</Button>}
                    </li>
                  ))}
                </ul>
              </TabsContent>
            </div>
            <div className="flex shrink-0 items-center gap-2 border-t border-border px-6 py-3">
              <ConfirmButton variant="ghost" size="sm" title={`Delete ${a.name}?`} description="This removes the artifact and its history. Conversations it came from are not affected." confirmLabel="Delete" onConfirm={() => run(async () => { await api.deleteArtifact(a.id); onClose(); onChanged(); }, "Deleted")}><Trash2 /> Delete</ConfirmButton>
              {onUse && <Button size="sm" variant="outline" onClick={() => onUse(a.id)}>Use in a conversation</Button>}
              <div className="flex-1" />
              <Button variant="outline" disabled={!dirty} onClick={() => { setForm({ name: a.name, type: a.type, content: a.content }); setEditing(false); }}>Discard changes</Button>
              <Button disabled={!dirty || !form.name.trim()} loading={isBusy("save")} onClick={() => void save()}>Save</Button>
            </div>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}
