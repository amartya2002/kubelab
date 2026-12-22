import { Loader2, Square } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@ui/ui/dialog";
import { Input } from "@ui/ui/input";
import { Textarea } from "@ui/ui/textarea";
import { cn } from "@ui/lib/utils";
import { describeError } from "@/shared/api/client";
import type { Artifact, Employee, Execution, PromptTemplate } from "@/shared/api/types";
import { Choice } from "@/shared/components/choice";
import { Labeled } from "@/shared/components/labeled";
import { Markdown } from "@/shared/patterns/markdown";
import { MarkdownEditor } from "@/shared/patterns/markdown-editor";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";
import { ARTIFACT_TYPES } from "./artifact-parts";

type Phase = "pick" | "run" | "review" | "failed";

/**
 * "Create artifact": choose a prompt, let the conversation's AI tool write the document (streamed live), then edit
 * the result and save or discard it. Nothing is saved, and nothing is added to the chat, until you press Save.
 */
export function CreateArtifactDialog({ open, onOpenChange, initialTemplate = "summary", conversationId, conversationTitle, participants, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; initialTemplate?: string; conversationId: string; conversationTitle: string; participants: Employee[]; onSaved: (artifact: Artifact) => void }) {
  const { api, realtime } = useWorkspace();
  const prompts = useWorkspaceRead(["prompts"], (a) => a.prompts(), { enabled: open });
  const [phase, setPhase] = React.useState<Phase>("pick");
  const [templateId, setTemplateId] = React.useState("summary");
  const [custom, setCustom] = React.useState("");
  const [authorId, setAuthorId] = React.useState("");
  const [exec, setExec] = React.useState<Execution | null>(null);
  const [text, setText] = React.useState("");
  const [error, setError] = React.useState("");
  const [starting, setStarting] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [name, setName] = React.useState("");
  const [type, setType] = React.useState("summary");
  const execId = exec?.id;

  React.useEffect(() => {
    if (!open) return;
    setPhase("pick"); setExec(null); setText(""); setError(""); setCustom(""); setTemplateId(initialTemplate); setAuthorId(participants[0]?.id ?? "");
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const template: PromptTemplate | undefined = prompts.data?.items.find((p) => p.id === templateId);

  // Live text from the executor.
  React.useEffect(() => {
    if (!execId || phase !== "run") return;
    return realtime.onEvent((ev) => {
      if (ev.type !== "artifact.draft.delta" || ev.executionId !== execId) return;
      const p = ev.payload as { offset: number; text: string };
      setText((t) => (p.offset <= t.length ? t.slice(0, p.offset) + p.text : t + p.text));
    });
  }, [execId, phase, realtime]);

  // Completion: the stored execution is the source of truth.
  React.useEffect(() => {
    if (!execId || phase !== "run") return;
    let stop = false;
    const check = async () => {
      try {
        const x = await api.execution(execId);
        if (stop) return;
        if (x.status === "completed") { setText(x.output); setName(`${templateId === "shutdown" ? "Project summary" : template?.label ?? "Artifact"} · ${conversationTitle}`.slice(0, 160)); setType(template?.type ?? "notes"); setPhase("review"); }
        else if (x.status === "failed" || x.status === "cancelled") { setError(x.error || "The draft was stopped."); setPhase("failed"); }
      } catch { /* try again on the next tick */ }
    };
    const timer = window.setInterval(() => void check(), 600);
    const off = realtime.onEvent((ev) => { if (ev.executionId === execId && ev.type.startsWith("execution.") && ev.type !== "execution.progress") void check(); });
    return () => { stop = true; window.clearInterval(timer); off(); };
  }, [execId, phase, api, realtime, template, templateId, conversationTitle]);

  const start = async () => {
    setStarting(true);
    try {
      const r = await api.draftArtifact(conversationId, { template: templateId, ...(templateId === "custom" ? { instruction: custom } : {}), ...(authorId ? { employeeId: authorId } : {}) });
      setExec(r.execution); setText(""); setPhase("run");
    } catch (e) { toast.error(describeError(e)); } finally { setStarting(false); }
  };
  const stop = async () => { if (execId) { try { await api.cancelExecution(execId); } catch { /* it may have just finished */ } } };
  const close = (o: boolean) => { if (!o && phase === "run") void stop(); onOpenChange(o); };
  const save = async () => {
    setSaving(true);
    try {
      if (templateId === "shutdown") {
        // One living summary per conversation: update the earlier one instead of adding another.
        const found = await api.artifacts({ q: name.trim(), type: "summary", limit: 50 });
        const prev = found.items.find((x) => x.name === name.trim());
        if (prev) {
          const u = await api.updateArtifact(prev.id, { content: text, type: type as "notes" });
          toast.success("Project summary updated");
          onSaved(u);
          onOpenChange(false);
          return;
        }
      }
      const a = await api.createArtifact({ name: name.trim(), type: type as "notes", content: text, conversationId, ...(execId ? { executionId: execId } : {}), ...(exec ? { authorEmployeeId: exec.employeeId } : {}) });
      toast.success("Artifact saved");
      onSaved(a);
      onOpenChange(false);
    } catch (e) { toast.error(describeError(e)); } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 p-0 sm:max-w-2xl" data-testid="create-artifact">
        <DialogHeader className="border-b border-border px-6 py-4 pr-14"><DialogTitle>Create artifact</DialogTitle><DialogDescription>{phase === "pick" ? "Turn this conversation into a document you can keep and reuse." : phase === "run" ? "Writing…" : phase === "review" ? "Review and edit, then save it or discard it." : "The draft did not finish."}</DialogDescription></DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 scrollbar-thin">
          {phase === "pick" && (
            <div className="grid gap-4">
              <div role="radiogroup" aria-label="What should it be?" className="grid gap-2 sm:grid-cols-2">
                {(prompts.data?.items ?? []).map((p) => <button key={p.id} type="button" role="radio" aria-checked={templateId === p.id} onClick={() => setTemplateId(p.id)} className={cn("rounded-lg border-hair p-3 text-left transition hover:bg-accent/50", templateId === p.id && "border-foreground/40 bg-accent")}><span className="block text-[13px] font-medium">{p.label}</span><span className="block text-xs text-muted-foreground">{p.description}</span></button>)}
              </div>
              {templateId === "custom" && <Labeled label="Your instruction" htmlFor="draft-custom" hint="Tell the AI what to write about this conversation."><Textarea id="draft-custom" rows={4} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="For example: list the risks we discussed and who owns each." autoFocus /></Labeled>}
              {templateId !== "custom" && template && <details className="text-[13px]"><summary className="cursor-pointer select-none text-muted-foreground">See the prompt that will be used</summary><p className="mt-2 rounded-md bg-muted/50 p-3 text-xs leading-relaxed">{template.prompt}</p><p className="mt-1 text-xs text-muted-foreground">You can change it in Settings → Prompts &amp; actions.</p></details>}
              {participants.length > 1 && <Labeled label="Written by"><Choice aria-label="Written by" value={authorId} onChange={setAuthorId} options={participants.map((p) => ({ value: p.id, label: `${p.name} · ${p.role}` }))} /></Labeled>}
            </div>
          )}
          {phase === "run" && (
            <div className="grid gap-3" aria-live="polite">
              <div className="flex items-center gap-2 text-[13px] text-muted-foreground"><Loader2 className="size-4 animate-spin" /> {text ? "Writing…" : "Reading the conversation…"}</div>
              {text && <div className="max-h-96 overflow-y-auto rounded-lg border-hair p-4" data-testid="draft-stream"><Markdown>{text}</Markdown></div>}
            </div>
          )}
          {phase === "review" && (
            <div className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
                <Labeled label="Name" htmlFor="draft-name"><Input id="draft-name" value={name} onChange={(e) => setName(e.target.value)} /></Labeled>
                <Labeled label="Type"><Choice aria-label="Type" value={type} onChange={setType} options={ARTIFACT_TYPES.map((t) => ({ value: t.value, label: t.label }))} /></Labeled>
              </div>
              <MarkdownEditor aria-label="Content" rows={14} value={text} onChange={(e) => setText(e.target.value)} />
            </div>
          )}
          {phase === "failed" && <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-[13px]" role="alert">{error}</p>}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-border px-6 py-3">
          {phase === "pick" && <><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button loading={starting} disabled={templateId === "custom" && !custom.trim()} onClick={() => void start()}>Create</Button></>}
          {phase === "run" && <Button variant="outline" onClick={() => void stop()}><Square /> Stop</Button>}
          {phase === "review" && <><Button variant="outline" onClick={() => onOpenChange(false)}>Discard</Button><Button loading={saving} disabled={!name.trim()} onClick={() => void save()}>Save artifact</Button></>}
          {phase === "failed" && <><Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button><Button onClick={() => setPhase("pick")}>Try again</Button></>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
