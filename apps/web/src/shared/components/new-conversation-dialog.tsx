import { FolderKanban, MessageCircle, Timer } from "lucide-react";
import * as React from "react";
import { navigate } from "@ui/lib/router";
import { cn } from "@ui/lib/utils";
import { Input } from "@ui/ui/input";
import { MultiSelect } from "@ui/ui/multi-select";
import type { ConversationKind } from "@/shared/api/types";
import { ExecutionConfigFields, type ExecConfig } from "@/shared/components/execution-config";
import { FormDialog } from "@/shared/components/form-dialog";
import { Labeled } from "@/shared/components/labeled";
import { ProjectSelect } from "@/shared/components/project-select";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";

const kinds: { id: ConversationKind; title: string; hint: string; icon: React.ReactNode }[] = [
  { id: "project", title: "Project chat", hint: "Work on a project", icon: <FolderKanban className="size-4" /> },
  { id: "general", title: "General chat", hint: "Not tied to a project", icon: <MessageCircle className="size-4" /> },
  { id: "temporary", title: "Temporary chat", hint: "Deleted after a day", icon: <Timer className="size-4" /> },
];

/** Starts a conversation. Project chats belong to a project; general chats do not; temporary chats are removed after a day. */
export function NewConversationDialog({ open, onOpenChange, projectId, initialKind, artifactIds = [] }: { open: boolean; onOpenChange: (open: boolean) => void; projectId?: string; initialKind?: ConversationKind; artifactIds?: string[] }) {
  const { api, id } = useWorkspace();
  const employees = useWorkspaceRead(["employees", "options"], (a) => a.employees(), { enabled: open });
  const artifacts = useWorkspaceRead(["artifacts", "options"], (a) => a.artifacts({ limit: 100 }), { enabled: open });
  const blank = React.useCallback(() => ({ kind: (initialKind ?? (projectId ? "project" : "project")) as ConversationKind, projectId: projectId ?? "", title: "", participants: [] as string[], attach: artifactIds, config: { provider: "", model: "", effort: "" } as ExecConfig }), [projectId, initialKind, artifactIds]);
  const [form, setForm] = React.useState(blank);
  React.useEffect(() => { if (open) setForm(blank()); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const isProject = form.kind === "project";
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title="New conversation" submitLabel="Start conversation" wide submitDisabled={isProject && !form.projectId}
      onSubmit={async () => {
        const created = await api.createConversation({
          kind: form.kind, ...(isProject ? { projectId: form.projectId } : {}),
          title: form.title.trim() || (form.kind === "temporary" ? "Temporary chat" : form.kind === "general" ? "New chat" : "New conversation"),
          participantIds: form.participants, ...(form.attach.length ? { artifactIds: form.attach } : {}),
          ...(form.config.provider ? { provider: form.config.provider as "mock", ...(form.config.model ? { model: form.config.model } : {}), ...(form.config.effort ? { effort: form.config.effort as "low" } : {}) } : {}),
        });
        navigate(`/w/${id}/conversations/${created.id}`);
      }}>
      {(errors) => (
        <>
          {!projectId && (
            <div role="radiogroup" aria-label="Kind of conversation" className="grid gap-2 sm:grid-cols-3">
              {kinds.map((k) => <button key={k.id} type="button" role="radio" aria-checked={form.kind === k.id} onClick={() => setForm({ ...form, kind: k.id })} className={cn("flex items-start gap-2.5 rounded-lg border-hair p-3 text-left transition hover:bg-accent/50", form.kind === k.id && "border-foreground/40 bg-accent")}><span className="mt-0.5 text-muted-foreground">{k.icon}</span><span><span className="block text-[13px] font-medium">{k.title}</span><span className="block text-xs text-muted-foreground">{k.hint}</span></span></button>)}
            </div>
          )}
          {isProject && !projectId && <Labeled label="Project" error={errors.projectId}><ProjectSelect value={form.projectId} onChange={(v) => setForm({ ...form, projectId: v })} /></Labeled>}
          <Labeled label="Title" htmlFor="c-title" error={errors.title} hint="Optional. You can rename it later."><Input id="c-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus /></Labeled>
          <Labeled label="Who is in it" hint="Mention someone with @name to ask them directly."><MultiSelect aria-label="Participants" placeholder="Choose people" value={form.participants} onChange={(participants) => setForm({ ...form, participants })} options={(employees.data?.items ?? []).map((e) => ({ value: e.id, label: `${e.name} · ${e.role}` }))} /></Labeled>
          {(artifacts.data?.items.length ?? 0) > 0 && <Labeled label="Start with notes" hint="Attach saved artifacts. Their content is shared with the AI as background."><MultiSelect aria-label="Attached artifacts" placeholder="None" value={form.attach} onChange={(attach) => setForm({ ...form, attach })} options={artifacts.data!.items.map((a) => ({ value: a.id, label: `${a.name} · ${a.type}` }))} /></Labeled>}
          <details className="rounded-lg border-hair px-3 py-2 text-[13px]">
            <summary className="cursor-pointer select-none font-medium">AI tool settings (optional)</summary>
            <div className="mt-3 grid gap-3"><p className="text-xs text-muted-foreground">{isProject ? "Uses the project’s choice unless you pick something here." : "Uses Mock Provider unless you pick something here."}</p><ExecutionConfigFields value={form.config} onChange={(config) => setForm({ ...form, config })} inheritLabel={isProject ? "Project default" : "Mock Provider"} enabled={open} /></div>
          </details>
        </>
      )}
    </FormDialog>
  );
}
