import type { BoardData, BoardView, Employee, TaskListItem } from "@/shared/api/types";

/** A board label. Labels are per project, so a board merges them by name and `id` is the lower-cased name. */
export interface BoardLabel { id: string; name: string; color: string }

// ── Tasks as a board sees them ──────────────────────────────────────────────

/** A task plus what the board needs to draw it: its labels and counters. */
export interface BoardTask extends TaskListItem {
  labelIds: string[];
  subtasks: number;
  subtasksDone: number;
  checklist: number;
  checklistDone: number;
  comments: number;
}

export function decorate(tasks: TaskListItem[], meta: Pick<BoardData, "labelLinks" | "counts"> | undefined): BoardTask[] {
  const labels = new Map<string, string[]>();
  for (const l of meta?.labelLinks ?? []) labels.set(l.taskId, [...(labels.get(l.taskId) ?? []), l.key]);
  const counts = new Map((meta?.counts ?? []).map((c) => [c.taskId, c]));
  return tasks.map((t) => {
    const c = counts.get(t.id);
    return { ...t, labelIds: labels.get(t.id) ?? [], subtasks: c?.subtasks ?? 0, subtasksDone: c?.subtasksDone ?? 0, checklist: c?.checklist ?? 0, checklistDone: c?.checklistDone ?? 0, comments: c?.comments ?? 0 };
  });
}

// ── Dates (YYYY-MM-DD, UTC, no time zones to trip over) ─────────────────────

const DAY = 86_400_000;
export const parseDay = (v: string) => new Date(`${v}T00:00:00Z`);
export const formatDay = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (v: string, n: number) => formatDay(new Date(parseDay(v).getTime() + n * DAY));
export const diffDays = (a: string, b: string) => Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / DAY);
export const today = () => formatDay(new Date());
export const startOfWeek = (v: string) => addDays(v, -((parseDay(v).getUTCDay() + 6) % 7)); // Monday
export const startOfMonth = (v: string) => `${v.slice(0, 7)}-01`;
export const addMonths = (v: string, n: number) => { const d = parseDay(startOfMonth(v)); return formatDay(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1))); };
export const monthLabel = (v: string) => parseDay(v).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
export const dayLabel = (v: string) => parseDay(v).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** Whole weeks that cover a month (5 or 6 rows of 7 days). */
export function monthGrid(anchor: string): string[] {
  const first = startOfMonth(anchor);
  const start = startOfWeek(first);
  const end = addDays(addMonths(first, 1), -1);
  return Array.from({ length: Math.ceil((diffDays(start, end) + 1) / 7) * 7 }, (_, i) => addDays(start, i));
}

/** First and last day a task occupies. A task with one date is a single-day item; none means it is not scheduled. */
export const span = (t: Pick<TaskListItem, "startDate" | "dueDate">): { start: string; end: string } | null => {
  const start = t.startDate || t.dueDate;
  const end = t.dueDate || t.startDate;
  return start && end ? { start: start <= end ? start : end, end: start <= end ? end : start } : null;
};

/** Dates after dragging a task by n days: both ends move so its length stays. */
export const shifted = (t: Pick<TaskListItem, "startDate" | "dueDate">, n: number) => ({ startDate: t.startDate ? addDays(t.startDate, n) : "", dueDate: t.dueDate ? addDays(t.dueDate, n) : "" });

// ── Filters, sorting, saved view settings ───────────────────────────────────

export type DueFilter = "" | "overdue" | "today" | "week" | "none";
export interface BoardFilters { q: string; status: string[]; priority: string[]; assignee: string[]; label: string[]; due: DueFilter }
export type BoardGroup = "status" | "priority" | "assignee" | "label";
export type BoardSort = "manual" | "priority" | "due" | "created" | "title";
export interface ViewConfig { group: BoardGroup; sort: BoardSort; filters: BoardFilters; showSubtasks: boolean }

export const NO_ONE = "none";
export const emptyFilters = (): BoardFilters => ({ q: "", status: [], priority: [], assignee: [], label: [], due: "" });
export const defaultConfig = (): ViewConfig => ({ group: "status", sort: "manual", filters: emptyFilters(), showSubtasks: true });

/** Reads a stored view config, tolerating anything missing or malformed. */
export function parseConfig(raw: string | undefined): ViewConfig {
  const base = defaultConfig();
  try {
    const c = JSON.parse(raw || "{}") as Partial<ViewConfig>;
    return { ...base, ...c, filters: { ...base.filters, ...(c.filters ?? {}) } };
  } catch { return base; }
}
export const sameConfig = (a: ViewConfig, b: ViewConfig) => JSON.stringify(a) === JSON.stringify(b);
export const activeFilterCount = (f: BoardFilters) => (f.q ? 1 : 0) + (f.status.length ? 1 : 0) + (f.priority.length ? 1 : 0) + (f.assignee.length ? 1 : 0) + (f.label.length ? 1 : 0) + (f.due ? 1 : 0);

export const isClosed = (t: Pick<TaskListItem, "status">) => t.status === "done" || t.status === "cancelled";
export const isOverdue = (t: Pick<TaskListItem, "dueDate" | "status">, now = today()) => !!t.dueDate && t.dueDate < now && !isClosed(t);

