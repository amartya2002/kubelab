import { Archive, MessagesSquare, Plus, RotateCcw, Search, UserRound } from "lucide-react";
import * as React from "react";
import { navigate, useLocation } from "@ui/lib/router";
import { Badge } from "@ui/ui/badge";
import { Button } from "@ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@ui/ui/dialog";
import { EmptyState } from "@ui/ui/empty-state";
import { Input } from "@ui/ui/input";
import { MultiSelect } from "@ui/ui/multi-select";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { Switch } from "@ui/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@ui/ui/tabs";
import { Textarea } from "@ui/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@ui/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@ui/ui/toggle-group";
import type { Employee } from "@/shared/api/types";
import { ExecutionStatusBadge, TaskStatusBadge } from "@/shared/components/badges";
import { EmployeeAvatar } from "@/shared/components/employee";
import { FormDialog } from "@/shared/components/form-dialog";
import { Labeled } from "@/shared/components/labeled";
import { employeeStatus, label, relativeTime } from "@/shared/lib/format";
import { ErrorNotice, Loading, useAction } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";
import { AnimatedSelectionList } from "@ui/lib/animated-selection";

const palette = ["#6366f1", "#10b981", "#f59e0b", "#ec4899", "#0ea5e9", "#a855f7", "#ef4444", "#14b8a6"];

export const StatusBadge = ({ status }: { status: string }) => {
  const s = employeeStatus(status);
  return <Badge variant={s.tone} title={s.hint}>{s.label}</Badge>;
};

/** Creating or editing who an employee is: a name, a role, a short description. Providers are chosen per project or conversation. */
function EmployeeDialog({ open, onOpenChange, employee, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; employee?: Employee; onSaved: () => void }) {
  const { api } = useWorkspace();
  const [form, setForm] = React.useState({ name: "", role: "", bio: "", avatarColor: palette[0]! });
  React.useEffect(() => {
    if (open) setForm(employee ? { name: employee.name, role: employee.role, bio: employee.bio, avatarColor: employee.avatarColor } : { name: "", role: "", bio: "", avatarColor: palette[Math.floor(Math.random() * palette.length)]! });
  }, [open, employee]);
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={employee ? `Edit ${employee.name}` : "New employee"} description={employee ? undefined : "Employees are people on your team. You choose which AI tool they use later, per project or conversation."} submitLabel={employee ? "Save" : "Create employee"} wide
      onSubmit={async () => { if (employee) await api.updateEmployee(employee.id, form); else await api.createEmployee(form); onSaved(); }}>
      {(errors) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Labeled label="Name" htmlFor="e-name" error={errors.name}><Input id="e-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Labeled>
            <Labeled label="Role" htmlFor="e-role" error={errors.role}><Input id="e-role" required placeholder="Backend Engineer" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} /></Labeled>
          </div>
          <Labeled label="About" htmlFor="e-bio" error={errors.bio}><Textarea id="e-bio" rows={3} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} /></Labeled>
          <Labeled label="Avatar color"><div className="flex gap-1.5" role="radiogroup" aria-label="Avatar color">{palette.map((c) => <button key={c} type="button" role="radio" aria-checked={form.avatarColor === c} aria-label={c} onClick={() => setForm({ ...form, avatarColor: c })} className="size-6 rounded-full ring-offset-2 ring-offset-popover aria-checked:ring-2 aria-checked:ring-foreground" style={{ background: c }} />)}</div></Labeled>
        </>
      )}
    </FormDialog>
  );
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="grid gap-2"><h3 className="label-caps">{title}</h3>{children}</section>;
const Muted = ({ children }: { children: React.ReactNode }) => <p className="text-[13px] text-muted-foreground">{children}</p>;

