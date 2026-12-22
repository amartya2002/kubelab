import { ChevronDown, Radio } from "lucide-react";
import * as React from "react";
import { navigate } from "@ui/lib/router";
import { cn } from "@ui/lib/utils";
import { EmptyState } from "@ui/ui/empty-state";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { ToggleGroup, ToggleGroupItem } from "@ui/ui/toggle-group";
import { EmployeeAvatar } from "@/shared/components/employee";
import { effortLabel, employeeStatus, relativeTime, timeOfDay } from "@/shared/lib/format";
import { ErrorNotice, Loading } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";
import { StatusBadge } from "@/features/employees/pages/employees";

const FILTERS = [["all", "Everyone"], ["working", "Working"], ["blocked", "Waiting"], ["failed", "Failed"], ["idle", "Idle"], ["offline", "Offline"]] as const;

/** Who is doing what right now. Status comes from real executions on the server and updates over the live connection. */
export function ActivityPage() {
  const { id } = useWorkspace();
  const data = useWorkspaceRead(["activity", "employees"], (a) => a.employeeActivity());
  const [filter, setFilter] = React.useState<string>("all");
  const [open, setOpen] = React.useState<Set<string>>(new Set());
  if (data.loading && !data.data) return <Loading shape="cards" page />;
  if (!data.data) return <ErrorNotice error={data.error} onRetry={data.reload} />;
  const all = data.data.items.filter((i) => !i.employee.archivedAt);
  const counts = (s: string) => all.filter((i) => i.employee.status === s).length;
  const items = all.filter((i) => filter === "all" || i.employee.status === filter);
  const toggle = (k: string) => setOpen((cur) => { const n = new Set(cur); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  return (
    <PageContainer>
      <PageHeader title="Team activity" description={`${counts("working")} working · ${counts("blocked")} waiting for you · ${counts("idle")} idle`} />
      <ToggleGroup value={[filter]} onValueChange={(v) => v[0] && setFilter(v[0])} aria-label="Filter by status">{FILTERS.map(([v, l]) => <ToggleGroupItem key={v} value={v}>{l}{v !== "all" && counts(v) > 0 ? ` ${counts(v)}` : ""}</ToggleGroupItem>)}</ToggleGroup>
      {items.length === 0 ? <EmptyState icon={<Radio />} title="No one here" description={filter === "all" ? "Create an employee to see them here." : "Nobody has this status right now."} /> : (
        <ul className="grid gap-3" aria-label="Employees">
          {items.map(({ employee: e, executions }) => {
            const x = executions[0];
            const expanded = open.has(e.id);
            return (
              <li key={e.id} className="rounded-xl border-hair bg-card" data-testid="activity-row" data-employee={e.name} data-status={e.status}>
                <div className="flex items-center gap-4 px-4 py-3.5">
                  <EmployeeAvatar employee={e} status size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2"><button type="button" className="truncate text-sm font-semibold hover:underline" onClick={() => navigate(`/w/${id}/employees`)}>{e.name}</button><span className="truncate text-xs text-muted-foreground">{e.role}</span></div>
                    {x ? (
                      <p className="mt-0.5 truncate text-[13px] text-muted-foreground">{x.taskTitle || x.prompt}</p>
                    ) : <p className="mt-0.5 text-[13px] text-muted-foreground">{employeeStatus(e.status).hint}</p>}
                  </div>
                  <StatusBadge status={e.status} />
                  {x && <button type="button" aria-expanded={expanded} aria-label={`Details for ${e.name}`} onClick={() => toggle(e.id)} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-accent"><ChevronDown className={cn("size-4 transition-transform", expanded && "rotate-180")} /></button>}
                </div>
                {x && (
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-border/60 px-4 py-2.5 text-xs text-muted-foreground">
                    <button type="button" className="hover:text-foreground hover:underline" onClick={() => navigate(`/w/${id}/conversations/${x.conversationId}`)}>{x.projectName ? `${x.projectName} · ` : ""}{x.conversationTitle}</button>
                    <span>Started {x.startedAt ? `${timeOfDay(x.startedAt)} (${relativeTime(x.startedAt)})` : "just now"}</span>
                    {x.progress > 0 && <span>{x.progress}%{x.progressLabel ? ` · ${x.progressLabel}` : ""}</span>}
                    {executions.length > 1 && <span>+{executions.length - 1} more running</span>}
                  </div>
                )}
                {x && expanded && (
                  <dl className="grid gap-x-6 gap-y-1 border-t border-border/60 px-4 py-3 text-xs sm:grid-cols-3">
                    <div><dt className="text-muted-foreground">AI tool</dt><dd className="font-medium">{x.provider === "mock" ? "Mock Provider" : x.provider}</dd></div>
                    <div><dt className="text-muted-foreground">Model</dt><dd className="font-medium">{x.model}</dd></div>
                    <div><dt className="text-muted-foreground">Effort</dt><dd className="font-medium">{effortLabel(x.effort)}</dd></div>
                  </dl>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </PageContainer>
  );
}
