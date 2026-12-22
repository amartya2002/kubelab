import { FolderKanban, Search } from "lucide-react";
import * as React from "react";
import { navigate } from "@ui/lib/router";
import { EmptyState } from "@ui/ui/empty-state";
import { Input } from "@ui/ui/input";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { ToggleGroup, ToggleGroupItem } from "@ui/ui/toggle-group";
import type { ProjectListItem } from "@/shared/api/types";
import { NewProjectButton, ProjectDialog } from "@/shared/components/project-dialog";
import { ConfirmDialog } from "@/shared/patterns/confirm-dialog";
import { ErrorNotice, Loading, useAction, useDebounced } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";
import { ProjectTable } from "../components/project-table";
import { MoveProjectDialog } from "../components/move-project-dialog";
import { ancestorsOf, buildIndex, expandedForMatches, subtreeIds, visibleRows } from "../lib/tree";

type View = "active" | "archived";
const storeKey = (ws: string) => `relay.projects.expanded.${ws}`;

function loadExpanded(ws: string): Set<string> | null {
  try { const raw = localStorage.getItem(storeKey(ws)); return raw ? new Set(JSON.parse(raw) as string[]) : null; } catch { return null; }
}

export function ProjectsPage() {
  const { id: ws, api } = useWorkspace();
  const [q, setQ] = React.useState("");
  const [status, setStatus] = React.useState<"all" | "active" | "planning" | "paused" | "completed">("all");
  const [view, setView] = React.useState<View>("active");
  const [editing, setEditing] = React.useState<ProjectListItem | null>(null);
  const [moving, setMoving] = React.useState<ProjectListItem | null>(null);
  const [deleting, setDeleting] = React.useState<ProjectListItem | null>(null);
  const [newParent, setNewParent] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState<Set<string> | null>(() => loadExpanded(ws));
  const search = useDebounced(q, 200).trim().toLowerCase();
  const list = useWorkspaceRead(["projects", "tree"], (a) => a.projects({ includeArchived: true, limit: 200 }));
  const { run } = useAction();

  const shown = React.useMemo(() => (list.data?.items ?? []).filter((p) => (view === "archived" ? !!p.archivedAt : !p.archivedAt)), [list.data, view]);
  const index = React.useMemo(() => buildIndex(shown), [shown]);
  // Default: every parent open, so nothing is hidden the first time.
  const allParents = React.useMemo(() => new Set([...index.children.keys()]), [index]);
  const filtering = !!search || status !== "all";
  const matches = React.useMemo(() => (filtering ? new Set(shown.filter((p) => (status === "all" || p.status === status) && (!search || `${p.name} ${p.description}`.toLowerCase().includes(search))).map((p) => p.id)) : null), [shown, search, status, filtering]);
  const keep = React.useMemo(() => {
    if (!matches) return undefined;
    const k = new Set(matches);
    matches.forEach((m) => ancestorsOf(index, m).forEach((a) => k.add(a.id)));
    return k;
  }, [matches, index]);
  const expanded = React.useMemo(() => (matches ? expandedForMatches(index, (p) => matches.has(p.id)) : new Set(saved ?? allParents)), [matches, index, saved, allParents]);
  const rows = React.useMemo(() => visibleRows(index, expanded, keep), [index, expanded, keep]);

  const persist = (next: Set<string>) => { setSaved(next); try { localStorage.setItem(storeKey(ws), JSON.stringify([...next])); } catch { /* storage unavailable */ } };
  const toggle = (pid: string, open?: boolean) => { const next = new Set(expanded); const want = open ?? !next.has(pid); if (want) next.add(pid); else next.delete(pid); persist(next); };
  const archive = (p: ProjectListItem) => run(async () => { await api.archiveProject(p.id, !p.archivedAt); list.reload(); }, p.archivedAt ? `Restored “${p.name}”` : `Archived “${p.name}”`);
  const openProject = (pid: string) => navigate(`/w/${ws}/projects/${pid}`);
  const actions = { onEdit: setEditing, onNewChild: (p: ProjectListItem) => setNewParent(p.id), onMove: setMoving, onArchive: archive, onDelete: setDeleting };

  if (list.error && !list.data) return <ErrorNotice error={list.error} onRetry={list.reload} />;
  const all = list.data?.items ?? [];
  const live = all.filter((p) => !p.archivedAt);
  const subCounts = new Map([...index.children.keys()].map((k) => [k, subtreeIds(index, k).size - 1]));
  const stats = [
    { label: "Active", value: live.filter((p) => p.status === "active").length },
    { label: "Planning", value: live.filter((p) => p.status === "planning").length },
    { label: "Paused", value: live.filter((p) => p.status === "paused").length },
    { label: "Completed", value: live.filter((p) => p.status === "completed").length },
  ];
  return (
    <PageContainer>
      <PageHeader title="Projects" description={`${live.length} ${live.length === 1 ? "project" : "projects"} across your workspace.`} actions={<NewProjectButton />} />
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" />
          <Input aria-label="Search projects" placeholder="Search projects" className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <ToggleGroup value={[status]} onValueChange={(v) => setStatus((v[0] as typeof status) ?? "all")} aria-label="Status">
          <ToggleGroupItem value="all">All</ToggleGroupItem>
          {stats.map((s) => <ToggleGroupItem key={s.label} value={s.label.toLowerCase()}>{s.label} <span className="ml-1 tabular-nums text-muted-foreground">{s.value}</span></ToggleGroupItem>)}
        </ToggleGroup>
        <div className="ml-auto flex items-center gap-1">
          <ToggleGroup value={[view]} onValueChange={(v) => v[0] && setView(v[0] as View)} aria-label="Show">
            <ToggleGroupItem value="active">Current</ToggleGroupItem>
            <ToggleGroupItem value="archived">Archived</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>
      {list.loading && !list.data ? <Loading shape="cards" /> : shown.length === 0 ? (
        <EmptyState icon={<FolderKanban />} title={view === "archived" ? "No archived projects" : "No projects yet"} description="Create a project to organize conversations, tasks, and people." action={view === "active" ? <NewProjectButton /> : undefined} />
      ) : rows.length === 0 ? (
        <EmptyState icon={<Search />} title="No matching projects" description="Try a different search or status." />
      ) : <ProjectTable rows={rows} subCounts={subCounts} actions={actions} onToggle={toggle} onOpen={openProject} />}
      {editing && <ProjectDialog open onOpenChange={(o) => !o && setEditing(null)} project={editing} onSaved={() => list.reload()} />}
      {moving && <MoveProjectDialog project={moving} projects={list.data?.items ?? []} onClose={() => setMoving(null)} onMoved={() => { list.reload(); }} />}
      {deleting && (() => { const subs = subtreeIds(buildIndex(list.data?.items ?? []), deleting.id).size - 1; return (
        <ConfirmDialog open onOpenChange={(o) => !o && setDeleting(null)} destructive title={`Delete “${deleting.name}”?`} confirmLabel="Delete project" requireText={deleting.name}
          description={`This permanently deletes the project${subs > 0 ? `, its ${subs} subproject${subs === 1 ? "" : "s"},` : ""} and all their conversations and tasks. It cannot be undone. Archive instead to keep the data.`}
          onConfirm={async () => { await api.deleteProject(deleting.id); setDeleting(null); list.reload(); navigate(`/w/${ws}/projects`); }} />); })()}
      <ProjectDialog open={!!newParent} onOpenChange={(o) => !o && setNewParent(null)} parentId={newParent ?? undefined} onSaved={() => list.reload()} />
    </PageContainer>
  );
}
