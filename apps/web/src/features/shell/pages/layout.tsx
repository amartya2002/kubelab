import { Activity, ArrowLeft, Bot, Building2, Columns3, Cpu, FileText, KeyRound, Palette, Server, Sparkles, UserCog, FolderKanban, House, ListChecks, MessagesSquare, MessageSquareText, Plus, Radio, Settings, Users, UserRound, Wallet, GraduationCap, FilePenLine, ServerCog, FlaskConical, Binary, Network } from "lucide-react";
import * as React from "react";
import { navigate } from "@ui/lib/router";
import { useAppearance } from "@ui/lib/appearance";
import { AdminShell } from "@ui/shell/admin-shell";
import { ThemeToggle } from "@ui/components/theme-toggle";
import { EmptyState } from "@ui/ui/empty-state";
import type { NavGroup } from "@ui/ui/app-sidebar";
import type { CommandItem } from "@ui/ui/command-palette";
import { UserMenu, WorkspaceSwitcher } from "@ui/ui/topbar";
import { Toaster } from "@ui/ui/sonner";
import { cn } from "@ui/lib/utils";
import * as relay from "@/shared/api/relay";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";
import { useRead } from "@/shared/lib/query";
import { useSession } from "@/shared/lib/session";
import { ErrorNotice, Loading, useDebounced } from "@/shared/lib/ui";
import type { SearchHit } from "@/shared/api/types";
import { WorkspaceProvider, useWorkspace, useWorkspaceRead, type AdminPage } from "@/shared/lib/workspace";
import { useSideChat } from "@/features/assistant/hooks/use-side-chat";
import { useKeyboardShortcuts } from "@/shared/hooks/use-keyboard-shortcuts";
import { ShortcutsButton } from "@/shared/components/shortcuts-dialog";
import { AnimatedSelectionList } from "@ui/lib/animated-selection";

const SideChat = React.lazy(() => import("@/features/assistant/components/side-chat").then((m) => ({ default: m.SideChat })));

const nav: (NavGroup & { items: (NavGroup["items"][number] & { id: AdminPage })[] })[] = [
  { items: [{ id: "home", label: "Dashboard", icon: <House /> }] },
  { label: "Learn", items: [{ id: "question-bank", label: "DevOps & K8s Questions", icon: <GraduationCap /> }, { id: "dsa", label: "DSA", icon: <Binary /> }, { id: "system-design", label: "System Design", icon: <Network /> }] },
  { label: "Practice", items: [{ id: "labs", label: "Practice Labs", icon: <FlaskConical /> }, { id: "cluster-manager", label: "Cluster Manager", icon: <ServerCog /> }, { id: "question-studio", label: "Question Studio", icon: <FilePenLine /> }] },
  { label: "Assistant", items: [{ id: "conversations", label: "Conversations", icon: <MessagesSquare /> }] },
  { items: [{ id: "settings", label: "Settings", icon: <Settings /> }] },
];

/** Settings is its own view, as in Pulse: the sidebar swaps to these pages with a way back. */
const settingsNav: (NavGroup["items"][number] & { id: AdminPage })[] = [
  { id: "account", label: "My account", icon: <UserCog /> },
  { id: "appearance", label: "Appearance", icon: <Palette /> },
  { id: "settings", label: "Workspace", icon: <Building2 /> },
  { id: "providers", label: "AI tools", icon: <KeyRound /> },
  { id: "agents", label: "Agent permissions", icon: <Bot /> },
  { id: "prompts", label: "Prompts & actions", icon: <Sparkles /> },
  { id: "processes", label: "Agent manager", icon: <Cpu /> },
  { id: "system", label: "General", icon: <Server /> },
];
const settingsIds = new Set<string>(settingsNav.map((i) => i.id));
const SETTINGS_GROUPS = [{ label: "Account", ids: ["account", "appearance"] }, { label: "Workspace", ids: ["settings", "providers", "agents", "prompts", "processes", "system"] }];

// Navigation IDs are used for active-state matching; question-bank has a public
// route named /questions. Keep that route mapping in one place for every entry.
const routeFor = (id: string) => id === "question-bank" ? "questions" : id;

/** Sky and Noir keep the main menu in the sidebar and list settings pages in a column inside the panel, as Pulse does. */
function SettingsColumn({ active, onNavigate }: { active: string; onNavigate: (id: string) => void }) {
  return (
    <nav aria-label="Settings" className="settings-col sticky top-0 hidden h-[calc(100dvh-3rem)] w-56 shrink-0 overflow-y-auto border-r border-border px-2.5 py-3 scrollbar-thin md:block">
      {SETTINGS_GROUPS.map((g) => (
        <div key={g.label} className="mb-4">
          <div className="label-caps px-2 pb-1.5">{g.label}</div>
          <AnimatedSelectionList active={active}>
            <ul className="flex flex-col gap-px">
            {g.ids.map((id) => settingsNav.find((it) => it.id === id)).filter((it): it is (typeof settingsNav)[number] => !!it).map((it) => (
              <li key={it.id}>
                <button type="button" onClick={() => onNavigate(it.id)} aria-current={it.id === active ? "page" : undefined} className={cn("sb-item w-full justify-start [&_svg]:size-3.5", it.id === active && "font-medium")} data-status={it.id === active ? "active" : undefined} data-selection-item="" data-active={it.id === active ? "true" : "false"}>{it.icon}<span className="flex-1 truncate text-left">{it.label}</span></button>
              </li>
            ))}
            </ul>
          </AnimatedSelectionList>
        </div>
      ))}
    </nav>
  );
}

