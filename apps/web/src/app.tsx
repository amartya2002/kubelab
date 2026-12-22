import * as React from "react";
import { EmptyState } from "@ui/ui/empty-state";
import { Toaster } from "@ui/ui/sonner";
import { AppearanceProvider } from "@ui/lib/appearance";
import { Router, navigate, useLocation, type Route } from "@ui/lib/router";
import { SessionProvider, useSession } from "@/shared/lib/session";
import { Loading } from "@/shared/lib/ui";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { createQueryClient } from "@/shared/lib/query-client";
import { UnsavedNavigationGuard } from "@/shared/hooks/use-unsaved-guard";
import { noteStep } from "@/shared/lib/observability";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";
import { RouteBoundary } from "@/shared/components/error-boundary";
import type { AdminPage } from "@/shared/lib/workspace";

/** A page's code is fetched when it is first opened, so the first screen does not carry all of them. */
const page = <M extends object, K extends keyof M>(load: () => Promise<M>, name: K) =>
  // Pages take different props, so the loader cannot name them; callers are type-checked where the route is declared.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  React.lazy(() => load().then((module) => ({ default: module[name] as React.ComponentType<any> })));

const HomePage = page(() => import("@/features/home/pages/home"), "HomePage");
const QuestionBankPage = page(() => import("@/features/questions/pages/question-bank"), "QuestionBankPage");
const QuestionDetailPage = page(() => import("@/features/questions/pages/question-detail"), "QuestionDetailPage");
const DsaPage = page(() => import("@/features/dsa/pages/dsa"), "DsaPage");
const DsaTopicPage = page(() => import("@/features/dsa/pages/dsa"), "DsaTopicPage");
const ProblemsPage = page(() => import("@/features/dsa/pages/problems"), "ProblemsPage");
const ProblemDetailPage = page(() => import("@/features/dsa/pages/problems"), "ProblemDetailPage");
const SystemDesignPage = page(() => import("@/features/system-design/pages/system-design"), "SystemDesignPage");
const SystemDesignTopicPage = page(() => import("@/features/system-design/pages/system-design"), "SystemDesignTopicPage");
const QuestionStudioPage = page(() => import("@/features/questions/pages/question-studio"), "QuestionStudioPage");
const ClusterManagerPage = page(() => import("@/features/clusters/pages/cluster-manager"), "ClusterManagerPage");
const LabsPage = page(() => import("@/features/labs/pages/labs"), "LabsPage");
const ProjectsPage = page(() => import("@/features/projects/pages/projects"), "ProjectsPage");
const BoardPage = page(() => import("@/features/work/pages/board"), "BoardPage");
const BoardsPage = page(() => import("@/features/work/pages/boards"), "BoardsPage");
const ProjectDetailPage = page(() => import("@/features/projects/pages/project-detail"), "ProjectDetailPage");
const ConversationsPage = page(() => import("@/features/conversations/pages/conversations"), "ConversationsPage");
const ArtifactsPage = page(() => import("@/features/artifacts/pages/artifacts"), "ArtifactsPage");
const ActivityPage = page(() => import("@/features/activity/pages/activity"), "ActivityPage");
const PromptsPage = page(() => import("@/features/settings/pages/settings"), "PromptsPage");
const MyWorkPage = page(() => import("@/features/work/pages/my-work"), "MyWorkPage");
const TeamsPage = page(() => import("@/features/teams/pages/teams"), "TeamsPage");
const EmployeesPage = page(() => import("@/features/employees/pages/employees"), "EmployeesPage");
// const CrmPage = page(() => import("@/features/crm/pages/crm"), "CrmPage");
// const OperationsPage = page(() => import("@/features/operations/pages/operations"), "OperationsPage");
const UsagePage = page(() => import("@/features/usage/pages/usage"), "UsagePage");
const SettingsPage = page(() => import("@/features/settings/pages/settings"), "SettingsPage");
const AccountPage = page(() => import("@/features/settings/pages/settings"), "AccountPage");
const ProvidersPage = page(() => import("@/features/settings/pages/settings"), "ProvidersPage");
const AgentPermissionsPage = page(() => import("@/features/settings/pages/agents"), "AgentPermissionsPage");
const ProcessesPage = page(() => import("@/features/settings/pages/settings"), "ProcessesPage");
const SystemPage = page(() => import("@/features/settings/pages/settings"), "SystemPage");
const AppearancePage = page(() => import("@/features/settings/pages/appearance"), "AppearancePage");
const LoginPage = page(() => import("@/features/auth/pages/auth"), "LoginPage");
const SetupPage = page(() => import("@/features/auth/pages/auth"), "SetupPage");
const SignupPage = page(() => import("@/features/auth/pages/auth"), "SignupPage");
const LogoutPage = page(() => import("@/features/auth/pages/auth"), "LogoutPage");
const OnboardingPage = page(() => import("@/features/auth/pages/onboarding"), "OnboardingPage");
const AdminLayout = page(() => import("@/features/shell/pages/layout"), "AdminLayout");
const Customizer = page(() => import("@ui/components/customizer"), "Customizer");

