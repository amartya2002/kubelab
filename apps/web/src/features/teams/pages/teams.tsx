import { GitBranch, Search, Plus, Users } from "lucide-react";
import * as React from "react";
import { MultiSelect } from "@ui/ui/multi-select";
import { Button } from "@ui/ui/button";
import { EmptyState } from "@ui/ui/empty-state";
import { Input } from "@ui/ui/input";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { Textarea } from "@ui/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@ui/ui/toggle-group";
import { Background, Controls, Handle, MiniMap, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { TeamDetail, TeamListItem } from "@/shared/api/types";
import { EmployeeChip } from "@/shared/components/employee";
import { FormDialog } from "@/shared/components/form-dialog";
import { Labeled } from "@/shared/components/labeled";
import { ConfirmDialog } from "@/shared/patterns/confirm-dialog";
import { ErrorNotice, Loading, useDebounced } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";
import { TeamTree, teamColor, type TeamRow } from "../components/team-tree";
import { MoveTeamDialog } from "../components/move-team-dialog";

/** Create or edit a team, its members and the projects it works on. */
function TeamDialog({ open, onOpenChange, team, parentId, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; team?: TeamListItem; parentId?: string; onSaved: () => void }) {
  const { api } = useWorkspace();
  const employees = useWorkspaceRead(["employees", "options"], (a) => a.employees(), { enabled: open });
  const projects = useWorkspaceRead(["projects", "options"], (a) => a.projects({ limit: 200 }), { enabled: open });
  const detail = useWorkspaceRead(["team", team?.id], (a) => a.team(team!.id), { enabled: open && !!team });
  const [form, setForm] = React.useState({ name: "", description: "", responsibilities: "", members: [] as string[], projectIds: [] as string[] });
  const loaded = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!open) { loaded.current = null; return; }
    if (!team) { if (loaded.current !== "new") { loaded.current = "new"; setForm({ name: "", description: "", responsibilities: "", members: [], projectIds: [] }); } return; }
    const d: TeamDetail | undefined = detail.data;
    if (d && loaded.current !== team.id) { loaded.current = team.id; setForm({ name: d.team.name, description: d.team.description, responsibilities: d.team.responsibilities, members: d.members.map((m) => m.id), projectIds: d.projects.map((p) => p.id) }); }
  }, [open, team, detail.data]);
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={team ? "Edit team" : "New team"} submitLabel={team ? "Save team" : "Create team"} wide
      onSubmit={async () => {
        const body = { name: form.name, description: form.description, responsibilities: form.responsibilities, ...(team ? {} : { parentId: parentId ?? null }) };
        const saved = team ? await api.updateTeam(team.id, body) : await api.createTeam(body);
        await api.setTeamMembers(saved.id, form.members);
        await api.setTeamProjects(saved.id, form.projectIds);
        onSaved();
      }}>
      {(errors) => (
        <>
          <Labeled label="Name" htmlFor="tm-name" error={errors.name}><Input id="tm-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Labeled>
          <Labeled label="Description" htmlFor="tm-desc" error={errors.description}><Input id="tm-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Labeled>
          <Labeled label="Responsibilities" htmlFor="tm-resp" error={errors.responsibilities} hint="What this team owns."><Textarea id="tm-resp" rows={2} value={form.responsibilities} onChange={(e) => setForm({ ...form, responsibilities: e.target.value })} /></Labeled>
          <Labeled label="Members"><MultiSelect aria-label="Members" placeholder="No members" value={form.members} onChange={(members) => setForm({ ...form, members })} options={(employees.data?.items ?? []).map((e) => ({ value: e.id, label: `${e.name} · ${e.role}` }))} /></Labeled>
          <Labeled label="Projects"><MultiSelect aria-label="Projects" placeholder="No projects" value={form.projectIds} onChange={(projectIds) => setForm({ ...form, projectIds })} options={(projects.data?.items ?? []).filter((p) => !p.archivedAt).map((p) => ({ value: p.id, label: p.name }))} /></Labeled>
        </>
      )}
    </FormDialog>
  );
}

