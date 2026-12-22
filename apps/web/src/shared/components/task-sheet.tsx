import { Copy, GitBranch, Trash2, X } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { navigate } from "@ui/lib/router";
import { Button } from "@ui/ui/button";
import { Input } from "@ui/ui/input";
import { MultiSelect } from "@ui/ui/multi-select";
import { Textarea } from "@ui/ui/textarea";
import { describeError } from "@/shared/api/client";
import type { TaskPriority, TaskStatus } from "@/shared/api/types";
import { ActivityFeed } from "@/shared/components/activity-feed";
import { ExecutionStatusBadge, taskStatuses } from "@/shared/components/badges";
import { Choice } from "@/shared/components/choice";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { EmployeeAvatar } from "@/shared/components/employee";
import { DetailView } from "@/shared/patterns/detail-view";
import { MarkdownEditor } from "@/shared/patterns/markdown-editor";
import { MarkdownPreview } from "@/shared/patterns/markdown";
import { label, relativeTime } from "@/shared/lib/format";
import { ErrorNotice, Loading, useAction } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";

const NONE = "none";
const REPEATS = [{ value: NONE, label: "Does not repeat" }, { value: "daily", label: "Every day" }, { value: "weekdays", label: "Every weekday" }, { value: "weekly", label: "Every week" }, { value: "monthly", label: "Every month" }];

function Row({ name, children }: { name: string; children: React.ReactNode }) {
  return <div className="grid grid-cols-[5.5rem_1fr] items-center gap-2 text-[13px]"><span className="text-xs text-muted-foreground">{name}</span><div className="min-w-0">{children}</div></div>;
}

/** An input that saves when you leave it or press Enter, and quietly ignores no-op edits. */
function InlineText({ value, onSave, className, multiline, placeholder, "aria-label": aria }: { value: string; onSave: (v: string) => void; className?: string; multiline?: boolean; placeholder?: string; "aria-label": string }) {
  const [v, setV] = React.useState(value);
  React.useEffect(() => setV(value), [value]);
  const commit = () => { if (v.trim() !== value && (v.trim() || multiline)) onSave(v.trim()); else setV(value); };
  return multiline
    ? <Textarea aria-label={aria} className={className} rows={3} value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onBlur={commit} />
    : <Input aria-label={aria} className={className} value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setV(value); }} />;
}

function AddLine({ placeholder, onAdd }: { placeholder: string; onAdd: (text: string) => Promise<unknown> }) {
  const [text, setText] = React.useState("");
  return <Input aria-label={placeholder} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && text.trim()) { const t = text.trim(); setText(""); void onAdd(t); } }} />;
}