export function applyFilters(tasks: BoardTask[], f: BoardFilters, showSubtasks = true, now = today()): BoardTask[] {
  const q = f.q.trim().toLowerCase();
  return tasks.filter((t) => {
    if (!showSubtasks && t.parentId) return false;
    if (q && !t.title.toLowerCase().includes(q) && !t.description.toLowerCase().includes(q)) return false;
    if (f.status.length && !f.status.includes(t.status)) return false;
    if (f.priority.length && !f.priority.includes(t.priority)) return false;
    if (f.assignee.length && !f.assignee.includes(t.assigneeId ?? NO_ONE)) return false;
    if (f.label.length && !t.labelIds.some((l) => f.label.includes(l))) return false;
    if (f.due === "none") return !t.dueDate;
    if (f.due === "overdue") return isOverdue(t, now);
    if (f.due === "today") return t.dueDate === now;
    if (f.due === "week") return !!t.dueDate && t.dueDate >= now && t.dueDate <= addDays(now, 7);
    return true;
  });
}

const rank: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
export function sortTasks(tasks: BoardTask[], sort: BoardSort): BoardTask[] {
  const by: Record<BoardSort, (a: BoardTask, b: BoardTask) => number> = {
    manual: (a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt),
    priority: (a, b) => (rank[a.priority] ?? 9) - (rank[b.priority] ?? 9) || a.createdAt.localeCompare(b.createdAt),
    due: (a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999") || a.createdAt.localeCompare(b.createdAt),
    created: (a, b) => b.createdAt.localeCompare(a.createdAt),
    title: (a, b) => a.title.localeCompare(b.title),
  };
  return [...tasks].sort(by[sort]);
}

// ── Columns ──────────────────────────────────────────────────────────────────

export interface BoardColumn {
  key: string;
  label: string;
  color?: string;
  /** Fields a card gets when dropped or created here. `labelId` adds that label instead of replacing fields. */
  patch: { status?: string; priority?: string; assigneeId?: string | null; labelId?: string | null };
  always: boolean;
}

const STATUS: BoardColumn[] = [
  { key: "todo", label: "To do", patch: { status: "todo" }, always: true },
  { key: "in_progress", label: "In progress", patch: { status: "in_progress" }, always: true },
  { key: "blocked", label: "Blocked", patch: { status: "blocked" }, always: true },
  { key: "in_review", label: "In review", patch: { status: "in_review" }, always: true },
  { key: "done", label: "Done", patch: { status: "done" }, always: true },
  { key: "failed", label: "Failed", patch: { status: "failed" }, always: false },
  { key: "cancelled", label: "Cancelled", patch: { status: "cancelled" }, always: false },
];
const PRIORITY: BoardColumn[] = ["urgent", "high", "medium", "low"].map((p) => ({ key: p, label: p[0]!.toUpperCase() + p.slice(1), patch: { priority: p }, always: true }));
export const UNASSIGNED = "unassigned";
export const NO_LABEL = "no-label";

export const keysOf = (t: BoardTask, group: BoardGroup): string[] =>
  group === "status" ? [t.status] : group === "priority" ? [t.priority] : group === "assignee" ? [t.assigneeId ?? UNASSIGNED] : t.labelIds.length ? t.labelIds : [NO_LABEL];

export function columnsFor(group: BoardGroup, employees: Pick<Employee, "id" | "name">[], labels: BoardLabel[], tasks: BoardTask[]): BoardColumn[] {
  if (group === "status") return STATUS.filter((c) => c.always || tasks.some((t) => t.status === c.key));
  if (group === "priority") return PRIORITY;
  if (group === "label") return [{ key: NO_LABEL, label: "No label", patch: { labelId: null }, always: true }, ...labels.map((l) => ({ key: l.id, label: l.name, color: l.color, patch: { labelId: l.id }, always: true }))];
  const people: BoardColumn[] = employees.map((e) => ({ key: e.id, label: e.name, patch: { assigneeId: e.id }, always: true }));
  const known = new Set(people.map((p) => p.key));
  const orphans = [...new Set(tasks.filter((t) => t.assigneeId && !known.has(t.assigneeId)).map((t) => t.assigneeId!))];
  return [{ key: UNASSIGNED, label: "Unassigned", patch: { assigneeId: null }, always: true }, ...people, ...orphans.map((id) => ({ key: id, label: "Former employee", patch: { assigneeId: id }, always: false }))];
}

export interface BoardLane { column: BoardColumn; tasks: BoardTask[] }

/** Splits tasks into lanes. `pending` holds moves the server has not confirmed yet so a drop shows at once. */
export function lanes(config: Pick<ViewConfig, "group" | "sort">, employees: Pick<Employee, "id" | "name">[], labels: BoardLabel[], tasks: BoardTask[], pending: Record<string, Partial<BoardTask>> = {}): BoardLane[] {
  const shown = tasks.map((t) => (pending[t.id] ? { ...t, ...pending[t.id] } : t));
  return columnsFor(config.group, employees, labels, shown).map((column) => ({ column, tasks: sortTasks(shown.filter((t) => keysOf(t, config.group).includes(column.key)), config.sort) }));
}

/** A position between two neighbours, for a manual drop. Neighbours with equal positions get spread by the caller's order. */
export function positionBetween(before: BoardTask | undefined, after: BoardTask | undefined): number {
  if (before && after) return before.position === after.position ? before.position + 0.5 : (before.position + after.position) / 2;
  if (before) return before.position + 1;
  if (after) return after.position - 1;
  return 0;
}

export const viewTypes = [{ id: "board", label: "Board" }, { id: "list", label: "List" }, { id: "table", label: "Table" }, { id: "timeline", label: "Timeline" }, { id: "calendar", label: "Calendar" }] as const;
export type ViewType = (typeof viewTypes)[number]["id"];
export type { BoardView };
