import { AlertTriangle, RotateCcw, X } from "lucide-react";
import * as React from "react";
import { Button } from "@ui/ui/button";
import { Textarea } from "@ui/ui/textarea";
import type { Blocker, Employee, Execution } from "@/shared/api/types";
import { EmployeeAvatar } from "@/shared/components/employee";
import { useAction } from "@/shared/lib/ui";
import { useWorkspace } from "@/shared/lib/workspace";
import type { Progress } from "../hooks/use-feed";

const active = new Set(["queued", "running", "blocked"]);

/**
 * Who is working right now, how far along they are, and what needs the user: failed runs with a retry, blockers with
 * an answer box. Everything here is driven by server state (executions, blockers) plus live progress events.
 */
export function WorkPanel({ executions, blockers, employees, progress, onChanged }: { executions: Execution[]; blockers: Blocker[]; employees: Map<string, Employee>; progress: Record<string, Progress>; onChanged: () => void }) {
  const { api } = useWorkspace();
  const { run, isBusy } = useAction();
  const running = executions.filter((e) => active.has(e.status) && e.status !== "blocked");
  const retried = new Set(executions.map((e) => e.retryOf).filter(Boolean));
  const failed = executions.filter((e) => e.status === "failed" && !retried.has(e.id) && !e.parentExecutionId);
  const open = blockers.filter((b) => b.status === "open");
  if (running.length === 0 && failed.length === 0 && open.length === 0) return null;
  return (
    <div className="grid gap-2 border-t border-border/60 bg-sunken/60 px-4 py-2.5" aria-label="Work in progress">
      {open.map((b) => <BlockerCard key={b.id} blocker={b} employee={employees.get(b.employeeId)} onResolved={onChanged} />)}
      {running.map((e) => {
        const emp = employees.get(e.employeeId);
        const live = progress[e.id];
        return (
          <div key={e.id} className="flex items-center gap-3 text-[13px]" data-testid="running-execution" data-employee={emp?.name}>
            <EmployeeAvatar employee={emp} status="working" size="sm" />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2"><span className="font-medium">{emp?.name ?? "Employee"}</span><span className="truncate text-xs text-muted-foreground">{live?.label || e.progressLabel || (e.status === "queued" ? "Queued" : "Working")}</span></div>
            </div>
            <Button size="xs" variant="ghost" loading={isBusy(`cancel-${e.id}`)} onClick={() => run(async () => { await api.cancelExecution(e.id); onChanged(); }, undefined, `cancel-${e.id}`)} aria-label={`Cancel ${emp?.name ?? "execution"}`}><X /> Cancel</Button>
          </div>
        );
      })}
      {failed.map((e) => {
        const emp = employees.get(e.employeeId);
        return (
          <div key={e.id} className="flex items-center gap-3 text-[13px]" data-testid="failed-execution">
            <AlertTriangle className="size-4 shrink-0 text-destructive" />
            <div className="min-w-0 flex-1"><span className="font-medium">{emp?.name ?? "Employee"}</span> failed: <span className="text-muted-foreground">{e.error || "No reason recorded."}</span></div>
            <Button size="xs" variant="outline" loading={isBusy(`retry-${e.id}`)} onClick={() => run(async () => { await api.retryExecution(e.id); onChanged(); }, "Retrying", `retry-${e.id}`)}><RotateCcw /> Retry</Button>
          </div>
        );
      })}
    </div>
  );
}

function BlockerCard({ blocker, employee, onResolved }: { blocker: Blocker; employee?: Employee; onResolved: () => void }) {
  const { api } = useWorkspace();
  const { run, isBusy } = useAction();
  const [answer, setAnswer] = React.useState("");
  const options = Array.isArray(blocker.options) ? (blocker.options as unknown[]).filter((o): o is string => typeof o === "string") : [];
  const submit = (text: string) => run(async () => { await api.resolveBlocker(blocker.id, text); onResolved(); }, "Answer sent", "resolve");
  return (
    <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-[13px]" role="group" aria-label="Blocker" data-testid="blocker">
      <div className="flex items-start gap-2.5">
        <EmployeeAvatar employee={employee} status="blocked" size="sm" />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-amber-700 dark:text-amber-400">{employee?.name ?? "Employee"} is blocked and needs your answer</div>
          <p className="mt-0.5">{blocker.question}</p>
          {options.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{options.map((o) => <Button key={o} size="sm" variant="outline" disabled={isBusy("resolve")} onClick={() => void submit(o)}>{o}</Button>)}</div>}
          <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (answer.trim()) void submit(answer.trim()); }}>
            <Textarea aria-label="Your answer" rows={1} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Type your answer" className="min-h-8 flex-1 resize-none" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (answer.trim()) void submit(answer.trim()); } }} />
            <Button type="submit" size="sm" loading={isBusy("resolve")} disabled={!answer.trim()}>Resolve</Button>
          </form>
        </div>
      </div>
    </div>
  );
}
