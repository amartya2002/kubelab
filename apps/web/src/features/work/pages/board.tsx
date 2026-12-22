import { Bookmark, CalendarDays, Columns3, GanttChart, List, MoreHorizontal, Plus, Search, Settings, Table2, Tags, X } from "lucide-react";
import * as React from "react";
import { isTypingTarget } from "@/shared/hooks/use-keyboard-shortcuts";
import { toast } from "sonner";
import { navigate, useLocation } from "@ui/lib/router";
import { Button } from "@ui/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@ui/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@ui/ui/dropdown-menu";
import { EmptyState } from "@ui/ui/empty-state";
import { Input } from "@ui/ui/input";
import { MultiSelect } from "@ui/ui/multi-select";
import { describeError } from "@/shared/api/client";
import type { BoardView } from "@/shared/api/types";
import { Choice } from "@/shared/components/choice";
import { TaskBoard } from "@/shared/components/task-board";
import { CalendarView, ListView, TableView, TimelineView } from "@/shared/components/task-views";
import { TaskDialog } from "@/shared/components/task-dialog";
import { TaskSheet } from "@/shared/components/task-sheet";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";
import { activeFilterCount, applyFilters, decorate, defaultConfig, emptyFilters, NO_ONE, parseConfig, sameConfig, viewTypes, type BoardGroup, type BoardSort, type DueFilter, type ViewConfig, type ViewType } from "@/shared/lib/board";
import { label } from "@/shared/lib/format";
import { ConfirmDialog } from "@/shared/patterns/confirm-dialog";
import { ErrorNotice, Loading, useDebounced } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";
import { BoardDialog } from "../components/board-dialog";
import { LabelsDialog } from "../components/labels-dialog";

const ICON: Record<ViewType, React.ReactNode> = { board: <Columns3 />, list: <List />, table: <Table2 />, timeline: <GanttChart />, calendar: <CalendarDays /> };
const STATUSES = ["todo", "in_progress", "blocked", "in_review", "done", "failed", "cancelled"];

/** The config a plain (unsaved) view of this type starts from. Calendar and timeline have no grouping to show. */
const starting = (): ViewConfig => defaultConfig();

