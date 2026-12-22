import { Plus } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { cn } from "@ui/lib/utils";
import { describeError } from "@/shared/api/client";
import type { Employee } from "@/shared/api/types";
import { Card } from "@/shared/components/task-card";
import { keysOf, lanes, positionBetween, type BoardColumn, type BoardLane, type BoardTask, type ViewConfig, type BoardLabel } from "@/shared/lib/board";
import { useWorkspace } from "@/shared/lib/workspace";

/** Type a title and press Enter to add a card straight into a column; the field stays open for the next one. */
function QuickAdd({ onAdd }: { onAdd: (title: string) => Promise<boolean> }) {
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="m-1 mt-0 flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-card hover:text-foreground"><Plus className="size-3.5" />New task</button>;
  return (
    <div className="p-2 pt-0">
      <input autoFocus value={title} disabled={busy} aria-label="New task title" placeholder="Task title, then Enter" onChange={(e) => setTitle(e.target.value)} onBlur={() => { if (!title.trim()) setOpen(false); }}
        onKeyDown={(e) => {
          if (e.key === "Escape") { setOpen(false); setTitle(""); }
          if (e.key !== "Enter" || !title.trim() || busy) return;
          setBusy(true);
          void onAdd(title.trim()).then((ok) => { if (ok) setTitle(""); }).finally(() => setBusy(false));
        }}
        className="h-8 w-full rounded-md border-hair bg-card px-2.5 text-[13px] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20" />
    </div>
  );
}

interface Drop { key: string; beforeId: string | null }

/**
 * Kanban lanes. Dropping a card on a lane sets that lane's field (status, priority, assignee or label) and, in manual
 * order, its place between neighbours. The card moves at once and snaps back with an error if the server refuses.
 */