function flattenTeams(teams: TeamListItem[], expanded: Set<string>, filter: string): TeamRow[] {
  const children = new Map<string | null, TeamListItem[]>();
  teams.forEach((team) => { const key = team.parentId ?? null; children.set(key, [...(children.get(key) ?? []), team]); });
  const matching = new Set(teams.filter((team) => `${team.name} ${team.description} ${team.responsibilities}`.toLowerCase().includes(filter)).map((team) => team.id));
  const keep = new Set(matching);
  matching.forEach((id) => { let parent = teams.find((team) => team.id === id)?.parentId; while (parent) { keep.add(parent); parent = teams.find((team) => team.id === parent)?.parentId; } });
  const rows: TeamRow[] = [];
  const visit = (parentId: string | null, level: number) => { (children.get(parentId) ?? []).forEach((team) => { if (filter && !keep.has(team.id)) return; const hasChildren = (children.get(team.id) ?? []).length > 0; rows.push({ team, level, hasChildren, expanded: expanded.has(team.id) || !!filter }); if (hasChildren && (expanded.has(team.id) || !!filter)) visit(team.id, level + 1); }); };
  visit(null, 0);
  return rows;
}

type OrgNodeData = { team: TeamListItem; members: TeamDetail["members"] };

function OrgTeamNode({ data }: NodeProps<Node<OrgNodeData>>) {
  return (
    <article className="relative w-[280px] rounded-xl border border-border bg-card p-3 shadow-sm">
      <Handle type="target" position={Position.Top} className="!size-2 !border-0 !bg-brand" />
      <Handle type="source" position={Position.Bottom} className="!size-2 !border-0 !bg-brand" />
      <div className="flex items-start gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg" style={{ background: `${teamColor(data.team.name)}18`, color: teamColor(data.team.name) }}><Users className="size-4" /></span>
        <div className="min-w-0 flex-1"><h3 className="truncate text-sm font-semibold">{data.team.name}</h3><p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{data.team.description || "No description"}</p></div>
        <span className="shrink-0 text-[11px] text-muted-foreground">{data.team.memberCount}</span>
      </div>
      {data.members.length > 0 ? <div className="mt-3 grid gap-1.5 border-t border-border/60 pt-2.5">{data.members.map((member) => <EmployeeChip key={member.id} employee={member} status />)}</div> : <p className="mt-3 border-t border-border/60 pt-2.5 text-xs text-muted-foreground">No employees assigned</p>}
    </article>
  );
}

const orgNodeTypes = { team: OrgTeamNode };

function OrgChart({ teams }: { teams: TeamListItem[] }) {
  const { api } = useWorkspace();
  const details = useWorkspaceRead(["team", "org-chart", teams.map((team) => team.id).join(",")], async () => {
    const values = await Promise.all(teams.map((team) => api.team(team.id)));
    return new Map(values.map((detail) => [detail.team.id, detail]));
  });
  if (details.loading && !details.data) return <Loading shape="cards" />;
  if (!details.data) return <ErrorNotice error={details.error} onRetry={details.reload} />;
  const chartDetails = details.data;
  const children = new Map<string | null, TeamListItem[]>();
  teams.forEach((team) => { const key = team.parentId ?? null; children.set(key, [...(children.get(key) ?? []), team]); });
  const nodes: Node<OrgNodeData>[] = [];
  const edges: Edge[] = [];
  let leaf = 0;
  const visit = (team: TeamListItem, depth: number): { x: number; id: string } => {
    const childPositions = (children.get(team.id) ?? []).map((child) => visit(child, depth + 1));
    const x = childPositions.length ? childPositions.reduce((sum, position) => sum + position.x, 0) / childPositions.length : leaf++;
    nodes.push({ id: team.id, type: "team", position: { x: x * 320, y: depth * 250 }, data: { team, members: chartDetails.get(team.id)?.members ?? [] } });
    childPositions.forEach((child) => edges.push({ id: `${team.id}-${child.id}`, source: team.id, target: child.id, type: "smoothstep" }));
    return { x, id: team.id };
  };
  (children.get(null) ?? []).forEach((team) => visit(team, 0));
  return <section className="h-[min(700px,calc(100dvh-15rem))] min-h-[520px] overflow-hidden rounded-xl border-hair bg-sunken" aria-label="Organization chart"><ReactFlow nodes={nodes} edges={edges} nodeTypes={orgNodeTypes} fitView fitViewOptions={{ padding: 0.2 }} minZoom={0.35} maxZoom={1.5} nodesDraggable nodesConnectable={false} panOnScroll zoomOnScroll><Background gap={24} size={1} /><Controls showInteractive={false} /><MiniMap pannable zoomable nodeColor="var(--brand)" /></ReactFlow></section>;
}

