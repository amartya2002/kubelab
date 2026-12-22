import { ChevronLeft, ChevronRight } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@ui/ui/button";
import { cn } from "@ui/lib/utils";
import { describeError } from "@/shared/api/client";
import type { Employee } from "@/shared/api/types";
import { TaskStatusBadge } from "@/shared/components/badges";
import { Assignee, DueChip, LabelChip, PriorityDot, TaskMeta } from "@/shared/components/task-card";
import { addDays, addMonths, dayLabel, diffDays, isClosed, isOverdue, lanes, monthGrid, monthLabel, shifted, sortTasks, span, startOfMonth, startOfWeek, today, type BoardTask, type ViewConfig, type BoardLabel } from "@/shared/lib/board";
import { useWorkspace } from "@/shared/lib/workspace";

interface ViewProps { tasks: BoardTask[]; employees: Employee[]; labels: BoardLabel[]; config: ViewConfig; canEdit?: boolean; onOpen: (id: string) => void; onChanged: () => void; showProject?: boolean }

const maps = (employees: Employee[], labels: BoardLabel[]) => ({ people: new Map(employees.map((e) => [e.id, e])), labelMap: new Map(labels.map((l) => [l.id, l])) });

function Row({ task, people, labelMap, onOpen, showProject }: { task: BoardTask; people: Map<string, Employee>; labelMap: Map<string, BoardLabel>; onOpen: () => void; showProject?: boolean }) {
  return (
    <button type="button" role="listitem" onClick={onOpen} data-testid="list-row" className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-accent/50">
      <PriorityDot priority={task.priority} />
      <span className={cn("min-w-0 flex-1 truncate text-[13px]", isClosed(task) && "text-muted-foreground line-through")}>{task.title}{showProject && <span className="ml-2 text-xs text-muted-foreground">{task.projectName}</span>}</span>
      <span className="flex gap-1 max-md:hidden">{task.labelIds.slice(0, 3).map((id) => labelMap.get(id)).filter((l): l is BoardLabel => !!l).map((l) => <LabelChip key={l.id} label={l} />)}</span>
      <span className="flex items-center gap-2 text-muted-foreground"><TaskMeta task={task} /></span>
      <DueChip task={task} />
      <TaskStatusBadge status={task.status} />
      <Assignee id={task.assigneeId} people={people} />
    </button>
  );
}

/** Rows grouped by the board's grouping, one section per group. */
export function ListView({ tasks, employees, labels, config, onOpen, showProject }: ViewProps) {
  const { people, labelMap } = maps(employees, labels);
  const groups = lanes(config, employees.filter((e) => !e.archivedAt), labels, tasks).filter((l) => l.tasks.length > 0);
  return (
    <div className="grid gap-4" data-testid="list-view">
      {groups.map(({ column, tasks: rows }) => (
        <section key={column.key} aria-label={column.label} className="overflow-hidden rounded-xl border-hair bg-card">
          <h2 className="flex items-center gap-2 border-b border-border/60 bg-sunken/50 px-4 py-2 text-xs font-semibold">{column.label}<span className="font-normal text-muted-foreground">{rows.length}</span></h2>
          <div role="list" className="divide-y divide-border/60">{rows.map((t) => <Row key={t.id} task={t} people={people} labelMap={labelMap} showProject={showProject} onOpen={() => onOpen(t.id)} />)}</div>
        </section>
      ))}
    </div>
  );
}