const KIND_LABEL: Record<string, string> = { project: "Projects", conversation: "Conversations", message: "Messages", employee: "Employees", team: "Teams", task: "Tasks", artifact: "Artifacts" };
const KIND_ICON: Record<string, React.ReactNode> = { project: <FolderKanban />, conversation: <MessagesSquare />, message: <MessagesSquare />, employee: <UserRound />, team: <Users />, task: <ListChecks />, artifact: <FileText /> };

/** Relay workspace tools stay routable and searchable in the command palette, but out of the study-focused sidebar. */
const moreNav: (NavGroup["items"][number] & { id: AdminPage })[] = [
  { id: "projects", label: "Projects", icon: <FolderKanban /> }, { id: "boards", label: "Boards", icon: <Columns3 /> }, { id: "artifacts", label: "Artifacts", icon: <FileText /> }, { id: "work", label: "My Work", icon: <ListChecks /> },
  { id: "teams", label: "Teams", icon: <Users /> }, { id: "employees", label: "Employees", icon: <UserRound /> }, { id: "team-activity", label: "Team activity", icon: <Activity /> }, { id: "usage", label: "Usage", icon: <Wallet /> },
];
const flat = [...nav.flatMap((g) => g.items.map((item) => ({ ...item, group: g.label }))), ...moreNav.map((i) => ({ ...i, group: "Workspace tools" })), ...settingsNav.map((i) => ({ ...i, group: "Settings" }))];

function BrandMark() {
  const { connection } = useWorkspace();
  return <span role="status" aria-live="polite" data-testid="connection" data-state={connection} className={cn("size-2 rounded-full", connection === "open" ? "bg-emerald-500" : "animate-pulse bg-amber-500")} title={connection === "open" ? "Receiving live updates" : "Live updates paused; reconnecting"} />;
}

