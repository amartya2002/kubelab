import { ArrowRight, Square, X } from "lucide-react";
import { navigate } from "@ui/lib/router";
import { toast } from "sonner";
import { Button } from "@ui/ui/button";
import type { ConversationDetail, Employee } from "@/shared/api/types";
import * as relay from "@/shared/api/relay";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { ParticipantsSelect } from "./chat-controls";
import { ExecutionStatusBadge } from "@/shared/components/badges";
import { EmployeeAvatar } from "@/shared/components/employee";
import { employeeStatus, relativeTime } from "@/shared/lib/format";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";

/** The optional right-hand panel: project, participants, handoffs, executions and the project's shared context. */
export function DetailsPanel({ detail, employees, onChanged }: { detail: ConversationDetail; employees: Map<string, Employee>; onChanged: () => void }) {
  const { id, api } = useWorkspace();
  const projectId = detail.project?.id ?? "";
  const context = useWorkspaceRead(["context", projectId], (a) => a.context(projectId), { enabled: !!projectId });
  const system = useWorkspaceRead(["system", "conversation", detail.conversation.id], () => relay.app.system(), { refetchEveryMs: 5_000 });
  const processes = (system.data?.processes ?? []).filter((p) => p.conversationId === detail.conversation.id);
  const recent = [...detail.executions].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 8);
  return (
    <aside aria-label="Conversation details" className="flex h-full w-80 shrink-0 flex-col divide-y divide-border/60 overflow-y-auto border-l border-border/60 px-4 text-[13px] max-xl:hidden">
      <header className="py-4">
        <h2 className="text-sm font-semibold tracking-tight">Conversation details</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">People, activity, and context</p>
      </header>
      <section className="py-4">
        <h3 className="label-caps mb-1.5">Provider processes</h3>
        {processes.length === 0 ? <p className="text-muted-foreground">No provider process running.</p> : <ul className="grid gap-2">{processes.map((p) => <li key={p.id} className="flex items-center gap-2 rounded-md border-hair p-2"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.provider} · {p.employee || "Unknown"}</span><span className="block text-xs text-muted-foreground">PID {p.pid}</span></span><ConfirmButton size="icon-xs" variant="ghost" aria-label="Terminate provider process" title="Terminate provider process?" description="This stops the current CLI process." confirmLabel="Terminate" destructive onConfirm={async () => { await relay.app.terminateProcess(p.id); system.reload(); }}><Square /></ConfirmButton></li>)}</ul>}
      </section>
      <section className="py-4">
        <h3 className="label-caps mb-1.5">Project</h3>
        {detail.project ? <button type="button" className="flex items-center gap-1.5 font-medium hover:underline" onClick={() => navigate(`/w/${id}/projects/${detail.project!.id}`)}>{detail.project.name}<ArrowRight className="size-3.5" /></button> : <p className="text-muted-foreground">Not part of a project.</p>}
      </section>
      <section className="py-4">
        <div className="mb-2 flex items-center justify-between gap-2"><h3 className="label-caps">Participants</h3><ParticipantsSelect detail={detail} onChanged={onChanged} className="h-7 w-32" /></div>
        {detail.participants.length === 0 ? <p className="text-muted-foreground">Nobody yet.</p> : (
          <ul className="grid gap-2">{detail.participants.map((p) => <li key={p.id} className="flex items-center gap-2"><EmployeeAvatar employee={p} status size="sm" /><span className="min-w-0 flex-1"><span className="block font-medium">{p.name}</span><span className="block truncate text-xs text-muted-foreground">{p.role}</span></span><span className="text-xs text-muted-foreground">{employeeStatus(p.status).label}</span></li>)}</ul>
        )}
      </section>
      <section className="py-4">
        <h3 className="label-caps mb-1.5">Handoffs</h3>
        {detail.handoffs.length === 0 ? <p className="text-muted-foreground">No handoffs.</p> : (
          <ul className="grid gap-2">{detail.handoffs.map((h) => <li key={h.id} className="rounded-md border-hair p-2"><div className="flex items-center gap-1.5 font-medium">{employees.get(h.fromEmployeeId)?.name ?? "?"}<ArrowRight className="size-3" />{employees.get(h.toEmployeeId)?.name ?? "?"}</div><div className="text-xs text-muted-foreground">{h.title}</div><div className="mt-1 text-xs capitalize">{h.status}</div></li>)}</ul>
        )}
      </section>
      <section className="py-4">
        <h3 className="label-caps mb-1.5">Executions</h3>
        {recent.length === 0 ? <p className="text-muted-foreground">No executions yet.</p> : (
          <ul className="grid gap-2">{recent.map((e) => <li key={e.id} className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate">{employees.get(e.employeeId)?.name ?? "?"} <span className="text-xs text-muted-foreground">· {relativeTime(e.createdAt)}</span></span><ExecutionStatusBadge status={e.status} /></li>)}</ul>
        )}
      </section>
      {detail.project && <section className="py-4">
        <h3 className="label-caps mb-1.5">Shared context</h3>
        {(context.data?.items.length ?? 0) === 0 ? <p className="text-muted-foreground">No decisions or findings recorded.</p> : (
          <ul className="grid gap-2">{context.data!.items.slice(0, 8).map((r) => <li key={r.id} className="rounded-md border-hair p-2"><div className="text-xs capitalize text-muted-foreground">{r.kind}{r.kind === "finding" ? ` · ${r.severity}` : ""}</div><div className="font-medium">{r.title}</div></li>)}</ul>
        )}
      </section>}
      <section className="py-4">
        <h3 className="label-caps mb-1.5">AI sessions</h3>
        {detail.sessions.length === 0 ? <p className="text-muted-foreground">No sessions yet.</p> : (
          <ul className="grid gap-2">{detail.sessions.map((s) => <li key={s.id} className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate">{employees.get(s.employeeId)?.name ?? "?"} <span className="text-xs text-muted-foreground">· {s.provider}</span></span><span className="text-xs text-muted-foreground">{s.executions} run{s.executions === 1 ? "" : "s"}</span>{s.status === "active" && <Button size="icon-xs" variant="ghost" title="Close AI session" aria-label="Close AI session" onClick={() => api.closeProviderSession(detail.conversation.id, s.id).then(onChanged, (e) => toast.error(String(e)))}><X /></Button>}</li>)}</ul>
        )}
        <p className="mt-1.5 text-xs text-muted-foreground">Each AI tool keeps its own session. Switching tools starts a fresh one; nothing is copied between them.</p>
      </section>
    </aside>
  );
}