/** A board: views as tabs, filters, grouping, sorting, saved views, labels and the task dialog. */
export function BoardPage({ boardId }: { boardId: string }) {
  const { id } = useWorkspace();
  const location = useLocation();
  const taskParam = location.search.get("task");
  const viewParam = location.search.get("view") ?? "board";
  const meta = useWorkspaceRead(["board", boardId], (a) => a.board(boardId));
  const employees = useWorkspaceRead(["employees", "options"], (a) => a.employees({ includeArchived: true }));
  const { api } = useWorkspace();
  const saved = meta.data?.views ?? [];
  const savedView = saved.find((v) => v.id === viewParam);
  const type: ViewType = savedView ? savedView.type : (viewTypes.some((t) => t.id === viewParam) ? (viewParam as ViewType) : "board");
  const base = React.useMemo(() => (savedView ? parseConfig(savedView.config) : starting()), [savedView]);
  const [draft, setDraft] = React.useState<ViewConfig | null>(null);
  const config = draft ?? base;
  React.useEffect(() => setDraft(null), [viewParam]);
  const dirty = draft !== null && !sameConfig(draft, base);
  const patch = (p: Partial<ViewConfig>) => setDraft({ ...config, ...p });
  const setFilters = (f: Partial<ViewConfig["filters"]>) => patch({ filters: { ...config.filters, ...f } });

  const [q, setQ] = React.useState(config.filters.q);
  const typed = useDebounced(q, 200);
  React.useEffect(() => setQ(config.filters.q), [viewParam]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { if (typed !== config.filters.q) setFilters({ q: typed }); }, [typed]); // eslint-disable-line react-hooks/exhaustive-deps

  const [creating, setCreating] = React.useState(false);
  const [labelsOpen, setLabelsOpen] = React.useState(false);
  const [settings, setSettings] = React.useState(false);
  const [removing, setRemoving] = React.useState(false);
  const [naming, setNaming] = React.useState<{ mode: "new" } | { mode: "rename"; view: BoardView } | null>(null);
  const setParams = React.useCallback((changes: Record<string, string | null>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(changes)) { if (v === null) next.delete(k); else next.set(k, v); }
    const text = next.toString();
    navigate(`${window.location.pathname}${text ? `?${text}` : ""}`, { replace: true });
  }, []);

  // Keyboard: C creates a task, / jumps to search. Single keys never fire inside fields or dialogs.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      if (e.key === "c") { e.preventDefault(); setCreating(true); }
      if (e.key === "/") { e.preventDefault(); document.getElementById("board-search")?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const all = React.useMemo(() => decorate(meta.data?.tasks ?? [], meta.data), [meta.data]);
  const visible = React.useMemo(() => applyFilters(all, config.filters, config.showSubtasks), [all, config.filters, config.showSubtasks]);
  useDocumentTitle(meta.data?.board.name);
  if (!meta.data) return meta.error ? <ErrorNotice error={meta.error} onRetry={meta.reload} /> : <Loading shape="board" label="Opening board" />;

  const b = meta.data.board;
  const first = meta.data.projects[0]?.id;
  const several = meta.data.projects.length > 1;
  const people = employees.data?.items ?? [];
  const labels = meta.data.labels.map((l) => ({ id: l.key, name: l.name, color: l.color }));
  const refresh = () => meta.reload();
  const filtered = activeFilterCount(config.filters) > 0;
  const select = (v: string) => { setDraft(null); setParams({ view: v === "board" ? null : v }); };
  const openTask = (tid: string | null) => setParams({ task: tid });
  const shared = { tasks: visible, employees: people, labels, config, onOpen: (t: string) => openTask(t), onChanged: refresh };
  const run = async (fn: () => Promise<unknown>, ok?: string) => { try { await fn(); refresh(); if (ok) toast.success(ok); } catch (e) { toast.error(describeError(e)); } };

  return (
    <div className="flex h-[calc(100dvh-3rem)] min-h-0 flex-col" data-testid="project-board">
      <header className="flex flex-wrap items-center gap-3 px-4 pt-4 pb-2 md:px-6">
        <button type="button" onClick={() => navigate(`/w/${id}/boards`)} className="text-[13px] text-muted-foreground hover:text-foreground">Boards</button>
        <span className="text-muted-foreground/60">/</span>
        <h1 className="text-lg font-semibold tracking-[-0.02em]">{b.name}</h1>
        <span className="text-xs text-muted-foreground">{visible.length === all.length ? `${all.length} task${all.length === 1 ? "" : "s"}` : `${visible.length} of ${all.length}`}</span>
        <span className="ml-auto flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setLabelsOpen(true)}><Tags />Labels</Button>
          <DropdownMenu><DropdownMenuTrigger render={<Button variant="outline" size="sm" aria-label="Board options" />}><Settings />Board</DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onClick={() => setSettings(true)}>Settings</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem className="text-destructive" onClick={() => setRemoving(true)}>Delete board</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
          <Button size="sm" disabled={!first} onClick={() => setCreating(true)}><Plus />New task <kbd className="ml-1 rounded bg-black/10 px-1 text-[10px]">C</kbd></Button>
        </span>
      </header>

      <nav aria-label="Views" className="flex items-center gap-1 overflow-x-auto px-4 md:px-6">
        {viewTypes.map((t) => <button key={t.id} type="button" aria-current={!savedView && type === t.id ? "page" : undefined} onClick={() => select(t.id)} className={`flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[13px] [&_svg]:size-3.5 ${!savedView && type === t.id ? "bg-accent font-medium" : "text-muted-foreground hover:bg-accent/60"}`}>{ICON[t.id]}{t.label}</button>)}
        {saved.length > 0 && <span className="mx-1 h-4 w-px bg-border" aria-hidden />}
        {saved.map((v) => (
          <span key={v.id} className={`flex h-8 shrink-0 items-center rounded-md text-[13px] ${savedView?.id === v.id ? "bg-accent font-medium" : "text-muted-foreground hover:bg-accent/60"}`}>
            <button type="button" aria-current={savedView?.id === v.id ? "page" : undefined} onClick={() => select(v.id)} className="flex h-8 items-center gap-1.5 pr-1 pl-2.5 [&_svg]:size-3.5"><Bookmark />{v.name}</button>
            <DropdownMenu><DropdownMenuTrigger render={<button type="button" aria-label={`Options for ${v.name}`} className="grid size-6 place-items-center rounded hover:bg-accent" />}><MoreHorizontal className="size-3.5" /></DropdownMenuTrigger>
              <DropdownMenuContent align="start"><DropdownMenuItem onClick={() => setNaming({ mode: "rename", view: v })}>Rename</DropdownMenuItem><DropdownMenuItem onClick={() => void run(() => api.updateView(v.id, { shared: !v.shared }))}>{v.shared ? "Make private" : "Share with everyone"}</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem className="text-destructive" onClick={() => void run(async () => { await api.deleteView(v.id); if (savedView?.id === v.id) setParams({ view: null }); })}>Delete view</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
          </span>
        ))}
      </nav>

      <div className="flex flex-wrap items-center gap-2 px-4 py-3 md:px-6" role="toolbar" aria-label="Filters">
        <div className="relative w-48"><Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" /><Input id="board-search" aria-label="Search tasks" placeholder="Search tasks" className="h-8 pl-8" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <MultiSelect aria-label="Status" className="h-8 w-32" placeholder="Status" allLabel="Status" value={config.filters.status} onChange={(v) => setFilters({ status: v })} options={STATUSES.map((s) => ({ value: s, label: label(s) }))} />
        <MultiSelect aria-label="Priority" className="h-8 w-32" placeholder="Priority" allLabel="Priority" value={config.filters.priority} onChange={(v) => setFilters({ priority: v })} options={["urgent", "high", "medium", "low"].map((s) => ({ value: s, label: label(s) }))} />
        <MultiSelect aria-label="Assignee" className="h-8 w-32" placeholder="Assignee" allLabel="Assignee" value={config.filters.assignee} onChange={(v) => setFilters({ assignee: v })} options={[{ value: NO_ONE, label: "Unassigned" }, ...people.filter((e) => !e.archivedAt).map((e) => ({ value: e.id, label: e.name }))]} />
        {labels.length > 0 && <MultiSelect aria-label="Label" className="h-8 w-28" placeholder="Label" allLabel="Label" value={config.filters.label} onChange={(v) => setFilters({ label: v })} options={labels.map((l) => ({ value: l.id, label: l.name }))} />}
        <Choice size="sm" aria-label="Due date" className="w-32" value={config.filters.due || "any"} onChange={(v) => setFilters({ due: (v === "any" ? "" : v) as DueFilter })} options={[{ value: "any", label: "Any due date" }, { value: "overdue", label: "Overdue" }, { value: "today", label: "Due today" }, { value: "week", label: "Next 7 days" }, { value: "none", label: "No due date" }]} />
        {(type === "board" || type === "list") && <Choice size="sm" aria-label="Group by" className="w-36" value={config.group} onChange={(v) => patch({ group: v as BoardGroup })} options={[{ value: "status", label: "Group: Status" }, { value: "priority", label: "Group: Priority" }, { value: "assignee", label: "Group: Assignee" }, { value: "label", label: "Group: Label" }]} />}
        {type !== "calendar" && type !== "timeline" && <Choice size="sm" aria-label="Sort by" className="w-36" value={config.sort} onChange={(v) => patch({ sort: v as BoardSort })} options={[{ value: "manual", label: "Sort: Manual" }, { value: "priority", label: "Sort: Priority" }, { value: "due", label: "Sort: Due date" }, { value: "created", label: "Sort: Newest" }, { value: "title", label: "Sort: Title" }]} />}
        <label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" checked={config.showSubtasks} onChange={(e) => patch({ showSubtasks: e.target.checked })} />Sub-tasks</label>
        {filtered && <Button variant="ghost" size="sm" onClick={() => { setQ(""); patch({ filters: emptyFilters() }); }}><X />Clear</Button>}
        {(dirty || (!savedView && (filtered || !sameConfig(config, starting())))) && (
          <span className="ml-auto flex items-center gap-2">
            {dirty && savedView && <><Button variant="ghost" size="sm" onClick={() => setDraft(null)}>Reset</Button><Button variant="outline" size="sm" onClick={() => void run(async () => { await api.updateView(savedView.id, { config: draft }); setDraft(null); }, "View updated")}>Update view</Button></>}
            <Button variant="outline" size="sm" onClick={() => setNaming({ mode: "new" })}><Bookmark />Save as view</Button>
          </span>
        )}
      </div>

      <div className="relative min-h-0 flex-1 overflow-auto px-4 pb-4 md:px-6" aria-busy={meta.loading}>
        {all.length === 0 ? (
          <EmptyState title="No tasks on this board yet" description="Add the first task to get started. Press C anywhere on the board." action={<Button onClick={() => setCreating(true)}><Plus />New task</Button>} />
        ) : visible.length === 0 && type !== "board" ? (
          <EmptyState title="No tasks match these filters" description="Try removing a filter." action={<Button variant="outline" onClick={() => { setQ(""); patch({ filters: emptyFilters() }); }}>Clear filters</Button>} />
        ) : type === "board" ? <TaskBoard {...shared} projectId={first} showProject={several} />
          : type === "list" ? <ListView {...shared} />
          : type === "table" ? <TableView {...shared} />
          : type === "timeline" ? <TimelineView {...shared} />
          : <CalendarView {...shared} />}
      </div>

      <TaskSheet taskId={taskParam} onClose={() => { openTask(null); refresh(); }} onOpenTask={(t) => openTask(t)} />
      <TaskDialog open={creating} onOpenChange={setCreating} projectId={several ? undefined : first} onSaved={refresh} />
      <LabelsDialog open={labelsOpen} onOpenChange={setLabelsOpen} boardId={b.id} labels={labels} onChanged={refresh} />
      <BoardDialog open={settings} onOpenChange={setSettings} board={b} onSaved={refresh} />
      <ConfirmDialog open={removing} onOpenChange={setRemoving} title="Delete this board?" description="Only the board and its saved views are removed. Projects and tasks stay." confirmLabel="Delete board" destructive onConfirm={async () => { try { await api.deleteBoard(b.id); navigate(`/w/${id}/boards`); } catch (e) { toast.error(describeError(e)); } }} />
      <NameDialog naming={naming} onClose={() => setNaming(null)} onSubmit={(name) => {
        if (!naming) return;
        if (naming.mode === "rename") void run(() => api.updateView(naming.view.id, { name }));
        else void run(async () => { const v = await api.createView(b.id, { name, type, config, shared: true }); setDraft(null); setParams({ view: v.id }); });
      }} />
    </div>
  );
}

function NameDialog({ naming, onClose, onSubmit }: { naming: { mode: "new" } | { mode: "rename"; view: BoardView } | null; onClose: () => void; onSubmit: (name: string) => void }) {
  const [name, setName] = React.useState("");
  React.useEffect(() => { if (naming) setName(naming.mode === "rename" ? naming.view.name : ""); }, [naming]);
  return (
    <Dialog open={!!naming} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>{naming?.mode === "rename" ? "Rename view" : "Save as a view"}</DialogTitle></DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) { onSubmit(name.trim()); onClose(); } }}><Input autoFocus aria-label="View name" placeholder="View name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></form>
        <DialogFooter><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!name.trim()} onClick={() => { onSubmit(name.trim()); onClose(); }}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