type Col = "title" | "status" | "priority" | "assignee" | "due" | "start" | "estimate";
const sorters: Record<Col, (a: BoardTask, b: BoardTask) => number> = {
  title: (a, b) => a.title.localeCompare(b.title), status: (a, b) => a.status.localeCompare(b.status), priority: (a, b) => a.priority.localeCompare(b.priority),
  assignee: (a, b) => (a.assigneeId ?? "").localeCompare(b.assigneeId ?? ""), due: (a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"),
  start: (a, b) => (a.startDate || "9999").localeCompare(b.startDate || "9999"), estimate: (a, b) => a.estimateMinutes - b.estimateMinutes,
};

/** A spreadsheet of tasks; click a column heading to sort. */
export function TableView({ tasks, employees, labels, config, onOpen, showProject }: ViewProps) {
  const { people, labelMap } = maps(employees, labels);
  const [sort, setSort] = React.useState<{ col: Col; dir: 1 | -1 } | null>(null);
  const rows = sort ? [...tasks].sort((a, b) => sorters[sort.col](a, b) * sort.dir) : sortTasks(tasks, config.sort);
  const head = (col: Col, text: string) => <th scope="col" aria-sort={sort?.col === col ? (sort.dir === 1 ? "ascending" : "descending") : undefined} className="px-3 py-2 text-left text-xs font-medium"><button type="button" onClick={() => setSort(sort?.col === col ? { col, dir: sort.dir === 1 ? -1 : 1 } : { col, dir: 1 })} className="hover:text-foreground">{text}{sort?.col === col ? (sort.dir === 1 ? " ↑" : " ↓") : ""}</button></th>;
  return (
    <div className="overflow-x-auto rounded-xl border-hair bg-card" data-testid="table-view">
      <table className="w-full min-w-[56rem] text-[13px]">
        <thead className="border-b border-border/60 bg-sunken/50 text-muted-foreground"><tr>{head("title", "Task")}{head("status", "Status")}{head("priority", "Priority")}{head("assignee", "Assignee")}<th scope="col" className="px-3 py-2 text-left text-xs font-medium">Labels</th>{head("start", "Start")}{head("due", "Due")}{head("estimate", "Estimate")}</tr></thead>
        <tbody className="divide-y divide-border/60">
          {rows.map((t) => (
            <tr key={t.id} tabIndex={0} onClick={() => onOpen(t.id)} onKeyDown={(e) => { if (e.key === "Enter") onOpen(t.id); }} className="cursor-pointer hover:bg-accent/50" data-testid="table-row">
              <td className="max-w-80 px-3 py-2"><span className={cn("flex items-center gap-2", isClosed(t) && "text-muted-foreground line-through")}><PriorityDot priority={t.priority} /><span className="truncate">{t.title}</span>{showProject && <span className="text-xs text-muted-foreground no-underline">{t.projectName}</span>}</span></td>
              <td className="px-3 py-2"><TaskStatusBadge status={t.status} /></td>
              <td className="px-3 py-2 capitalize">{t.priority}</td>
              <td className="px-3 py-2">{t.assigneeId ? people.get(t.assigneeId)?.name ?? "Former employee" : <span className="text-muted-foreground">Unassigned</span>}</td>
              <td className="px-3 py-2"><span className="flex flex-wrap gap-1">{t.labelIds.map((id) => labelMap.get(id)).filter((l): l is BoardLabel => !!l).map((l) => <LabelChip key={l.id} label={l} />)}</span></td>
              <td className="px-3 py-2 text-muted-foreground">{t.startDate ? dayLabel(t.startDate) : "–"}</td>
              <td className="px-3 py-2">{t.dueDate ? <DueChip task={t} /> : <span className="text-muted-foreground">–</span>}</td>
              <td className="px-3 py-2 text-muted-foreground">{t.estimateMinutes ? `${+(t.estimateMinutes / 60).toFixed(1)} h` : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Reschedules a task by dragging it; both ends move so its length stays. */
function useReschedule(tasks: BoardTask[], onChanged: () => void) {
  const { api } = useWorkspace();
  return async (id: string, days: number) => {
    const t = tasks.find((x) => x.id === id);
    if (!t || days === 0) return;
    const s = span(t);
    const to = s && !t.startDate && !t.dueDate ? {} : shifted(t, days);
    try { await api.updateTask(id, to as never); onChanged(); } catch (e) { toast.error(describeError(e)); }
  };
}

/** A month grid. Tasks sit on the days they span (or their due date); drag one to another day to move it. */
export function CalendarView({ tasks, canEdit = true, onOpen, onChanged }: ViewProps) {
  const [anchor, setAnchor] = React.useState(startOfMonth(today()));
  const [dragging, setDragging] = React.useState<{ id: string; from: string } | null>(null);
  const reschedule = useReschedule(tasks, onChanged);
  const days = monthGrid(anchor);
  const now = today();
  const onDay = (day: string) => tasks.filter((t) => { const s = span(t); return s && s.start <= day && day <= s.end; });
  const unscheduled = tasks.filter((t) => !span(t) && !isClosed(t));
  return (
    <div className="grid gap-3" data-testid="calendar-view">
      <div className="flex items-center gap-2">
        <Button variant="outline" size="icon-sm" aria-label="Previous month" onClick={() => setAnchor(addMonths(anchor, -1))}><ChevronLeft /></Button>
        <Button variant="outline" size="icon-sm" aria-label="Next month" onClick={() => setAnchor(addMonths(anchor, 1))}><ChevronRight /></Button>
        <Button variant="outline" size="sm" onClick={() => setAnchor(startOfMonth(now))}>Today</Button>
        <h2 className="ml-2 text-sm font-semibold">{monthLabel(anchor)}</h2>
        {unscheduled.length > 0 && <span className="ml-auto text-xs text-muted-foreground">{unscheduled.length} without dates</span>}
      </div>
      <div className="grid grid-cols-7 overflow-hidden rounded-xl border-hair bg-card text-xs">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="border-b border-border/60 bg-sunken/50 px-2 py-1.5 font-medium text-muted-foreground">{d}</div>)}
        {days.map((day) => {
          const here = onDay(day);
          return (
            <div key={day} data-day={day} onDragOver={(e) => { if (dragging && canEdit) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); if (dragging) { void reschedule(dragging.id, diffDays(dragging.from, day)); setDragging(null); } }}
              className={cn("min-h-24 border-r border-b border-border/60 p-1 [&:nth-child(7n)]:border-r-0", day.slice(0, 7) !== anchor.slice(0, 7) && "bg-sunken/30 text-muted-foreground", day === now && "bg-brand/5")}>
              <div className={cn("mb-1 px-1", day === now && "font-semibold text-brand")}>{Number(day.slice(8))}</div>
              <div className="grid gap-0.5">
                {here.slice(0, 4).map((t) => (
                  <button key={t.id} type="button" draggable={canEdit} onDragStart={() => setDragging({ id: t.id, from: day })} onDragEnd={() => setDragging(null)} onClick={() => onOpen(t.id)} title={t.title}
                    className={cn("flex items-center gap-1 truncate rounded px-1.5 py-0.5 text-left hover:bg-accent", isOverdue(t) ? "bg-destructive/10" : "bg-muted/60", isClosed(t) && "line-through opacity-60")}><PriorityDot priority={t.priority} className="size-1.5" /><span className="truncate">{t.title}</span></button>
                ))}
                {here.length > 4 && <span className="px-1 text-muted-foreground">+{here.length - 4} more</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const DAY_W = 28;

/** Tasks as bars over time. Drag a bar to move it, or its right edge to change the due date. */
export function TimelineView({ tasks, employees, canEdit = true, onOpen, onChanged }: ViewProps) {
  const { api } = useWorkspace();
  const { people } = maps(employees, []);
  const scheduled = tasks.filter((t) => span(t)).sort((a, b) => span(a)!.start.localeCompare(span(b)!.start));
  const unscheduled = tasks.filter((t) => !span(t));
  const now = today();
  const first = startOfWeek(addDays(scheduled.reduce((m, t) => (span(t)!.start < m ? span(t)!.start : m), now), -7));
  const last = addDays(scheduled.reduce((m, t) => (span(t)!.end > m ? span(t)!.end : m), addDays(now, 21)), 14);
  const total = diffDays(first, last) + 1;
  const [live, setLive] = React.useState<{ id: string; mode: "move" | "end"; days: number } | null>(null);
  const start = (e: React.PointerEvent, t: BoardTask, mode: "move" | "end") => {
    if (!canEdit) return;
    e.preventDefault(); e.stopPropagation();
    const x0 = e.clientX;
    let days = 0;
    const move = (ev: PointerEvent) => { days = Math.round((ev.clientX - x0) / DAY_W); setLive({ id: t.id, mode, days }); };
    const up = async () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
      setLive(null);
      if (days === 0) { if (mode === "move") onOpen(t.id); return; }
      const s = span(t)!;
      const body = mode === "move" ? shifted({ startDate: t.startDate || s.start, dueDate: t.dueDate || s.end }, days) : { startDate: t.startDate, dueDate: addDays(s.end, Math.max(days, -diffDays(s.start, s.end))) };
      try { await api.updateTask(t.id, body as never); onChanged(); } catch (err) { toast.error(describeError(err)); }
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  const weeks = Array.from({ length: Math.ceil(total / 7) }, (_, i) => addDays(first, i * 7));
  return (
    <div className="grid gap-3" data-testid="timeline-view">
      <div className="overflow-x-auto rounded-xl border-hair bg-card">
        <div style={{ width: 14 * 16 + total * DAY_W }} className="relative">
          <div className="sticky top-0 z-10 flex border-b border-border/60 bg-sunken/80 text-xs text-muted-foreground backdrop-blur">
            <div className="w-56 shrink-0 px-3 py-1.5 font-medium">Task</div>
            <div className="relative flex-1" style={{ height: 28 }}>{weeks.map((w) => <span key={w} className="absolute top-1.5 border-l border-border/60 pl-1" style={{ left: diffDays(first, w) * DAY_W }}>{dayLabel(w)}</span>)}</div>
          </div>
          {scheduled.length === 0 && <p className="p-6 text-center text-[13px] text-muted-foreground">Give tasks a start or due date and they appear here.</p>}
          {scheduled.map((t) => {
            const s = span(t)!;
            const l = live?.id === t.id ? live : null;
            const left = (diffDays(first, s.start) + (l?.mode === "move" ? l.days : 0)) * DAY_W;
            const width = Math.max(1, diffDays(s.start, s.end) + 1 + (l?.mode === "end" ? Math.max(l.days, -diffDays(s.start, s.end)) : 0)) * DAY_W;
            return (
              <div key={t.id} className="flex items-center border-b border-border/60 last:border-0" data-testid="timeline-row">
                <button type="button" onClick={() => onOpen(t.id)} className="flex w-56 shrink-0 items-center gap-2 truncate px-3 py-2 text-left text-[13px] hover:underline"><PriorityDot priority={t.priority} /><span className="truncate">{t.title}</span><Assignee id={t.assigneeId} people={people} /></button>
                <div className="relative h-9 flex-1" style={{ backgroundImage: "linear-gradient(to right, transparent calc(100% - 1px), rgb(128 128 128 / 0.12) 0)", backgroundSize: `${DAY_W}px 100%` }}>
                  <div className="absolute top-1.5 h-6" style={{ left, width }}>
                    <div role="button" tabIndex={0} aria-label={`${t.title}, ${dayLabel(s.start)} to ${dayLabel(s.end)}`} onPointerDown={(e) => start(e, t, "move")} onKeyDown={(e) => { if (e.key === "Enter") onOpen(t.id); }}
                      className={cn("flex h-full items-center truncate rounded-md px-2 text-xs text-white shadow-sm", canEdit ? "cursor-grab" : "cursor-pointer", isClosed(t) ? "bg-emerald-600/80" : isOverdue(t) ? "bg-destructive" : "bg-brand")}>{t.title}</div>
                    {canEdit && <span onPointerDown={(e) => start(e, t, "end")} aria-label="Change due date" className="absolute top-0 -right-1 h-full w-2 cursor-ew-resize" />}
                  </div>
                </div>
              </div>
            );
          })}
          {first <= now && now <= last && <span aria-hidden className="pointer-events-none absolute top-0 bottom-0 w-px bg-brand/60" style={{ left: 14 * 16 + diffDays(first, now) * DAY_W + DAY_W / 2 }} />}
        </div>
      </div>
      {unscheduled.length > 0 && <p className="text-xs text-muted-foreground">{unscheduled.length} task{unscheduled.length === 1 ? "" : "s"} without dates are not shown. Set a start or due date in the task.</p>}
    </div>
  );
}