function EmployeeModal({ employeeId, onClose, onChanged }: { employeeId: string | null; onClose: () => void; onChanged: () => void }) {
  const { api, id } = useWorkspace();
  const enabled = !!employeeId;
  const detail = useWorkspaceRead(["employee", employeeId], (a) => a.employee(employeeId!), { enabled });
  const overview = useWorkspaceRead(["employee", "overview", employeeId], (a) => a.employeeOverview(employeeId!), { enabled });
  const teams = useWorkspaceRead(["teams"], (a) => a.teams(), { enabled });
  const projects = useWorkspaceRead(["projects", "options"], (a) => a.projects({ limit: 200 }), { enabled });
  const activity = useWorkspaceRead(["activity", "employee", employeeId], (a) => a.activity({ employeeId: employeeId!, limit: 25 }), { enabled });
  const [editing, setEditing] = React.useState(false);
  const [settings, setSettings] = React.useState({ responsibilities: "", instructions: "", canEditFiles: true });
  const { run } = useAction();
  const d = detail.data;
  React.useEffect(() => { if (d) setSettings({ responsibilities: d.employee.responsibilities, instructions: d.employee.instructions, canEditFiles: d.employee.canEditFiles }); }, [d?.employee.id, d?.employee.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const reload = () => { detail.reload(); overview.reload(); onChanged(); };
  const assign = (body: { teamIds?: string[]; projectIds?: string[] }) => run(async () => { await api.assignEmployee(employeeId!, { teamIds: d!.teams.map((t) => t.id), projectIds: d!.projects.map((p) => p.id), ...body }); reload(); }, "Saved", "assign");
  const goto = (path: string) => { onClose(); navigate(`/w/${id}/${path}`); };
  const e = d?.employee;
  const dirty = !!e && (settings.responsibilities !== e.responsibilities || settings.instructions !== e.instructions || settings.canEditFiles !== e.canEditFiles);
  return (
    <Dialog open={enabled} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex h-[min(44rem,calc(100dvh-2rem))] flex-col gap-0 p-0 sm:max-w-3xl" data-testid="employee-modal">
        <DialogHeader className="flex-row items-center gap-4 border-b border-border px-6 py-5 pr-14">
          {e ? <EmployeeAvatar employee={e} status size="lg" /> : null}
          <div className="min-w-0 flex-1">
            <DialogTitle className="truncate text-base">{e?.name ?? "Employee"}</DialogTitle>
            <DialogDescription className="truncate">{e?.role ?? "Loading"}</DialogDescription>
          </div>
          {e && <StatusBadge status={e.status} />}
        </DialogHeader>
        {detail.loading && !d ? <div className="p-6"><Loading shape="detail" /></div> : !d || !e ? <div className="p-6"><ErrorNotice error={detail.error} onRetry={detail.reload} /></div> : (
          <Tabs defaultValue="overview" className="min-h-0 flex-1 gap-0">
            <TabsList variant="line" className="w-full shrink-0 border-b border-border px-5">
              {["overview", "work", "conversations", "activity", "settings"].map((t) => <TabsTrigger key={t} value={t}>{label(t)}</TabsTrigger>)}
            </TabsList>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 scrollbar-thin">
              <TabsContent value="overview" className="grid gap-6">
                <Section title="Identity">
                  <div className="flex items-start gap-3"><p className="min-w-0 flex-1 text-[13px] leading-relaxed">{e.bio || <span className="text-muted-foreground">No description yet.</span>}</p><Button size="sm" variant="outline" onClick={() => setEditing(true)}>Edit</Button></div>
                </Section>
                <Section title="Right now">
                  {d.currentTask ? <button type="button" className="text-left text-[13px] font-medium hover:underline" onClick={() => goto(`work?task=${d.currentTask!.id}`)}>{d.currentTask.title}</button> : <Muted>{employeeStatus(e.status).hint}.</Muted>}
                </Section>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Labeled label="Teams"><MultiSelect aria-label="Teams" placeholder="No teams" value={d.teams.map((t) => t.id)} onChange={(teamIds) => void assign({ teamIds })} options={(teams.data?.items ?? []).map((t) => ({ value: t.id, label: t.name }))} /></Labeled>
                  <Labeled label="Projects" hint="Directly assigned, plus those through teams."><MultiSelect aria-label="Projects" placeholder="No projects" value={d.projects.map((p) => p.id)} onChange={(projectIds) => void assign({ projectIds })} options={(projects.data?.items ?? []).filter((p) => !p.archivedAt).map((p) => ({ value: p.id, label: p.name }))} /></Labeled>
                </div>
              </TabsContent>
              <TabsContent value="work" className="grid gap-3">
                {!overview.data ? <Loading shape="rows" /> : overview.data.tasks.length === 0 ? <Muted>No tasks assigned.</Muted> : (
                  <ul className="divide-y divide-border/60 rounded-lg border-hair">{overview.data.tasks.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 px-3 py-2.5"><button type="button" className="min-w-0 flex-1 truncate text-left text-[13px] hover:underline" onClick={() => goto(`work?task=${t.id}`)}>{t.title}</button><span className="hidden text-xs text-muted-foreground sm:inline">{t.projectName}</span><TaskStatusBadge status={t.status} /></li>
                  ))}</ul>
                )}
              </TabsContent>
              <TabsContent value="conversations" className="grid gap-3">
                {!overview.data ? <Loading shape="rows" /> : overview.data.conversations.length === 0 ? <Muted>Not part of any conversation yet.</Muted> : (
                  <ul className="divide-y divide-border/60 rounded-lg border-hair">{overview.data.conversations.map((c) => (
                    <li key={c.id}><button type="button" className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-muted/50" onClick={() => goto(`conversations/${c.id}`)}><MessagesSquare className="size-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 truncate text-[13px]">{c.title}</span><span className="text-xs text-muted-foreground">{c.projectName || "General"}</span><span className="text-xs text-muted-foreground">{relativeTime(c.lastMessageAt)}</span></button></li>
                  ))}</ul>
                )}
              </TabsContent>
              <TabsContent value="activity" className="grid gap-6">
                <Section title="Recent runs">
                  {!overview.data || overview.data.executions.length === 0 ? <Muted>No work yet.</Muted> : <ul className="divide-y divide-border/60 rounded-lg border-hair">{overview.data.executions.map((x) => <li key={x.id} className="flex items-center gap-2 px-3 py-2"><button type="button" className="min-w-0 flex-1 truncate text-left text-[13px] hover:underline" onClick={() => goto(`conversations/${x.conversationId}`)}>{x.summary || x.prompt}</button><span className="text-xs text-muted-foreground">{relativeTime(x.createdAt)}</span><ExecutionStatusBadge status={x.status} /></li>)}</ul>}
                </Section>
                <Section title="Events">
                  {(activity.data?.items.length ?? 0) === 0 ? <Muted>No activity yet.</Muted> : <ul className="grid gap-2">{activity.data!.items.map((ev) => <li key={ev.id} className="flex gap-3 text-[13px]"><span className="min-w-0 flex-1">{ev.summary}</span><span className="shrink-0 text-xs text-muted-foreground">{relativeTime(ev.createdAt)}</span></li>)}</ul>}
                </Section>
              </TabsContent>
              <TabsContent value="settings" className="grid gap-5">
                <Labeled label="Responsibilities" hint="What this person owns. Shared with the AI tool when they work."><Textarea aria-label="Responsibilities" rows={3} value={settings.responsibilities} onChange={(ev) => setSettings({ ...settings, responsibilities: ev.target.value })} /></Labeled>
                <Labeled label="Standing instructions" hint="How they should work, for example “Prefer small, well-tested changes.”"><Textarea aria-label="Standing instructions" rows={4} value={settings.instructions} onChange={(ev) => setSettings({ ...settings, instructions: ev.target.value })} /></Labeled>
                <div className="flex items-center gap-3 rounded-lg border-hair p-3"><div className="min-w-0 flex-1"><div className="text-[13px] font-medium">Allowed to change files</div><div className="text-xs text-muted-foreground">Turn off to let them advise and read only.</div></div><Switch aria-label="Allowed to change files" checked={settings.canEditFiles} onCheckedChange={(v) => setSettings({ ...settings, canEditFiles: v })} /></div>
                <div className="flex items-center gap-3 rounded-lg border-hair p-3"><div className="min-w-0 flex-1"><div className="text-[13px] font-medium">Available for work</div><div className="text-xs text-muted-foreground">Offline employees are skipped when someone sends a message.</div></div><Switch aria-label="Available for work" disabled={e.status === "working" || e.status === "blocked"} checked={e.status !== "offline"} onCheckedChange={(v) => run(async () => { await api.updateEmployee(e.id, { status: v ? "idle" : "offline" }); reload(); }, v ? "Available" : "Set offline")} /></div>
                <div className="flex justify-end gap-2"><Button variant="outline" disabled={!dirty} onClick={() => setSettings({ responsibilities: e.responsibilities, instructions: e.instructions, canEditFiles: e.canEditFiles })}>Reset</Button><Button disabled={!dirty} onClick={() => run(async () => { await api.updateEmployee(e.id, settings); reload(); }, "Settings saved", "emp-settings")}>Save settings</Button></div>
              </TabsContent>
            </div>
          </Tabs>
        )}
        {e && <EmployeeDialog open={editing} onOpenChange={setEditing} employee={e} onSaved={reload} />}
      </DialogContent>
    </Dialog>
  );
}