export function TaskBoard({ tasks, employees, labels, config, projectId, showProject = false, canEdit = true, onOpen, onChanged }: { tasks: BoardTask[]; employees: Employee[]; labels: BoardLabel[]; config: Pick<ViewConfig, "group" | "sort">; /** Where quick-added tasks go; without it columns have no quick add. */ projectId?: string; /** Show each card's project name (boards that span projects). */ showProject?: boolean; canEdit?: boolean; onOpen: (id: string) => void; onChanged: () => void }) {
  const { api } = useWorkspace();
  const [pending, setPending] = React.useState<Record<string, Partial<BoardTask>>>({});
  const [drag, setDrag] = React.useState<{ id: string; from: string } | null>(null);
  const [over, setOver] = React.useState<Drop | null>(null);
  const people = React.useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const labelMap = React.useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels]);
  const active = React.useMemo(() => employees.filter((e) => !e.archivedAt), [employees]);
  const columns = React.useMemo(() => lanes(config, active, labels, tasks, pending), [config, active, labels, tasks, pending]);
  const manual = config.sort === "manual";

  const drop = async (lane: BoardLane, beforeId: string | null) => {
    const d = drag;
    setDrag(null); setOver(null);
    const task = tasks.find((t) => t.id === d?.id);
    if (!d || !task || !canEdit) return;
    const others = lane.tasks.filter((t) => t.id !== task.id);
    const idx = beforeId ? others.findIndex((t) => t.id === beforeId) : -1;
    const at = idx >= 0 ? idx : others.length;
    const changesLane = !keysOf(task, config.group).includes(lane.column.key) || d.from !== lane.column.key;
    const position = manual ? positionBetween(others[at - 1], others[at]) : undefined;
    if (!changesLane && (!manual || beforeId === task.id || (!beforeId && lane.tasks.at(-1)?.id === task.id))) return;
    const p = lane.column.patch;
    let labelIds = task.labelIds;
    if ("labelId" in p) labelIds = [...task.labelIds.filter((l) => l !== d.from), ...(p.labelId ? [p.labelId] : [])].filter((l, i, a) => a.indexOf(l) === i);
    const body = { ...("status" in p ? { status: p.status } : {}), ...("priority" in p ? { priority: p.priority } : {}), ...("assigneeId" in p ? { assigneeId: p.assigneeId ?? "" } : {}), ...(position !== undefined ? { position } : {}), ...("labelId" in p ? { labelNames: labelIds.map((k) => labelMap.get(k)?.name ?? k) } : {}) };
    setPending((s) => ({ ...s, [task.id]: { ...("status" in p ? { status: p.status as BoardTask["status"] } : {}), ...("priority" in p ? { priority: p.priority as BoardTask["priority"] } : {}), ...("assigneeId" in p ? { assigneeId: p.assigneeId ?? null } : {}), ...(position !== undefined ? { position } : {}), labelIds } }));
    try { await api.updateTask(task.id, body as never); onChanged(); } catch (e) { toast.error(describeError(e)); } finally { setPending(({ [task.id]: _gone, ...rest }) => rest); }
  };
  const add = (col: BoardColumn) => async (title: string) => {
    try {
      const p = col.patch;
      await api.createTask({ projectId: projectId!, title, ...(p.status && p.status !== "failed" ? { status: p.status as "todo" } : {}), ...(p.priority ? { priority: p.priority as "low" } : {}), ...(p.assigneeId ? { assigneeId: p.assigneeId } : {}), ...(p.labelId ? { labelNames: [labelMap.get(p.labelId)?.name ?? p.labelId] } : {}) });
      onChanged();
      return true;
    } catch (e) { toast.error(describeError(e)); return false; }
  };

  return (
    <div className="flex h-full min-h-0 gap-3 overflow-x-auto px-1 pb-3" role="list" aria-label={`Tasks by ${config.group}`} data-testid="task-board">
      {columns.map((lane) => {
        const hot = over?.key === lane.column.key;
        return (
          <section key={lane.column.key} aria-label={lane.column.label} data-testid={`board-col-${lane.column.key}`}
            onDragOver={(e) => { if (drag && canEdit) { e.preventDefault(); if (!(e.target as HTMLElement).closest("[data-card-id]")) setOver({ key: lane.column.key, beforeId: null }); } }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((o) => (o?.key === lane.column.key ? null : o)); }}
            onDrop={(e) => { e.preventDefault(); void drop(lane, hot ? over!.beforeId : null); }}
            className={cn("flex min-h-40 w-72 shrink-0 flex-col rounded-xl bg-sunken transition-shadow", hot && "ring-2 ring-brand/40")}>
            <header className="flex items-center gap-2 px-3 pt-2.5 pb-1 text-[13px] font-medium">{lane.column.color && <span className="size-2 rounded-full" style={{ backgroundColor: lane.column.color }} />}<span className="truncate">{lane.column.label}</span><span className="text-xs font-normal text-muted-foreground">{lane.tasks.length}</span></header>
            <div className="flex min-h-12 flex-1 flex-col gap-2 overflow-y-auto px-2 pt-1 pb-2">
              {lane.tasks.map((t, i) => (
                <div key={t.id} data-card-id={t.id} className="relative"
                  onDragOver={(e) => { if (!drag || !canEdit) return; e.preventDefault(); e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); const next = e.clientY < r.top + r.height / 2 ? t.id : lane.tasks[i + 1]?.id ?? null; setOver((o) => (o?.key === lane.column.key && o.beforeId === next ? o : { key: lane.column.key, beforeId: next })); }}>
                  {hot && over!.beforeId === t.id && drag?.id !== t.id && <span className="absolute -top-1.5 right-0 left-0 h-0.5 rounded bg-brand" aria-hidden />}
                  <Card task={t} labels={labelMap} people={people} showProject={showProject} dragging={drag?.id === t.id} onOpen={() => onOpen(t.id)} drag={canEdit ? { onDragStart: (e) => { e.dataTransfer.setData("text/plain", t.id); e.dataTransfer.effectAllowed = "move"; setDrag({ id: t.id, from: lane.column.key }); }, onDragEnd: () => { setDrag(null); setOver(null); } } : undefined} />
                </div>
              ))}
              {hot && over!.beforeId === null && drag && <span className="h-0.5 rounded bg-brand" aria-hidden />}
              {lane.tasks.length === 0 && !drag && <div className="rounded-lg border border-dashed px-3 py-5 text-center text-xs text-muted-foreground">No tasks</div>}
            </div>
            {projectId && canEdit && lane.column.patch.status !== "failed" && <QuickAdd onAdd={add(lane.column)} />}
          </section>
        );
      })}
    </div>
  );
}