function Description({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [editing, setEditing] = React.useState(false);
  const [v, setV] = React.useState(value);
  React.useEffect(() => setV(value), [value]);
  if (!editing) return <button type="button" onClick={() => setEditing(true)} className="min-h-12 w-full rounded-md border border-transparent px-1 py-1 text-left text-[13px] hover:border-border">{value ? <MarkdownPreview>{value}</MarkdownPreview> : <span className="text-muted-foreground">Add a description…</span>}</button>;
  return (
    <div className="grid gap-2">
      <MarkdownEditor aria-label="Description" rows={6} value={v} onChange={(e) => setV(e.target.value)} autoFocus />
      <div className="flex gap-2"><Button size="sm" onClick={() => { setEditing(false); if (v !== value) onSave(v); }}>Save</Button><Button size="sm" variant="ghost" onClick={() => { setV(value); setEditing(false); }}>Cancel</Button></div>
    </div>
  );
}

function Panel({ taskId, onClose, onOpenTask }: { taskId: string; onClose: () => void; onOpenTask: (id: string) => void }) {
  const { api, id } = useWorkspace();
  const detail = useWorkspaceRead(["task", taskId], (a) => a.task(taskId));
  const employees = useWorkspaceRead(["employees", "options"], (a) => a.employees());
  const d = detail.data;
  const projectId = d?.project.id;
  const siblings = useWorkspaceRead(["tasks", "project", projectId], (a) => a.tasks({ projectId: projectId!, limit: 200 }), { enabled: !!projectId });
  const meta = useWorkspaceRead(["labels", projectId], (a) => a.projectLabels(projectId!), { enabled: !!projectId });
  const { run, isBusy } = useAction();
  const [tab, setTab] = React.useState<"comments" | "activity">("comments");
  const [comment, setComment] = React.useState("");
  const refresh = () => { detail.reload(); siblings.reload(); meta.reload(); };
  const act = (fn: () => Promise<unknown>, success?: string, key = "patch") => run(async () => { await fn(); refresh(); }, success, key);
  if (detail.loading && !d) return <Loading shape="detail" />;
  if (!d) return <ErrorNotice error={detail.error} onRetry={detail.reload} />;
  const t = d.task;
  const patch = (body: Parameters<typeof api.updateTask>[1], success?: string) => act(() => api.updateTask(t.id, body), success);
  const people = employees.data?.items ?? [];
  const labels = meta.data?.items ?? [];
  const doneSub = d.subtasks.filter((s) => s.status === "done").length;
  const doneCheck = d.checklist.filter((c) => c.done).length;
  const link = (() => { const u = new URL(window.location.href); u.searchParams.set("task", t.id); return u.toString(); })();
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="task-panel">
    <header className="flex items-center gap-3 border-b border-border/60 px-5 py-3">
      <div className="min-w-0"><h2 className="text-sm font-semibold">Task</h2><p className="truncate text-xs text-muted-foreground">{d.project.name}</p></div>
      <Button size="icon-sm" variant="ghost" className="ml-auto" aria-label="Close" onClick={onClose}><X /></Button>
    </header>
    <div className="grid min-h-0 flex-1 gap-6 overflow-y-auto p-5 lg:grid-cols-[1fr_17rem]">
      <div className="grid min-w-0 content-start gap-6">
        <div>
          <p className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground"><span className="rounded bg-muted px-1.5 py-0.5 font-medium text-foreground/80">{d.project.name}</span>{t.parentId && <button type="button" className="inline-flex items-center gap-1 underline-offset-2 hover:underline" onClick={() => onOpenTask(t.parentId!)}><GitBranch className="size-3" />Parent task</button>}</p>
          <InlineText aria-label="Title" value={t.title} onSave={(v) => void patch({ title: v })} className="h-auto border-transparent bg-transparent px-1 text-2xl font-semibold tracking-[-0.02em] shadow-none hover:border-border focus-visible:border-ring" />
        </div>
        <Description value={t.description} onSave={(v) => void patch({ description: v })} />
        {(t.status === "blocked" || t.blocker) && <section className="grid gap-1.5"><h3 className="text-[13px] font-semibold">Blocker</h3><InlineText aria-label="Blocker" value={t.blocker} onSave={(v) => void patch({ blocker: v })} placeholder="What is in the way?" /></section>}

        <section aria-label="Sub-tasks" className="grid gap-2">
          <h3 className="flex items-center gap-2 text-[13px] font-semibold">Sub-tasks {d.subtasks.length > 0 && <span className="font-normal">{doneSub}/{d.subtasks.length}</span>}</h3>
          {d.subtasks.length > 0 && <ul className="divide-y divide-border/60 rounded-lg border-hair">{d.subtasks.map((s) => (
            <li key={s.id} className="flex items-center gap-2 px-3 py-1.5 text-[13px]">
              <input type="checkbox" aria-label={`Mark ${s.title} done`} checked={s.status === "done"} onChange={(e) => void act(() => api.updateTask(s.id, { status: e.target.checked ? "done" : "todo" }), undefined, "sub")} />
              <button type="button" className={`min-w-0 flex-1 truncate text-left hover:underline ${s.status === "done" ? "text-muted-foreground line-through" : ""}`} onClick={() => onOpenTask(s.id)}>{s.title}</button>
            </li>))}</ul>}
          <AddLine placeholder="Add a sub-task and press Enter" onAdd={(text) => act(() => api.createTask({ projectId: t.projectId, title: text, parentId: t.id }), undefined, "sub")} />
        </section>

        <section aria-label="Checklist" className="grid gap-2">
          <h3 className="flex items-center gap-2 text-[13px] font-semibold">Checklist {d.checklist.length > 0 && <span className="font-normal">{doneCheck}/{d.checklist.length}</span>}</h3>
          {d.checklist.length > 0 && <ul className="grid gap-0.5">{d.checklist.map((c) => (
            <li key={c.id} className="group flex items-center gap-2 rounded px-1 py-1 text-[13px] hover:bg-accent/40">
              <input type="checkbox" aria-label={c.text} checked={!!c.done} onChange={(e) => void act(() => api.updateChecklistItem(c.id, { done: e.target.checked }), undefined, "chk")} />
              <span className={`min-w-0 flex-1 ${c.done ? "text-muted-foreground line-through" : ""}`}>{c.text}</span>
              <button type="button" aria-label={`Remove ${c.text}`} className="opacity-100 md:opacity-0 md:group-hover:opacity-100" onClick={() => void act(() => api.deleteChecklistItem(c.id), undefined, "chk")}><X className="size-3.5 text-muted-foreground" /></button>
            </li>))}</ul>}
          <AddLine placeholder="Add a checklist item" onAdd={(text) => act(() => api.addChecklistItem(t.id, text), undefined, "chk")} />
        </section>

        <section aria-label="Dependencies" className="grid gap-2">
          <h3 className="text-[13px] font-semibold">Dependencies</h3>
          <MultiSelect aria-label="Depends on" placeholder="Nothing blocks this task" value={d.dependencies.map((x) => x.id)} onChange={(ids) => void act(() => api.setTaskDependencies(t.id, ids), "Dependencies updated", "deps")}
            options={(siblings.data?.items ?? []).filter((x) => x.id !== t.id).map((x) => ({ value: x.id, label: x.title }))} />
          {d.dependents.length > 0 && <p className="text-xs text-muted-foreground">Blocks: {d.dependents.map((x) => x.title).join(", ")}</p>}
        </section>

        {d.executions.length > 0 && (
          <section aria-label="Executions" className="grid gap-2">
            <h3 className="text-[13px] font-semibold">Executions</h3>
            <ul className="divide-y divide-border/60 rounded-lg border-hair">{d.executions.map((e) => {
              const who = people.find((x) => x.id === e.employeeId);
              return <li key={e.id} className="flex items-center gap-2 px-3 py-2 text-[13px]"><EmployeeAvatar name={who?.name} color={who?.avatarColor} size="sm" /><span className="min-w-0 flex-1 truncate">{e.summary || e.prompt}</span><ExecutionStatusBadge status={e.status} /><button type="button" className="text-xs underline" onClick={() => navigate(`/w/${id}/conversations/${e.conversationId}`)}>Open</button></li>;
            })}</ul>
          </section>
        )}

        <section aria-label="Discussion" className="grid gap-3">
          <div className="flex gap-1 border-b border-border/60 text-[13px]">{(["comments", "activity"] as const).map((k) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-2 pb-1.5 capitalize ${tab === k ? "border-foreground font-medium" : "border-transparent text-muted-foreground"}`}>{k}{k === "comments" && d.comments.length > 0 ? ` ${d.comments.length}` : ""}</button>)}</div>
          {tab === "activity" ? <div className="rounded-lg border-hair"><ActivityFeed items={d.activity} empty="No activity on this task yet." /></div> : (
            <>
              {d.comments.length === 0 ? <p className="text-[13px] text-muted-foreground">No comments yet.</p> : <ul className="grid gap-3">{d.comments.map((c) => (
                <li key={c.id} className="group grid gap-0.5 text-[13px]"><div className="flex items-center gap-2"><span className="font-medium">{c.authorName || "Someone"}</span><span className="text-xs text-muted-foreground">{relativeTime(c.createdAt)}</span><button type="button" aria-label="Delete comment" className="ml-auto opacity-100 md:opacity-0 md:group-hover:opacity-100" onClick={() => void act(() => api.deleteComment(c.id), undefined, "cmt")}><Trash2 className="size-3.5 text-muted-foreground" /></button></div><p className="whitespace-pre-wrap">{c.body}</p></li>))}</ul>}
              <div className="grid gap-2">
                <Textarea aria-label="Write a comment" rows={3} value={comment} placeholder="Write a comment" onChange={(e) => setComment(e.target.value)} onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && comment.trim()) { const body = comment.trim(); setComment(""); void act(() => api.addComment(t.id, body), undefined, "cmt"); } }} />
                <div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">⌘/Ctrl + Enter to send</span><Button size="sm" disabled={!comment.trim()} loading={isBusy("cmt")} onClick={() => { const body = comment.trim(); setComment(""); void act(() => api.addComment(t.id, body), undefined, "cmt"); }}>Comment</Button></div>
              </div>
            </>
          )}
        </section>
      </div>

      <aside className="grid content-start gap-3 rounded-xl bg-muted/40 p-4 lg:self-start" aria-label="Properties">
        <Row name="Status"><Choice size="sm" aria-label="Status" value={t.status} onChange={(v) => void patch({ status: v as TaskStatus })} options={taskStatuses.map((s) => ({ value: s, label: label(s) }))} /></Row>
        <Row name="Priority"><Choice size="sm" aria-label="Priority" value={t.priority} onChange={(v) => void patch({ priority: v as TaskPriority })} options={["urgent", "high", "medium", "low"].map((p) => ({ value: p, label: label(p) }))} /></Row>
        <Row name="Assignee"><Choice size="sm" aria-label="Assignee" value={t.assigneeId ?? NONE} onChange={(v) => void patch({ assigneeId: v === NONE ? null : v })} options={[{ value: NONE, label: "Unassigned" }, ...people.map((e) => ({ value: e.id, label: e.name }))]} /></Row>
        <Row name="Labels"><MultiSelect aria-label="Labels" placeholder="Add labels" allLabel={d.labels.map((l) => l.name).join(", ")} value={d.labels.map((l) => l.id)} onChange={(ids) => void act(() => api.setTaskLabels(t.id, ids), undefined, "labels")} options={labels.map((l) => ({ value: l.id, label: l.name }))} /></Row>
        <Row name="Start"><Input type="date" aria-label="Start date" className="h-8" value={t.startDate} onChange={(e) => void patch({ startDate: e.target.value })} /></Row>
        <Row name="Due"><Input type="date" aria-label="Due date" className="h-8" value={t.dueDate} onChange={(e) => void patch({ dueDate: e.target.value })} /></Row>
        <Row name="Estimate"><div className="flex items-center gap-1.5"><Input type="number" min={0} step={0.5} aria-label="Estimate in hours" className="h-8 w-20" defaultValue={t.estimateMinutes ? t.estimateMinutes / 60 : ""} key={t.estimateMinutes} onBlur={(e) => { const m = Math.round(Number(e.target.value || 0) * 60); if (m !== t.estimateMinutes) void patch({ estimateMinutes: m }); }} /><span className="text-xs text-muted-foreground">hours</span></div></Row>
        <Row name="Repeats"><Choice size="sm" aria-label="Repeats" value={t.recurrence || NONE} onChange={(v) => void patch(v === NONE ? { clearRecurrence: true } : { recurrence: v as "daily" })} options={REPEATS} /></Row>
        <p className="mt-1 border-t border-border/60 pt-3 text-xs text-muted-foreground">Created {relativeTime(t.createdAt)}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => { void navigator.clipboard?.writeText(link).then(() => toast.success("Link copied"), () => toast.error("Could not copy")); }}><Copy />Copy link</Button>
          <ConfirmButton size="sm" variant="outline" destructive title="Delete this task?" description="The task, its sub-tasks, checklist and comments are removed. Executions keep their history." confirmLabel="Delete task" onConfirm={async () => { try { await api.deleteTask(t.id); onClose(); } catch (e) { toast.error(describeError(e)); } }}><Trash2 />Delete</ConfirmButton>
        </div>
      </aside>
    </div>
    </div>
  );
}

/** Task details: a Jira-style modal (or a side drawer, per the "Open records in" appearance setting). */
export function TaskSheet({ taskId, onClose, onOpenTask }: { taskId: string | null; onClose: () => void; onOpenTask?: (id: string) => void }) {
  const [inner, setInner] = React.useState<string | null>(taskId);
  React.useEffect(() => setInner(taskId), [taskId]);
  const id = inner ?? taskId;
  return (
    <DetailView modal bare open={!!taskId} onOpenChange={(o) => !o && onClose()} title="Task" description="Details, sub-tasks, checklist and comments">
      {id && <Panel key={id} taskId={id} onClose={onClose} onOpenTask={(x) => { setInner(x); onOpenTask?.(x); }} />}
    </DetailView>
  );
}

