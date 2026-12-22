import { Archive, Columns3, MessagesSquare, Pencil, Plus, RotateCcw, Trash2, Users } from "lucide-react";
import * as React from "react";
import { navigate, useLocation } from "@ui/lib/router";
import { Button } from "@ui/ui/button";
import { DescriptionItem, DescriptionList } from "@ui/ui/description-list";
import { EmptyState } from "@ui/ui/empty-state";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { Panel } from "@ui/ui/panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@ui/ui/tabs";
import { AnimatedSelectionList } from "@ui/lib/animated-selection";
import { ActivityFeed } from "@/shared/components/activity-feed";
import { PriorityBadge, ProgressBar, ProjectStatusBadge, TaskStatusBadge } from "@/shared/components/badges";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { EmployeeAvatar } from "@/shared/components/employee";
import { NewConversationDialog } from "@/shared/components/new-conversation-dialog";
import { ProjectDialog } from "@/shared/components/project-dialog";
import { TaskDialog } from "@/shared/components/task-dialog";
import { TaskSheet } from "@/shared/components/task-sheet";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";
import { relativeTime, shortDate, plural } from "@/shared/lib/format";
import { ErrorNotice, Loading } from "@/shared/lib/ui";
import { useRead } from "@/shared/lib/query";
import * as relay from "@/shared/api/relay";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";
import { AssignDialog } from "../components/assign-dialog";
import { employeeStatus } from "@/shared/lib/format";
import { OpenInEditor } from "../components/open-in-editor";
import { ancestorsOf, buildIndex } from "../lib/tree";

const TABS = ["overview", "conversations", "tasks", "team", "activity", "settings"] as const;
type Tab = (typeof TABS)[number];

