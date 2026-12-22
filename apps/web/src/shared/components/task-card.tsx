import { CheckSquare, GitBranch, ListTree, MessageSquare, Repeat } from "lucide-react";
import type { Employee } from "@/shared/api/types";
import { cn } from "@ui/lib/utils";
import { EmployeeAvatar } from "@/shared/components/employee";
import { isOverdue, type BoardTask, type BoardLabel } from "@/shared/lib/board";
import { shortDate } from "@/shared/lib/format";

export const PRIORITY_COLOR: Record<string, string> = { urgent: "#ef4444", high: "#f97316", medium: "#eab308", low: "#38bdf8" };

export function PriorityDot({ priority, className }: { priority: string; className?: string }) {
  return <span title={`${priority[0]!.toUpperCase()}${priority.slice(1)} priority`} aria-label={`${priority} priority`} className={cn("inline-block size-2 shrink-0 rounded-full", className)} style={{ backgroundColor: PRIORITY_COLOR[priority] ?? "#94a3b8" }} />;
}

export function LabelChip({ label }: { label: Pick<BoardLabel, "name" | "color"> }) {
  return <span className="inline-flex max-w-32 items-center gap-1 truncate rounded-full border-hair px-1.5 py-px text-[11px]"><span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: label.color }} /><span className="truncate">{label.name}</span></span>;
}

export function DueChip({ task }: { task: Pick<BoardTask, "dueDate" | "status"> }) {
  if (!task.dueDate) return null;
  return <span className={cn("text-xs", isOverdue(task) ? "font-medium text-destructive" : "text-muted-foreground")}>{shortDate(task.dueDate).replace(/, \d{4}$/, "")}</span>;
}

/** Small counters shown on a card or row: sub-tasks, checklist, comments, repeat, blocked-by. */
export function TaskMeta({ task }: { task: BoardTask }) {
  return (
    <>
      {task.recurrence && <Repeat className="size-3" aria-label="Repeats" />}
      {task.subtasks > 0 && <span className="inline-flex items-center gap-0.5 text-xs" title="Sub-tasks"><ListTree className="size-3" />{task.subtasksDone}/{task.subtasks}</span>}
      {task.checklist > 0 && <span className="inline-flex items-center gap-0.5 text-xs" title="Checklist"><CheckSquare className="size-3" />{task.checklistDone}/{task.checklist}</span>}
      {task.comments > 0 && <span className="inline-flex items-center gap-0.5 text-xs" title="Comments"><MessageSquare className="size-3" />{task.comments}</span>}
      {task.parentId && <GitBranch className="size-3" aria-label="Sub-task" />}
    </>
  );
}

export function Assignee({ id, people }: { id: string | null; people: Map<string, Employee> }) {
  const who = id ? people.get(id) : undefined;
  return who ? <span title={who.name}><EmployeeAvatar employee={who} size="sm" /></span> : <span className="size-6 rounded-full border border-dashed" title="Unassigned" aria-label="Unassigned" />;
}

export function Card({ task, labels, people, showProject, dragging, onOpen, drag }: { task: BoardTask; labels: Map<string, BoardLabel>; people: Map<string, Employee>; showProject: boolean; dragging?: boolean; onOpen: () => void; drag?: { onDragStart: (e: React.DragEvent) => void; onDragEnd: () => void } }) {
  const chips = task.labelIds.map((id) => labels.get(id)).filter((l): l is BoardLabel => !!l);
  return (
    <div role="listitem" tabIndex={0} draggable={!!drag} {...drag} onClick={onOpen} onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) onOpen(); }} aria-label={task.title} data-testid="board-card"
      className={cn("flex flex-col gap-2 rounded-lg border-hair bg-card p-2.5 text-left shadow-sm outline-none transition hover:border-foreground/25 focus-visible:ring-2 focus-visible:ring-ring/40", drag && "cursor-grab active:cursor-grabbing", dragging && "opacity-40")}>
      <div className="flex items-start gap-2"><PriorityDot priority={task.priority} className="mt-1.5" /><span className="min-w-0 flex-1 text-[13px] font-medium leading-snug">{task.title}</span></div>
      {chips.length > 0 && <div className="flex flex-wrap gap-1">{chips.slice(0, 3).map((l) => <LabelChip key={l.id} label={l} />)}{chips.length > 3 && <span className="text-[11px] text-muted-foreground">+{chips.length - 3}</span>}</div>}
      {showProject && <span className="truncate text-xs text-muted-foreground">{task.projectName}</span>}
      <div className="flex items-center gap-2 text-muted-foreground"><DueChip task={task} /><TaskMeta task={task} /><span className="ml-auto"><Assignee id={task.assigneeId} people={people} /></span></div>
    </div>
  );
}
