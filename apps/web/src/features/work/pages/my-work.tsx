import { ListChecks, Plus, Search } from "lucide-react";
import * as React from "react";
import { navigate, useLocation } from "@ui/lib/router";
import { Button } from "@ui/ui/button";
import { EmptyState } from "@ui/ui/empty-state";
import { Input } from "@ui/ui/input";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { ToggleGroup, ToggleGroupItem } from "@ui/ui/toggle-group";
import type { Employee, TaskListItem } from "@/shared/api/types";
import { PriorityBadge, TaskStatusBadge, taskStatuses } from "@/shared/components/badges";
import { Choice } from "@/shared/components/choice";
import { EmployeeAvatar } from "@/shared/components/employee";
import { TaskDialog } from "@/shared/components/task-dialog";
import { TaskSheet } from "@/shared/components/task-sheet";
import { isOverdue, label, shortDate } from "@/shared/lib/format";
import { ErrorNotice, Loading, useDebounced } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";

const ALL = "all";

function TaskRow({ task, employee, onOpen, showProject }: { task: TaskListItem; employee?: Employee; onOpen: () => void; showProject: boolean }) {
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-accent/50" data-testid="task-row">
        <span className="min-w-0 flex-1"><span className="block truncate text-[13px]">{task.title}</span>{showProject && <span className="block truncate text-xs text-muted-foreground">{task.projectName}</span>}</span>
        {task.dueDate && <span className={isOverdue(task.dueDate, task.status) ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>{shortDate(task.dueDate)}</span>}
        {employee && <span className="flex items-center gap-1.5 text-xs text-muted-foreground max-sm:hidden"><EmployeeAvatar employee={employee} size="sm" />{employee.name}</span>}
        <PriorityBadge priority={task.priority} /><TaskStatusBadge status={task.status} />
      </button>
    </li>
  );
}

/** Tasks grouped by status or by project, with assignee, details, dependencies and history in the side sheet. */
export function MyWorkPage() {
  const { id } = useWorkspace();
  const location = useLocation();
  const [group, setGroup] = React.useState<"status" | "project">("status");
  const [q, setQ] = React.useState("");
  const [assignee, setAssignee] = React.useState(ALL);
  const [project, setProject] = React.useState(ALL);
  const [creating, setCreating] = React.useState(false);
  const search = useDebounced(q.trim(), 250);
  const open = location.search.get("task");
  const setOpen = (taskId: string | null) => navigate(`/w/${id}/work${taskId ? `?task=${taskId}` : ""}`, { replace: true });
  const tasks = useWorkspaceRead(["tasks", "list", assignee, project, search], (a) => a.tasks({ assigneeId: assignee === ALL ? undefined : assignee, projectId: project === ALL ? undefined : project, q: search || undefined, limit: 500 }));
  const employees = useWorkspaceRead(["employees", "options"], (a) => a.employees());
  const projects = useWorkspaceRead(["projects", "options"], (a) => a.projects({ limit: 200 }));
  const byId = new Map((employees.data?.items ?? []).map((e) => [e.id, e]));
  const items = React.useMemo(() => tasks.data?.items ?? [], [tasks.data]);
  const groups = React.useMemo(() => {
    if (group === "status") return taskStatuses.map((s) => ({ key: s, title: label(s), items: items.filter((t) => t.status === s) })).filter((g) => g.items.length > 0);
    const names = new Map<string, string>();
    items.forEach((t) => names.set(t.projectId, t.projectName));
    return [...names].sort((a, b) => a[1].localeCompare(b[1])).map(([pid, name]) => ({ key: pid, title: name, items: items.filter((t) => t.projectId === pid) }));
  }, [group, items]);
  if (tasks.error && !tasks.data) return <ErrorNotice error={tasks.error} onRetry={tasks.reload} />;
  return (
    <PageContainer>
      <PageHeader title="My Work" description="Tasks across every project, whether you or an employee owns them." actions={<Button onClick={() => setCreating(true)}><Plus /> New task</Button>} />
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs"><Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" /><Input aria-label="Search tasks" placeholder="Search tasks" className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Choice size="sm" className="w-44" aria-label="Assignee filter" value={assignee} onChange={setAssignee} options={[{ value: ALL, label: "Everyone" }, ...(employees.data?.items ?? []).map((e) => ({ value: e.id, label: e.name }))]} />
        <Choice size="sm" className="w-48" aria-label="Project filter" value={project} onChange={setProject} options={[{ value: ALL, label: "All projects" }, ...(projects.data?.items ?? []).map((p) => ({ value: p.id, label: p.name }))]} />
        <ToggleGroup value={[group]} onValueChange={(v) => v[0] && setGroup(v[0] as "status" | "project")} aria-label="Group by"><ToggleGroupItem value="status">By status</ToggleGroupItem><ToggleGroupItem value="project">By project</ToggleGroupItem></ToggleGroup>
      </div>
      {tasks.loading && !tasks.data ? <Loading shape="rows" /> : items.length === 0 ? (
        <EmptyState icon={<ListChecks />} title={search || assignee !== ALL || project !== ALL ? "No matching tasks" : "No tasks yet"} description="Create a task, or ask an employee to do something in a conversation and a task appears here." action={<Button onClick={() => setCreating(true)}><Plus /> New task</Button>} />
      ) : (
        <div className="grid gap-5">
          {groups.map((g) => (
            <section key={g.key} aria-label={g.title} className="overflow-hidden rounded-xl border-hair bg-card">
              <h2 className="flex items-center gap-2 border-b border-border/60 bg-sunken/50 px-4 py-2 text-xs font-semibold">{g.title}<span className="font-normal text-muted-foreground">{g.items.length}</span></h2>
              <ul className="divide-y divide-border/60">{g.items.map((t) => <TaskRow key={t.id} task={t} employee={t.assigneeId ? byId.get(t.assigneeId) : undefined} showProject={group === "status"} onOpen={() => setOpen(t.id)} />)}</ul>
            </section>
          ))}
        </div>
      )}
      <TaskDialog open={creating} onOpenChange={setCreating} onSaved={tasks.reload} />
      <TaskSheet taskId={open} onClose={() => { setOpen(null); tasks.reload(); }} />
    </PageContainer>
  );
}