export function ProjectDetailPage({ projectId }: { projectId: string }) {
  const { id, api } = useWorkspace();
  const location = useLocation();
  const tab: Tab = (TABS as readonly string[]).includes(location.search.get("tab") ?? "") ? (location.search.get("tab") as Tab) : "overview";
  const setTab = (next: string) => navigate(`/w/${id}/projects/${projectId}${next === "overview" ? "" : `?tab=${next}`}`, { replace: true });
  const detail = useWorkspaceRead(["project", projectId], (a) => a.project(projectId));
  const settings = useRead(["app-settings"], () => relay.app.settings());
  const conversations = useWorkspaceRead(["conversations", "project", projectId], (a) => a.conversations({ projectId, limit: 100 }));
  const tasks = useWorkspaceRead(["tasks", "project", projectId], (a) => a.tasks({ projectId, limit: 200 }));
  const activity = useWorkspaceRead(["activity", "project", projectId], (a) => a.activity({ projectId, limit: 50 }));
  const [editing, setEditing] = React.useState(false);
  const [creatingChild, setCreatingChild] = React.useState(false);
  const [assigning, setAssigning] = React.useState(false);
  const [newConversation, setNewConversation] = React.useState(false);
  const [newTask, setNewTask] = React.useState(false);
  const [openTask, setOpenTask] = React.useState<string | null>(null);
  const d = detail.data;
  const children = useWorkspaceRead(["projects", "children", projectId], (a) => a.projects({ limit: 200 }));
  useDocumentTitle(d?.project.name);
  if (detail.loading && !d) return <Loading shape="detail" page />;
  if (!d) return <ErrorNotice error={detail.error} onRetry={detail.reload} />;
  const p = d.project;
  const trail = ancestorsOf(buildIndex(children.data?.items ?? []), p.id);
  const refresh = () => { detail.reload(); conversations.reload(); tasks.reload(); };
  return (
    <PageContainer>
      <PageHeader
        breadcrumb={[{ label: "Projects", href: `/w/${id}/projects` }, ...trail.map((a) => ({ label: a.name, href: `/w/${id}/projects/${a.id}` })), { label: p.name }]}
        title={p.name}
        description={p.description || undefined}
        meta={<><ProjectStatusBadge status={p.status} />{p.archivedAt && <span className="text-xs text-muted-foreground">Archived</span>}</>}
        actions={<><Button variant="outline" onClick={() => navigate(`/w/${id}/boards?project=${projectId}`)}><Columns3 /> Create board</Button>{p.directory && <OpenInEditor projectId={p.id} hasDirectory defaultEditor={settings.data?.defaultEditor} />}<Button onClick={() => setNewConversation(true)}><Plus /> New conversation</Button></>}
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList variant="line">
          {TABS.map((t) => <TabsTrigger key={t} value={t} className="capitalize">{t}</TabsTrigger>)}
        </TabsList>

        <TabsContent value="overview" className="mt-4 grid gap-6">
          <div className="grid gap-6 lg:grid-cols-3">
            <Panel title="Progress" className="lg:col-span-2"><div className="p-4"><ProgressBar done={d.stats.taskDone} total={d.stats.taskTotal} /></div></Panel>
            <Panel title="Details">
              <div className="p-4"><DescriptionList>
                <DescriptionItem label="Status"><ProjectStatusBadge status={p.status} /></DescriptionItem>
                {p.directory && <DescriptionItem label="Folder"><code className="break-all font-mono text-xs">{p.directory}</code></DescriptionItem>}
                {p.kind && <DescriptionItem label="Kind"><span className="capitalize">{p.kind}</span></DescriptionItem>}
                {p.provider && <DescriptionItem label="Default AI tool">{p.provider}{p.model ? ` · ${p.model}` : ""}</DescriptionItem>}
                <DescriptionItem label="Created">{shortDate(p.createdAt)}</DescriptionItem>
                <DescriptionItem label="Team">{plural(d.stats.employeeCount, "employee")}</DescriptionItem>
              </DescriptionList></div>
            </Panel>
          </div>
          <Panel title="Recent activity" flush><ActivityFeed items={(activity.data?.items ?? []).slice(0, 8)} empty="Activity on this project shows here." /></Panel>
          <Panel title="Subprojects" actions={<Button size="sm" variant="outline" onClick={() => setCreatingChild(true)}><Plus /> New subproject</Button>}>
            <AnimatedSelectionList active={null} className="divide-y divide-border/60">
              {(children.data?.items ?? []).filter((child) => child.parentId === p.id).map((child) => <button key={child.id} data-selection-item="" data-active="false" type="button" className="relative z-10 flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-transparent" onClick={() => navigate(`/w/${id}/projects/${child.id}`)}><span className="size-2.5 rounded-full" style={{ background: child.color }} /><span className="min-w-0 flex-1 truncate text-[13px] font-medium">{child.name}</span><span className="text-xs text-muted-foreground">{plural(child.conversationCount, "conversation")}</span></button>)}
              {(children.data?.items ?? []).filter((child) => child.parentId === p.id).length === 0 && <p className="p-4 text-[13px] text-muted-foreground">No subprojects yet.</p>}
            </AnimatedSelectionList>
          </Panel>
        </TabsContent>

        <TabsContent value="conversations" className="mt-4">
          <Panel title="Conversations" flush actions={<Button size="sm" onClick={() => setNewConversation(true)}><Plus /> New</Button>}>
            {(conversations.data?.items.length ?? 0) === 0 ? <EmptyState icon={<MessagesSquare />} title="No conversations yet" description="Start one to talk to the employees on this project." action={<Button onClick={() => setNewConversation(true)}><Plus /> New conversation</Button>} /> : (
              <AnimatedSelectionList active={null} className="divide-y divide-border/60">
                {conversations.data!.items.map((c) => (
                  <div key={c.id} data-selection-item="" data-active="false">
                    <button type="button" className="relative z-10 flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-transparent" onClick={() => navigate(`/w/${id}/conversations/${c.id}`)}>
                      <MessagesSquare className="size-4 text-muted-foreground" />
                      <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium">{c.title}</span><span className="block truncate text-xs text-muted-foreground">{c.lastMessage || "No messages yet"}</span></span>
                      {c.activeExecutions > 0 && <span className="text-xs text-emerald-600">{c.activeExecutions} working</span>}
                      <span className="text-xs text-muted-foreground">{relativeTime(c.lastMessageAt)}</span>
                    </button>
                  </div>
                ))}
              </AnimatedSelectionList>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="tasks" className="mt-4">
          <Panel title="Tasks" flush actions={<Button size="sm" onClick={() => setNewTask(true)}><Plus /> New task</Button>}>
            {(tasks.data?.items.length ?? 0) === 0 ? <EmptyState title="No tasks yet" description="Tasks appear here when you create them or when employees pick up work." action={<Button onClick={() => setNewTask(true)}><Plus /> New task</Button>} /> : (
              <AnimatedSelectionList active={null} className="divide-y divide-border/60">
                {tasks.data!.items.map((t) => {
                  const who = [...d.employees].find((e) => e.id === t.assigneeId);
                  return (
                    <div key={t.id} data-selection-item="" data-active="false">
                      <button type="button" className="relative z-10 flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-transparent" onClick={() => setOpenTask(t.id)}>
                        <span className="min-w-0 flex-1 truncate text-[13px]">{t.title}</span>
                        {who && <EmployeeAvatar employee={who} size="sm" />}
                        <PriorityBadge priority={t.priority} /><TaskStatusBadge status={t.status} />
                      </button>
                    </div>
                  );
                })}
              </AnimatedSelectionList>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="team" className="mt-4">
          <Panel title="Team" flush actions={<Button size="sm" variant="outline" onClick={() => setAssigning(true)}><Users /> Assign</Button>}>
            {d.employees.length === 0 ? <EmptyState icon={<Users />} title="Nobody is assigned" description="Assign a team or individual employees to work on this project." action={<Button onClick={() => setAssigning(true)}>Assign people</Button>} /> : (
              <>
                {d.teams.length > 0 && <div className="flex flex-wrap gap-2 border-b border-border/60 px-4 py-3 text-xs">{d.teams.map((t) => <span key={t.id} className="rounded-full bg-muted px-2.5 py-1">{t.name}</span>)}</div>}
                <ul className="divide-y divide-border/60">
                  {d.employees.map((e) => (
                    <li key={e.id} className="flex items-center gap-3 px-4 py-2.5">
                      <EmployeeAvatar employee={e} status />
                      <span className="min-w-0 flex-1"><span className="block text-[13px] font-medium">{e.name}</span><span className="block text-xs text-muted-foreground">{e.role}</span></span>
                      <span className="text-xs text-muted-foreground">{employeeStatus(e.status).label}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="activity" className="mt-4"><Panel title="Activity" flush><ActivityFeed items={activity.data?.items ?? []} empty="Nothing has happened on this project yet." /></Panel></TabsContent>

        <TabsContent value="settings" className="mt-4 grid gap-6">
          <Panel title="Project settings" description="Name, description, status and the optional folder used by “Open in editor”.">
            <div className="flex flex-wrap items-center gap-3 p-4">
              <Button variant="outline" onClick={() => setEditing(true)}><Pencil /> Edit project</Button>
              <Button variant="outline" onClick={() => setAssigning(true)}><Users /> Teams & employees</Button>
            </div>
          </Panel>
          <Panel title={p.archivedAt ? "Restore project" : "Archive project"} description={p.archivedAt ? "Bring the project back to the active list." : "Archived projects are hidden from the active list. Nothing is deleted."}>
            <div className="p-4">
              {p.archivedAt
                ? <Button variant="outline" onClick={async () => { await api.archiveProject(p.id, false); refresh(); }}><RotateCcw /> Restore</Button>
                : <ConfirmButton variant="outline" title={`Archive “${p.name}”?`} description="You can restore it from the Archived list." confirmLabel="Archive project" onConfirm={async () => { await api.archiveProject(p.id, true); navigate(`/w/${id}/projects`); }}><Archive /> Archive project</ConfirmButton>}
            </div>
          </Panel>
          <Panel title="Delete project" description="Permanently removes this project, its subprojects, conversations and tasks.">
            <div className="p-4">
              <ConfirmButton variant="destructive" destructive requireText={p.name} title={`Delete “${p.name}”?`} description="This permanently deletes the project, all its subprojects, conversations and tasks. It cannot be undone." confirmLabel="Delete project" onConfirm={async () => { await api.deleteProject(p.id); navigate(`/w/${id}/projects`); }}><Trash2 /> Delete project</ConfirmButton>
            </div>
          </Panel>
        </TabsContent>
      </Tabs>
      <ProjectDialog open={editing} onOpenChange={setEditing} project={p} onSaved={refresh} />
      <ProjectDialog open={creatingChild} onOpenChange={setCreatingChild} parentId={p.id} onSaved={() => children.reload()} />
      <AssignDialog open={assigning} onOpenChange={setAssigning} project={d} onSaved={refresh} />
      <NewConversationDialog open={newConversation} onOpenChange={setNewConversation} projectId={p.id} />
      <TaskDialog open={newTask} onOpenChange={setNewTask} projectId={p.id} onSaved={refresh} />
      <TaskSheet taskId={openTask} onClose={() => { setOpenTask(null); tasks.reload(); }} />
    </PageContainer>
  );
}