type WaitShape = "rows" | "cards" | "form" | "shell" | "board" | "detail";
const Lazy = ({ children, shape = "rows" }: { children: React.ReactNode; shape?: WaitShape }) => <React.Suspense fallback={<Loading shape={shape} label="Loading page" page />}>{children}</React.Suspense>;

/** Signed-in area: sends visitors to sign in (or to first-run setup) and returns them afterwards. */
function Protected({ children }: { children: React.ReactNode }) {
  const { state } = useSession();
  React.useEffect(() => {
    if (state.status === "setup") navigate("/setup", { replace: true });
    if (state.status === "anonymous") navigate(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`, { replace: true });
  }, [state.status]);
  return state.status === "ready" ? <>{children}</> : <Loading shape="shell" label="Signing you in" />;
}

/** `/` sends people to their first workspace, or to workspace creation. */
function Home() {
  const { state } = useSession();
  React.useEffect(() => {
    if (state.status === "setup") navigate("/setup", { replace: true });
    if (state.status === "anonymous") navigate("/login", { replace: true });
    if (state.status === "ready") {
      const first = state.workspaces[0];
      navigate(first ? `/w/${first.id}/home` : "/onboarding", { replace: true });
    }
  }, [state]);
  return <Loading shape="shell" label="Opening your workspace" />;
}

const inWorkspace = (active: AdminPage, shape: WaitShape, body: (params: Record<string, string>) => React.ReactNode): Route["render"] =>
  (params) => <Protected><AdminLayout key={params.tenantId} tenantId={params.tenantId!} active={active}><Lazy shape={shape}>{body(params as Record<string, string>)}</Lazy></AdminLayout></Protected>;

const routes: Route[] = [
  { path: "/", render: () => <Home /> },
  { path: "/login", render: (_p, l) => <Lazy shape="form"><LoginPage search={l.search} /></Lazy> },
  { path: "/setup", render: () => <Lazy shape="form"><SetupPage /></Lazy> },
  { path: "/signup", render: () => <Lazy shape="form"><SignupPage /></Lazy> },
  { path: "/logout", render: () => <Lazy shape="form"><LogoutPage /></Lazy> },
  { path: "/onboarding", render: () => <Protected><Lazy shape="form"><OnboardingPage /></Lazy></Protected> },
  { path: "/w/:tenantId/home", render: inWorkspace("home", "cards", () => <HomePage />) },
  { path: "/w/:tenantId/questions", render: inWorkspace("question-bank", "rows", () => <QuestionBankPage />) },
  { path: "/w/:tenantId/questions/:questionId", render: inWorkspace("question-bank", "detail", ({ questionId }) => <QuestionDetailPage key={questionId} questionId={questionId!} />) },
  { path: "/w/:tenantId/dsa", render: inWorkspace("dsa", "cards", () => <DsaPage />) },
  { path: "/w/:tenantId/dsa/problems", render: inWorkspace("dsa", "rows", () => <ProblemsPage />) },
  { path: "/w/:tenantId/dsa/problems/:problemId", render: inWorkspace("dsa", "detail", ({ problemId }) => <ProblemDetailPage key={problemId} problemId={problemId!} />) },
  { path: "/w/:tenantId/dsa/:topicId", render: inWorkspace("dsa", "detail", ({ topicId }) => <DsaTopicPage key={topicId} topicId={topicId!} />) },
  { path: "/w/:tenantId/system-design", render: inWorkspace("system-design", "cards", () => <SystemDesignPage />) },
  { path: "/w/:tenantId/system-design/:topicId", render: inWorkspace("system-design", "detail", ({ topicId }) => <SystemDesignTopicPage key={topicId} topicId={topicId!} />) },
  { path: "/w/:tenantId/question-studio", render: inWorkspace("question-studio", "form", () => <QuestionStudioPage />) },
  { path: "/w/:tenantId/clusters", render: inWorkspace("cluster-manager", "cards", () => <ClusterManagerPage />) },
  { path: "/w/:tenantId/labs", render: inWorkspace("labs", "rows", () => <LabsPage />) },
  { path: "/w/:tenantId/projects", render: inWorkspace("projects", "cards", () => <ProjectsPage />) },
  { path: "/w/:tenantId/projects/:projectId", render: inWorkspace("projects", "detail", ({ projectId }) => <ProjectDetailPage key={projectId} projectId={projectId!} />) },
  { path: "/w/:tenantId/boards", render: inWorkspace("boards", "cards", () => <BoardsPage />) },
  { path: "/w/:tenantId/boards/:boardId", render: inWorkspace("boards", "board", ({ boardId }) => <BoardPage key={boardId} boardId={boardId!} />) },
  { path: "/w/:tenantId/conversations", render: inWorkspace("conversations", "rows", () => <ConversationsPage />) },
  { path: "/w/:tenantId/conversations/:conversationId", render: inWorkspace("conversations", "rows", ({ conversationId }) => <ConversationsPage conversationId={conversationId} />) },
  { path: "/w/:tenantId/artifacts", render: inWorkspace("artifacts", "rows", () => <ArtifactsPage />) },
  { path: "/w/:tenantId/team-activity", render: inWorkspace("team-activity", "cards", () => <ActivityPage />) },
  { path: "/w/:tenantId/prompts", render: inWorkspace("prompts", "form", () => <PromptsPage />) },
  { path: "/w/:tenantId/work", render: inWorkspace("work", "board", () => <MyWorkPage />) },
  { path: "/w/:tenantId/teams", render: inWorkspace("teams", "cards", () => <TeamsPage />) },
  { path: "/w/:tenantId/employees", render: inWorkspace("employees", "cards", () => <EmployeesPage />) },
  // { path: "/w/:tenantId/crm", render: inWorkspace("crm", "rows", () => <CrmPage />) },
  // { path: "/w/:tenantId/operations", render: inWorkspace("operations", "rows", () => <OperationsPage />) },
  { path: "/w/:tenantId/usage", render: inWorkspace("usage", "cards", () => <UsagePage />) },
  { path: "/w/:tenantId/settings", render: inWorkspace("settings", "form", () => <SettingsPage />) },
  { path: "/w/:tenantId/account", render: inWorkspace("account", "form", () => <AccountPage />) },
  { path: "/w/:tenantId/providers", render: inWorkspace("providers", "form", () => <ProvidersPage />) },
  { path: "/w/:tenantId/agents", render: inWorkspace("agents", "form", () => <AgentPermissionsPage />) },
  { path: "/w/:tenantId/processes", render: inWorkspace("processes", "form", () => <ProcessesPage />) },
  { path: "/w/:tenantId/system", render: inWorkspace("system", "form", () => <SystemPage />) },
  { path: "/w/:tenantId/appearance", render: inWorkspace("appearance", "form", () => <AppearancePage />) },
];

const NotFound = <div className="p-10"><EmptyState title="Page not found" description="The page you're looking for doesn't exist." /></div>;

const publicTitles: Record<string, string> = { "/login": "Sign in", "/setup": "Create your account", "/signup": "Create your account", "/logout": "Signed out", "/onboarding": "Create a workspace" };
function PageTitle() {
  const path = useLocation().pathname;
  React.useEffect(() => { noteStep("route", { path: path.replace(/\/w\/[^/]+/, "/w/:id") }); }, [path]);
  useDocumentTitle(!path.startsWith("/w/") && publicTitles[path]);
  return null;
}

/** `client` is for tests, which each need a cache of their own. */
export function App({ client }: { client?: QueryClient }) {
  const [queryClient] = React.useState(() => client ?? createQueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      <AppearanceProvider>
        <SessionProvider>
          <PageTitle />
          <UnsavedNavigationGuard />
          <RouteBoundary><React.Suspense fallback={<Loading shape="shell" label="Loading" page />}><Router routes={routes} fallback={NotFound} /></React.Suspense></RouteBoundary>
          <Toaster />
        </SessionProvider>
        <React.Suspense fallback={null}><Customizer /></React.Suspense>
      </AppearanceProvider>
    </QueryClientProvider>
  );
}