function Shell({ tenantId, active, children }: { tenantId: string; active: AdminPage; children: React.ReactNode }) {
  const { state } = useSession();
  const { workspace } = useWorkspace();
  const workspaces = state.status === "ready" ? state.workspaces : [];
  const user = state.status === "ready" ? state.user : null;
  const current = flat.find((i) => i.id === active);
  useDocumentTitle(current?.label, workspace.name);
  const { appearance } = useAppearance();
  const sky = appearance.look !== "classic";
  const inSettings = settingsIds.has(active);
  const go = (id: string) => () => navigate(`/w/${tenantId}/${routeFor(id)}`);
  const chat = useSideChat(tenantId);
  const [helpOpen, setHelpOpen] = React.useState(false);
  useKeyboardShortcuts({
    "g h": go("home"), "g q": go("question-bank"), "g d": go("dsa"), "g y": go("system-design"), "g i": go("question-studio"), "g k": go("cluster-manager"), "g p": go("projects"), "g c": go("conversations"), "g w": go("work"),
    "g e": go("employees"), "g a": go("artifacts"), "g t": go("team-activity"), "g s": go("settings"),
    "?": () => setHelpOpen(true), "mod+/": () => setHelpOpen(true),
    "mod+.": () => chat.setOpen(!chat.open),
    "Escape": () => { if (chat.open) chat.setOpen(false); },
  });
  const [paletteQuery, setPaletteQuery] = React.useState("");
  const typed = useDebounced(paletteQuery.trim(), 200);
  const found = useWorkspaceRead(["search", "palette", typed], (a) => a.search(typed), { enabled: typed.length >= 2 });
  const hitRoute = (h: SearchHit) => {
    switch (h.kind) {
      case "project": return `projects/${h.id}`;
      case "conversation": return `conversations/${h.id}`;
      case "message": return `conversations/${h.conversationId}`;
      case "employee": return `employees?open=${h.id}`;
      case "team": return "teams";
      case "task": return `work?task=${h.id}`;
      default: return `artifacts?open=${h.id}`;
    }
  };
  const results: CommandItem[] = typed.length < 2 ? [] : (found.data?.items ?? []).map((h) => ({ id: `hit:${h.kind}:${h.id}`, label: h.title, description: [h.projectName, h.snippet].filter(Boolean).join(" · "), group: KIND_LABEL[h.kind] ?? "Results", icon: KIND_ICON[h.kind], remote: true, onSelect: () => navigate(`/w/${tenantId}/${hitRoute(h)}`) }));
  const commands: CommandItem[] = [
    ...results,
    ...flat.map((it): CommandItem => ({ id: `go:${it.id}`, label: it.label, group: "Go to", icon: it.icon, onSelect: go(it.id) })),
    { id: "new-workspace", label: "New workspace", group: "Account", icon: <Plus />, onSelect: () => navigate("/onboarding") },
    { id: "sign-out", label: "Sign out", group: "Account", onSelect: () => navigate("/logout") },
  ];
  return (
    <div className="h-dvh w-full">
      <AdminShell
        brand={({ name: "KubeLab", href: `/w/${tenantId}/home`, mark: <Radio className="size-3.5" />, after: <BrandMark /> } as unknown as { name: string; href: string; mark: React.ReactNode })}
        collapseKey="relay.sidebar.collapsed"
        sidebarHeader={<div className="min-w-0"><WorkspaceSwitcher workspaces={workspaces.map((w) => ({ id: w.id, name: w.name }))} activeId={tenantId} onSwitch={(id) => navigate(`/w/${id}/home`)} footerItems={[{ id: "settings", label: "Workspace settings", icon: <Settings />, onSelect: go("settings") }, { id: "new", label: "New workspace", icon: <Plus />, onSelect: () => navigate("/onboarding") }]} /></div>}
        groups={inSettings && !sky ? [{ items: [{ id: "home", label: "Back to workspace", icon: <ArrowLeft /> }] }, { label: "Settings", items: settingsNav }] : nav}
        activeId={inSettings && sky ? "settings" : active}
        onNavigate={(id) => navigate(`/w/${tenantId}/${routeFor(id)}`)}
        crumbs={[workspace.name, current?.label ?? ""].filter(Boolean)}
        sidebarFooter={<div className="flex items-center gap-2 px-2 py-1 text-xs text-muted-foreground"><Building2 className="size-3.5" /><span className="truncate">{workspace.name}</span></div>}
        commands={commands}
        onPaletteQuery={setPaletteQuery}
        panel={chat.open && (
          <aside data-testid="side-chat" className="fixed inset-x-0 top-12 bottom-0 z-40 min-h-0 min-w-0 overflow-hidden border-l border-border bg-background shadow-xl lg:static lg:z-auto lg:w-[min(30rem,42vw)] lg:shrink-0 lg:shadow-none">
            <React.Suspense fallback={<Loading shape="rows" />}><SideChat conversationId={chat.conversationId} onConversation={chat.setConversationId} onClose={() => chat.setOpen(false)} /></React.Suspense>
          </aside>
        )}
        right={<><button type="button" onClick={() => chat.setOpen(!chat.open)} aria-label={chat.open ? "Close quick chat" : "Open quick chat"} aria-pressed={chat.open} title="Quick chat (⌘.)" data-testid="side-chat-toggle" className={cn("grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground", chat.open && "bg-accent text-foreground")}><MessageSquareText className="size-4" /></button><ShortcutsButton open={helpOpen} onOpenChange={setHelpOpen} /><ThemeToggle onMore={go("appearance")} />{user && <UserMenu name={user.name} email={user.email} items={[{ id: "account", label: "My account", onSelect: go("account") }, { id: "settings", label: "Settings", onSelect: go("settings") }, { type: "separator" }, { id: "out", label: "Sign out", onSelect: () => navigate("/logout") }]} />}</>}
      >
        {sky && inSettings ? <div className="flex min-h-full"><SettingsColumn active={active} onNavigate={(id) => navigate(`/w/${tenantId}/${id}`)} /><div className="min-w-0 flex-1">{children}</div></div> : children}
        <Toaster />
      </AdminShell>
    </div>
  );
}

/** Sidebar, topbar, the live connection and the workspace every page reads. */
export function AdminLayout({ tenantId, active, children }: { tenantId: string; active: AdminPage; children: React.ReactNode }) {
  const { state } = useSession();
  const settings = useRead(["app-settings"], () => relay.app.settings());
  const workspace = state.status === "ready" ? state.workspaces.find((w) => w.id === tenantId) : undefined;
  if (state.status === "ready" && !workspace) return <div className="p-10"><EmptyState title="Workspace not found" description="It does not exist, or you are not a member." action={<a className="text-sm underline" href="/">Go to your workspaces</a>} /></div>;
  if (!workspace || (settings.loading && !settings.data)) return <Loading shape="shell" label="Opening workspace" />;
  if (settings.error && !settings.data) return <ErrorNotice error={settings.error} onRetry={settings.reload} />;
  return (
      <WorkspaceProvider key={workspace.id} workspace={workspace} demoControls={settings.data?.demoControls ?? false}>
      <Shell tenantId={tenantId} active={active}>{children}</Shell>
    </WorkspaceProvider>
  );
}