export function TeamsPage() {
  const { api } = useWorkspace();
  const teams = useWorkspaceRead(["teams"], (a) => a.teams());
  const [dialog, setDialog] = React.useState<{ team?: TeamListItem; parentId?: string } | null>(null);
  const [query, setQuery] = React.useState("");
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set());
  const [deleting, setDeleting] = React.useState<TeamListItem | null>(null);
  const [moving, setMoving] = React.useState<TeamListItem | null>(null);
  const [view, setView] = React.useState<"list" | "org">("list");
  const search = useDebounced(query, 200).trim().toLowerCase();
  React.useEffect(() => {
    if (!teams.data) return;
    const items = teams.data.items;
    const parents = new Set(items.filter((team) => items.some((child) => child.parentId === team.id)).map((team) => team.id));
    setExpanded(parents);
  }, [teams.data]);
  if (teams.loading && !teams.data) return <Loading shape="cards" page />;
  if (!teams.data) return <ErrorNotice error={teams.error} onRetry={teams.reload} />;
  const items = teams.data.items;
  const rows = flattenTeams(items, expanded, search);
  const roots = items.filter((team) => !team.parentId).length;
  return (
    <PageContainer>
      <PageHeader title="Teams" description={`${items.length} ${items.length === 1 ? "team" : "teams"} across your workspace · ${roots} top-level`} actions={<Button onClick={() => setDialog({})}><Plus /> New team</Button>} />
      {items.length === 0 ? <EmptyState icon={<Users />} title="No teams yet" description="Create a team, add employees and assign it to projects." action={<Button onClick={() => setDialog({})}><Plus /> New team</Button>} /> : (
        <><div className="flex flex-wrap items-center gap-2"><div className="relative max-w-sm flex-1"><Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" /><Input aria-label="Search teams" placeholder="Search teams" className="pl-8" value={query} onChange={(e) => setQuery(e.target.value)} /></div><ToggleGroup value={[view]} onValueChange={(value) => value[0] && setView(value[0] as typeof view)} aria-label="Team view"><ToggleGroupItem value="list"><Users /> List</ToggleGroupItem><ToggleGroupItem value="org"><GitBranch /> Org chart</ToggleGroupItem></ToggleGroup></div>{view === "org" ? <OrgChart teams={items} /> : rows.length === 0 ? <EmptyState icon={<Search />} title="No matching teams" description="Try a different search." /> : <section className="overflow-hidden rounded-xl border-hair bg-card" aria-label="Team hierarchy"><TeamTree rows={rows} onToggle={(id) => setExpanded((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; })} onEdit={(team) => setDialog({ team })} onMove={setMoving} onNewChild={(team) => setDialog({ parentId: team.id })} onDelete={setDeleting} /></section>}</>
      )}
      <TeamDialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)} team={dialog?.team} parentId={dialog?.parentId} onSaved={() => { setDialog(null); teams.reload(); }} />
      {moving && <MoveTeamDialog team={moving} teams={items} onClose={() => setMoving(null)} onMoved={() => { setMoving(null); teams.reload(); }} />}
      {deleting && <ConfirmDialog open onOpenChange={(open) => !open && setDeleting(null)} destructive title={`Delete “${deleting.name}”?`} confirmLabel="Delete team" description="Move or delete subteams first. Members, projects, and conversations stay in the workspace." onConfirm={async () => { await api.deleteTeam(deleting.id); setDeleting(null); teams.reload(); }} />}
    </PageContainer>
  );
}