export function EmployeesPage() {
  const { api } = useWorkspace();
  const [archived, setArchived] = React.useState(false);
  const list = useWorkspaceRead(["employees", "list", archived], (a) => a.employees({ includeArchived: true }));
  const [creating, setCreating] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const loc = useLocation();
  const [open, setOpen] = React.useState<string | null>(() => new URLSearchParams(loc.search).get("open"));
  const { run } = useAction();
  if (list.loading && !list.data) return <Loading shape="cards" page />;
  if (!list.data) return <ErrorNotice error={list.error} onRetry={list.reload} />;
  const search = query.trim().toLowerCase();
  const items = list.data.items.filter((e) => (archived ? !!e.archivedAt : !e.archivedAt) && (!search || `${e.name} ${e.role} ${e.bio}`.toLowerCase().includes(search)));
  return (
    <PageContainer>
      <PageHeader title="Employees" description={`${list.data.items.filter((e) => !e.archivedAt).length} active employees across your workspace.`} actions={<Button onClick={() => setCreating(true)}><Plus /> New employee</Button>} />
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-sm"><Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" /><Input aria-label="Search employees" placeholder="Search employees" className="pl-8" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
        <ToggleGroup value={[archived ? "archived" : "active"]} onValueChange={(v) => v[0] && setArchived(v[0] === "archived")} aria-label="Show"><ToggleGroupItem value="active">Current</ToggleGroupItem><ToggleGroupItem value="archived">Archived</ToggleGroupItem></ToggleGroup>
      </div>
      {items.length === 0 ? <EmptyState icon={<UserRound />} title={archived ? "No archived employees" : "No employees yet"} description={archived ? "Archived employees are kept here." : "Create your first employee, like Maya the Backend Engineer."} action={!archived ? <Button onClick={() => setCreating(true)}><Plus /> New employee</Button> : undefined} /> : (
        <section className="overflow-hidden rounded-xl border-hair bg-card" aria-label="Employee directory">
          <AnimatedSelectionList active={null}>
          <Table>
            <TableHeader><TableRow className="hover:bg-transparent"><TableHead className="pl-4">Employee</TableHead><TableHead className="hidden sm:table-cell">Role</TableHead><TableHead className="hidden md:table-cell">About</TableHead><TableHead>Status</TableHead><TableHead className="w-12"><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader>
            <TableBody>{items.map((e) => <TableRow key={e.id} className="group cursor-pointer hover:bg-transparent" data-selection-item="" data-active="false" data-testid="employee-card" data-employee={e.name} data-status={e.status} onClick={() => setOpen(e.id)}>
              <TableCell className="py-2.5 pl-4"><div className="flex min-w-0 items-center gap-3"><EmployeeAvatar employee={e} status size="default" /><div className="min-w-0"><div className="truncate text-[13px] font-semibold">{e.name}</div><div className="truncate text-xs text-muted-foreground sm:hidden">{e.role}</div></div></div></TableCell>
              <TableCell className="hidden max-w-48 truncate text-[13px] sm:table-cell">{e.role}</TableCell>
              <TableCell className="hidden max-w-md truncate text-xs text-muted-foreground md:table-cell">{e.bio || "No description"}</TableCell>
              <TableCell><StatusBadge status={e.status} /></TableCell>
              <TableCell className="pr-3 text-right" onClick={(event) => event.stopPropagation()}><Button size="icon-sm" variant="ghost" aria-label={`${e.archivedAt ? "Restore" : "Archive"} ${e.name}`} onClick={() => run(async () => { await api.archiveEmployee(e.id, !e.archivedAt); list.reload(); }, e.archivedAt ? "Restored" : "Archived")}>{e.archivedAt ? <RotateCcw /> : <Archive />}</Button></TableCell>
            </TableRow>)}</TableBody>
          </Table>
          </AnimatedSelectionList>
        </section>
      )}
      <EmployeeDialog open={creating} onOpenChange={setCreating} onSaved={list.reload} />
      <EmployeeModal employeeId={open} onClose={() => setOpen(null)} onChanged={list.reload} />
    </PageContainer>
  );
}
