import { Badge } from "@ui/ui/badge";
import type { ExecutionStatus, TaskPriority, TaskStatus } from "@/shared/api/types";
import { label } from "@/shared/lib/format";

type Variant = "neutral" | "success" | "warning" | "info" | "destructive" | "outline";

const taskVariant: Record<string, Variant> = { todo: "outline", in_progress: "info", blocked: "warning", in_review: "info", done: "success", failed: "destructive", cancelled: "neutral" };
const execVariant: Record<string, Variant> = { queued: "outline", running: "info", blocked: "warning", completed: "success", failed: "destructive", cancelled: "neutral" };
const priorityVariant: Record<string, Variant> = { low: "outline", medium: "neutral", high: "warning", urgent: "destructive" };
const projectVariant: Record<string, Variant> = { planning: "outline", active: "success", paused: "warning", completed: "neutral" };

export const taskStatuses: TaskStatus[] = ["todo", "in_progress", "blocked", "in_review", "done", "failed", "cancelled"];
export const priorities: TaskPriority[] = ["urgent", "high", "medium", "low"];

export const TaskStatusBadge = ({ status }: { status: string }) => <Badge variant={taskVariant[status] ?? "neutral"}>{label(status)}</Badge>;
export const ExecutionStatusBadge = ({ status }: { status: ExecutionStatus | string }) => <Badge variant={execVariant[status] ?? "neutral"}>{label(status)}</Badge>;
export const PriorityBadge = ({ priority }: { priority: string }) => <Badge variant={priorityVariant[priority] ?? "neutral"}>{label(priority)}</Badge>;
export const ProjectStatusBadge = ({ status }: { status: string }) => <Badge variant={projectVariant[status] ?? "neutral"}>{label(status)}</Badge>;

/** Task progress as a bar plus "done/total". */
export function ProgressBar({ done, total, className }: { done: number; total: number; className?: string }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div className={className}>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${done} of ${total} tasks done`}>
        <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-1 text-xs text-muted-foreground">{total === 0 ? "No tasks yet" : `${done} of ${total} done`}</div>
    </div>
  );
}
