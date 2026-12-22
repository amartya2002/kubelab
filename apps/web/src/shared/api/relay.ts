import { http, query } from "./client";
import type * as T from "./types";
import type { Body } from "./types";

export interface KubeLabQuestion {
  id: string;
  packageId: string;
  version: string;
  title: string;
  questionType: string;
  difficulty: string;
  description: string;
  tags: string[];
  collections: string[];
  estimatedMinutes: number;
  points: number;
  status: "draft" | "published" | "archived";
  package?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface KubeLabQuestionPage {
  items: KubeLabQuestion[];
  total: number;
  limit: number;
  offset: number;
}
export interface KubeLabQuestionValidation { valid: boolean; id: string; version: string; title: string; schemaVersion: string }

export interface ClusterProviderAvailability { id: string; name: string; available: boolean; capabilities: string[]; prerequisites: { id: string; name: string; installed: boolean; ready: boolean; version?: string; instructions?: string }[] }
export interface ClusterConnection { id: string; name: string; providerId: string; safetyClass: string; contextName: string; endpoint: string; runtime?: "docker" | "podman"; status: "active" | "deleting" | "deleted"; createdAt: string; updatedAt: string }
export type LearningKind = "question" | "dsa" | "sysdesign" | "problem";
export type LearningAction = "complete" | "uncomplete" | "bookmark" | "unbookmark" | "quiz";
export interface LearningProgress { itemKind: LearningKind; itemId: string; completed: number; bookmarked: number; bestScore: number; completedAt?: string | null; updatedAt: string }
export interface LearningStats { xp: number; level: number; levelFloor: number; nextLevelXp: number; streak: number; longestStreak: number; completed: Record<string, number> }
export interface LearningSummary { items: LearningProgress[]; days: { day: string; xp: number; actions: number }[]; recent: { id: string; itemKind: string; itemId: string; action: string; xp: number; createdAt: string }[]; stats: LearningStats; awardedXp?: number }
export interface KubeLabSession { id: string; questionId: string; clusterConnectionId?: string; namespace: string; status: string; setupAppliedAt?: string | null; createdAt: string; updatedAt: string }
export interface KubeLabResource { apiVersion: string; kind: string; metadata: { name: string; namespace?: string; labels?: Record<string, string> }; spec?: unknown; status?: unknown }

export function labTerminalURL(workspaceId: string, labId: string, pod: string, container = "", size = { cols: 80, rows: 24 }): string {
  const url = new URL(`/api/w/${encodeURIComponent(workspaceId)}/labs/${encodeURIComponent(labId)}/terminal`, window.location.href);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.search = new URLSearchParams({ pod, cols: String(size.cols), rows: String(size.rows), ...(container ? { container } : {}) }).toString();
  return url.toString();
}

/** Relay's HTTP API, one function per endpoint in api/openapi.json. Pages never build URLs themselves. */

export const auth = {
  status: () => http.get<T.AuthStatus>("/api/auth/status"),
  setup: (body: Body<"SetupBody">) => http.post<T.AuthState>("/api/auth/setup", body),
  login: (body: Body<"LoginBody">) => http.post<T.AuthState>("/api/auth/login", body),
  me: () => http.get<T.AuthState>("/api/auth/me"),
  logout: () => http.post<unknown>("/api/auth/logout"),
  sessions: () => http.get<{ sessions: T.Session[] }>("/api/auth/sessions"),
  revokeSession: (id: string) => http.delete<unknown>(`/api/auth/sessions/${id}`),
  revokeOthers: () => http.post<unknown>("/api/auth/sessions/revoke-others"),
  changePassword: (body: Body<"PasswordChangeBody">) => http.post<unknown>("/api/auth/password/change", body),
  updateProfile: (body: Body<"ProfileBody">) => http.patch<{ user: T.User }>("/api/auth/profile", body),
};

export const app = {
  workspaces: () => http.get<{ workspaces: T.Workspace[] }>("/api/workspaces"),
  createWorkspace: (body: Body<"WorkspaceCreateBody">) => http.post<T.Workspace>("/api/workspaces", body),
  settings: () => http.get<T.AppSettings>("/api/settings"),
  saveSettings: (body: T.AppSettings) => http.put<T.AppSettings>("/api/settings", body),
  system: () => http.get<T.SystemInfo & { metrics: T.SystemMetrics; processes: T.ManagedProcess[] }>("/api/system"),
  clusterProviders: () => http.get<{ providers: ClusterProviderAvailability[] }>("/api/cluster-providers"),
  storageProviders: () => http.get<{ providers: T.ProviderStorageReport[] }>("/api/storage/providers"),
  storageScan: (id: string) => http.post<{ provider: T.ProviderStorageReport }>(`/api/storage/providers/${encodeURIComponent(id)}/scan`, {}),
  storageClearCache: (id: string) => http.post<T.ProviderStorageClearResult>(`/api/storage/providers/${encodeURIComponent(id)}/clear-cache`, {}),
  storageOpen: (id: string) => http.post<{ ok: boolean }>(`/api/storage/providers/${encodeURIComponent(id)}/open`, {}),
  terminateProcess: (id: string) => http.post<{ ok: boolean }>(`/api/system/processes/${encodeURIComponent(id)}/terminate`),
  fsPick: () => http.post<{ path: string }>("/api/fs/pick", {}, undefined, new AbortController().signal),
  fsBrowse: (p: { path?: string; showHidden?: boolean } = {}) => http.get<T.FsListing>(`/api/fs/browse${query(p)}`),
  fsCheck: (path: string) => http.post<T.FsCheck>("/api/fs/check", { path }),
  seedDemo: () => http.post<{ workspaceId: string }>("/api/demo/seed"),
  resetDemo: () => http.post<unknown>("/api/demo/reset"),
};

export function workspaceApi(wid: string) {
  const w = `/api/w/${wid}`;
  return {
    get: () => http.get<{ workspace: T.Workspace }>(w),
    clusters: () => http.get<{ items: ClusterConnection[] }>(`${w}/clusters`),
    provisionCluster: (body: { name: string; runtime?: "docker" | "podman" }) => http.post<{ cluster: ClusterConnection; context: string; status: string }>(`${w}/clusters/provision`, body),
    deleteCluster: (id: string) => http.delete<{ deleted: boolean; cluster: ClusterConnection }>(`${w}/clusters/${encodeURIComponent(id)}`),
    labs: () => http.get<{ items: KubeLabSession[] }>(`${w}/labs`),
    labResources: (id: string) => http.get<{ namespace: string; items: KubeLabResource[] }>(`${w}/labs/${encodeURIComponent(id)}/resources`),
    createLab: (body: { questionId: string; clusterConnectionId: string }) => http.post<{ lab: KubeLabSession }>(`${w}/labs`, body),
    initializeLab: (id: string) => http.post<{ lab: KubeLabSession; alreadyInitialized?: boolean }>(`${w}/labs/${encodeURIComponent(id)}/initialize`, {}),
    cleanupLab: (id: string) => http.delete<{ lab: KubeLabSession }>(`${w}/labs/${encodeURIComponent(id)}`),
    questions: (p: { status?: "draft" | "published" | "archived"; difficulty?: string; type?: string; q?: string; limit?: number; offset?: number } = {}) => http.get<KubeLabQuestionPage>(`${w}/questions${query(p)}`),
    question: (id: string) => http.get<{ question: KubeLabQuestion }>(`${w}/questions/${encodeURIComponent(id)}`),
    questionSchema: (signal?: AbortSignal) => http.get<Record<string, unknown>>(`${w}/questions/schema`, signal),
    validateQuestion: (pkg: unknown, signal?: AbortSignal) => http.post<KubeLabQuestionValidation>(`${w}/questions/validate`, { package: pkg }, undefined, signal),
    importQuestion: (pkg: unknown) => http.post<{ question: KubeLabQuestion }>(`${w}/questions/import`, { package: pkg }),
    learning: (signal?: AbortSignal) => http.get<LearningSummary>(`${w}/learning/progress`, signal),
    recordLearning: (body: { kind: LearningKind; itemId: string; action: LearningAction; score?: number }) => http.post<LearningSummary>(`${w}/learning/progress`, body),
    importStarterQuestions: () => http.post<{ imported: string[]; alreadyPresent: string[]; count: number; contentStatus: string }>(`${w}/questions/starter-pack`, {}),
    update: (body: Body<"WorkspaceUpdateBody">) => http.patch<{ workspace: T.Workspace }>(w, body),
    deleteWorkspace: () => http.delete<unknown>(w),
    overview: () => http.get<T.Overview>(`${w}/overview`),
    activity: (p: { projectId?: string; employeeId?: string; before?: number; limit?: number } = {}) => http.get<{ items: T.Event[]; nextBefore: number | null }>(`${w}/activity${query(p)}`),
    search: (q: string) => http.get<{ items: T.SearchHit[] }>(`${w}/search${query({ q })}`),
    employeeActivity: () => http.get<T.EmployeeActivity>(`${w}/activity/employees`),
    employeeOverview: (id: string) => http.get<{ tasks: T.TaskListItem[]; conversations: (T.Conversation & { projectName: string })[]; executions: (T.Execution & { conversationTitle: string; conversationKind: string; projectName: string })[] }>(`${w}/employees/${id}/overview`),
    prompts: () => http.get<{ items: T.PromptTemplate[] }>(`${w}/prompts`),
    savePrompt: (id: string, prompt: string) => http.put<{ items: T.PromptTemplate[] }>(`${w}/prompts/${id}`, { prompt }),
    resetPrompt: (id: string) => http.delete<{ items: T.PromptTemplate[] }>(`${w}/prompts/${id}`),
    artifacts: (p: { q?: string; type?: string; projectId?: string; conversationId?: string; limit?: number; offset?: number } = {}) => http.get<T.Paged<T.ArtifactListItem>>(`${w}/artifacts${query(p)}`),
    artifact: (id: string) => http.get<T.ArtifactDetail>(`${w}/artifacts/${id}`),
    createArtifact: (body: Body<"ArtifactCreateBody">) => http.post<T.Artifact>(`${w}/artifacts`, body),
    updateArtifact: (id: string, body: Body<"ArtifactUpdateBody">) => http.patch<T.Artifact>(`${w}/artifacts/${id}`, body),
    deleteArtifact: (id: string) => http.delete<unknown>(`${w}/artifacts/${id}`),
    linkArtifact: (id: string, targetType: "conversation" | "task", targetId: string) => http.post<unknown>(`${w}/artifacts/${id}/links`, { targetType, targetId }),
    unlinkArtifact: (id: string, targetType: "conversation" | "task", targetId: string) => http.delete<unknown>(`${w}/artifacts/${id}/links${query({ targetType, targetId })}`),
    conversationArtifacts: (id: string) => http.get<{ created: T.ArtifactListItem[]; attached: T.Artifact[] }>(`${w}/conversations/${id}/artifacts`),
    setConversationArtifacts: (id: string, artifactIds: string[]) => http.put<{ attached: T.Artifact[] }>(`${w}/conversations/${id}/artifacts`, { artifactIds }),
    draftArtifact: (id: string, body: { template: string; instruction?: string; employeeId?: string }) => http.post<{ execution: T.Execution; template: T.PromptTemplate }>(`${w}/conversations/${id}/artifact-drafts`, body),
    execution: (id: string) => http.get<T.Execution>(`${w}/executions/${id}`),
    providers: () => http.get<{ providers: T.Provider[] }>(`${w}/providers`),
    updateProvider: (id: string, body: Body<"ProviderUpdateBody">) => http.put<T.Provider>(`${w}/providers/${id}`, body),
    agentPolicy: () => http.get<T.AgentPolicyState>(`${w}/agent-policy`),
    saveAgentPolicy: (body: T.AgentPolicy) => http.put<T.AgentPolicyState>(`${w}/agent-policy`, body),
    agentActions: (p: { limit?: number } = {}) => http.get<{ items: T.AgentAction[] }>(`${w}/agent-actions${query(p)}`),
    usage: (p: { from?: string; to?: string } = {}) => http.get<T.Usage>(`${w}/usage${query(p)}`),
    usageEvents: (p: { employeeId?: string; projectId?: string; limit?: number; offset?: number } = {}) => http.get<T.Paged<T.UsageEvent>>(`${w}/usage/events${query(p)}`),
    scenarios: () => http.get<{ enabled: boolean; scenarios: T.Scenario[] }>(`${w}/demo/scenarios`),

    projects: (p: { q?: string; status?: string; includeArchived?: boolean; limit?: number; offset?: number } = {}) => http.get<T.Paged<T.ProjectListItem>>(`${w}/projects${query(p)}`),
    project: (id: string) => http.get<T.ProjectDetail>(`${w}/projects/${id}`),
    createProject: (body: Body<"ProjectCreateBody">) => http.post<T.Project>(`${w}/projects`, body),
    updateProject: (id: string, body: Body<"ProjectUpdateBody">) => http.patch<T.Project>(`${w}/projects/${id}`, body),
    deleteProject: (id: string) => http.delete<unknown>(`${w}/projects/${id}`),
    archiveProject: (id: string, archived: boolean) => http.post<T.Project>(`${w}/projects/${id}/${archived ? "archive" : "unarchive"}`),
    assignProject: (id: string, body: Body<"AssignmentsBody">) => http.put<T.ProjectDetail>(`${w}/projects/${id}/assignments`, body),
    openProject: (id: string, editor?: "vscode" | "cursor" | "zed") => http.post<{ ok: boolean; editor: string; command: string }>(`${w}/projects/${id}/open`, editor ? { editor } : {}),
    context: (id: string, kind?: string) => http.get<{ items: T.ContextRecord[] }>(`${w}/projects/${id}/context${query({ kind })}`),
    compiledContext: (id: string) => http.get<T.CompiledContext>(`${w}/projects/${id}/context/compiled`),
    createContext: (id: string, body: Body<"ContextCreateBody">) => http.post<T.ContextRecord>(`${w}/projects/${id}/context`, body),

    teams: () => http.get<{ items: T.TeamListItem[] }>(`${w}/teams`),
    team: (id: string) => http.get<T.TeamDetail>(`${w}/teams/${id}`),
    createTeam: (body: Body<"TeamBody">) => http.post<T.Team>(`${w}/teams`, body),
    updateTeam: (id: string, body: Body<"TeamUpdateBody">) => http.patch<T.Team>(`${w}/teams/${id}`, body),
    deleteTeam: (id: string) => http.delete<unknown>(`${w}/teams/${id}`),
    setTeamMembers: (id: string, employeeIds: string[]) => http.put<T.TeamDetail>(`${w}/teams/${id}/members`, { employeeIds }),
    setTeamProjects: (id: string, projectIds: string[]) => http.put<T.TeamDetail>(`${w}/teams/${id}/projects`, { projectIds }),

    employees: (p: { q?: string; includeArchived?: boolean } = {}) => http.get<{ items: T.Employee[] }>(`${w}/employees${query(p)}`),
    employee: (id: string) => http.get<T.EmployeeDetail>(`${w}/employees/${id}`),
    createEmployee: (body: Body<"EmployeeCreateBody">) => http.post<T.Employee>(`${w}/employees`, body),
    updateEmployee: (id: string, body: Body<"EmployeeUpdateBody">) => http.patch<T.Employee>(`${w}/employees/${id}`, body),
    archiveEmployee: (id: string, archived: boolean) => http.post<T.Employee>(`${w}/employees/${id}/${archived ? "archive" : "unarchive"}`),
    assignEmployee: (id: string, body: Body<"EmployeeAssignmentsBody">) => http.put<T.EmployeeDetail>(`${w}/employees/${id}/assignments`, body),

    tasks: (p: { projectId?: string; assigneeId?: string; status?: string; q?: string; limit?: number; offset?: number } = {}) => http.get<T.Paged<T.TaskListItem>>(`${w}/tasks${query(p)}`),
    taskDependencies: () => http.get<{ items: T.TaskDependency[] }>(`${w}/tasks/dependencies`),
    task: (id: string) => http.get<T.TaskDetail>(`${w}/tasks/${id}`),
    createTask: (body: Body<"TaskCreateBody">) => http.post<T.Task>(`${w}/tasks`, body),
    updateTask: (id: string, body: Body<"TaskUpdateBody">) => http.patch<T.Task>(`${w}/tasks/${id}`, body),
    deleteTask: (id: string) => http.delete<unknown>(`${w}/tasks/${id}`),
    boards: () => http.get<{ items: T.BoardListItem[] }>(`${w}/boards`),
    board: (id: string) => http.get<T.BoardData>(`${w}/boards/${id}`),
    createBoard: (body: Body<"BoardBody">) => http.post<T.Board>(`${w}/boards`, body),
    updateBoard: (id: string, body: Body<"BoardBody">) => http.patch<T.Board>(`${w}/boards/${id}`, body),
    deleteBoard: (id: string) => http.delete<unknown>(`${w}/boards/${id}`),
    projectLabels: (projectId: string) => http.get<{ items: T.TaskLabel[] }>(`${w}/projects/${projectId}/labels`),
    createBoardLabel: (boardId: string, body: Body<"LabelBody">) => http.post<unknown>(`${w}/boards/${boardId}/labels`, body),
    updateBoardLabel: (boardId: string, name: string, body: Body<"LabelBody">) => http.patch<unknown>(`${w}/boards/${boardId}/labels/${encodeURIComponent(name)}`, body),
    deleteBoardLabel: (boardId: string, name: string) => http.delete<unknown>(`${w}/boards/${boardId}/labels/${encodeURIComponent(name)}`),
    setTaskLabels: (id: string, labelIds: string[]) => http.put<T.TaskDetail>(`${w}/tasks/${id}/labels`, { labelIds }),
    addComment: (taskId: string, body: string) => http.post<T.TaskComment>(`${w}/tasks/${taskId}/comments`, { body }),
    deleteComment: (id: string) => http.delete<unknown>(`${w}/task-comments/${id}`),
    addChecklistItem: (taskId: string, text: string) => http.post<T.ChecklistItem>(`${w}/tasks/${taskId}/checklist`, { text }),
    updateChecklistItem: (id: string, body: Body<"ChecklistPatchBody">) => http.patch<T.ChecklistItem>(`${w}/checklist/${id}`, body),
    deleteChecklistItem: (id: string) => http.delete<unknown>(`${w}/checklist/${id}`),
    createView: (boardId: string, body: { name: string; type: T.BoardView["type"]; config?: unknown; shared?: boolean }) => http.post<T.BoardView>(`${w}/boards/${boardId}/views`, body),
    updateView: (id: string, body: { name?: string; config?: unknown; shared?: boolean }) => http.patch<T.BoardView>(`${w}/views/${id}`, body),
    deleteView: (id: string) => http.delete<unknown>(`${w}/views/${id}`),
    setTaskDependencies: (id: string, dependsOnIds: string[]) => http.put<T.TaskDetail>(`${w}/tasks/${id}/dependencies`, { dependsOnIds }),

    conversations: (p: { projectId?: string; kind?: string; q?: string; includeArchived?: boolean; limit?: number; offset?: number } = {}) => http.get<T.Paged<T.ConversationListItem>>(`${w}/conversations${query(p)}`),
    conversation: (id: string) => http.get<T.ConversationDetail>(`${w}/conversations/${id}`),
    closeProviderSession: (conversationId: string, sessionId: string) => http.post<{ ok: boolean }>(`${w}/conversations/${conversationId}/sessions/${sessionId}/close`),
    createConversation: (body: Body<"ConversationCreateBody">) => http.post<T.Conversation>(`${w}/conversations`, body),
    updateConversation: (id: string, body: Body<"ConversationUpdateBody">) => http.patch<T.ConversationDetail>(`${w}/conversations/${id}`, body),
    deleteConversation: (id: string) => http.delete<unknown>(`${w}/conversations/${id}`),
    setParticipants: (id: string, employeeIds: string[]) => http.put<T.ConversationDetail>(`${w}/conversations/${id}/participants`, { employeeIds }),
    messages: (id: string, p: { before?: string; limit?: number } = {}) => http.get<{ items: T.Message[]; hasMore: boolean; asOfSeq: number }>(`${w}/conversations/${id}/messages${query(p)}`),
    sendMessage: (id: string, content: string, mentions?: string[]) => http.post<T.TurnResult>(`${w}/conversations/${id}/messages`, { content, ...(mentions?.length ? { mentions } : {}) }),
    runScenario: (id: string, scenario: Body<"ScenarioBody">["scenario"]) => http.post<T.TurnResult>(`${w}/conversations/${id}/scenarios`, { scenario }),
    executions: (p: { conversationId?: string; status?: string } = {}) => http.get<{ items: T.Execution[] }>(`${w}/executions${query(p)}`),
    cancelExecution: (id: string) => http.post<T.Execution>(`${w}/executions/${id}/cancel`),
    retryExecution: (id: string) => http.post<T.Execution>(`${w}/executions/${id}/retry`),
    blockers: (p: { conversationId?: string; status?: string } = {}) => http.get<{ items: T.Blocker[] }>(`${w}/blockers${query(p)}`),
    resolveBlocker: (id: string, answer: string) => http.post<T.Blocker>(`${w}/blockers/${id}/resolve`, { answer }),
    handoffs: (p: { conversationId?: string; projectId?: string } = {}) => http.get<{ items: T.Handoff[] }>(`${w}/handoffs${query(p)}`),

    crmSummary: () => http.get<T.CrmSummary>(`${w}/crm/summary`),
    crmStages: () => http.get<{ items: T.CrmStage[] }>(`${w}/crm/stages`),
    companies: (p: { q?: string; limit?: number; offset?: number } = {}) => http.get<T.Paged<T.CrmCompany>>(`${w}/crm/companies${query(p)}`),
    createCompany: (body: Body<"CompanyBody">) => http.post<T.CrmCompany>(`${w}/crm/companies`, body),
    updateCompany: (id: string, body: Body<"CompanyBody">) => http.put<T.CrmCompany>(`${w}/crm/companies/${id}`, body),
    deleteCompany: (id: string) => http.delete<unknown>(`${w}/crm/companies/${id}`),
    contacts: (p: { q?: string; limit?: number; offset?: number } = {}) => http.get<T.Paged<T.CrmContact>>(`${w}/crm/contacts${query(p)}`),
    createContact: (body: Body<"ContactBody">) => http.post<T.CrmContact>(`${w}/crm/contacts`, body),
    updateContact: (id: string, body: Body<"ContactBody">) => http.put<T.CrmContact>(`${w}/crm/contacts/${id}`, body),
    deleteContact: (id: string) => http.delete<unknown>(`${w}/crm/contacts/${id}`),
    opportunities: (p: { stageId?: string; limit?: number; offset?: number } = {}) => http.get<T.Paged<T.CrmOpportunity>>(`${w}/crm/opportunities${query(p)}`),
    createOpportunity: (body: Body<"OpportunityBody">) => http.post<T.CrmOpportunity>(`${w}/crm/opportunities`, body),
    updateOpportunity: (id: string, body: Body<"OpportunityBody">) => http.put<T.CrmOpportunity>(`${w}/crm/opportunities/${id}`, body),
    deleteOpportunity: (id: string) => http.delete<unknown>(`${w}/crm/opportunities/${id}`),

    opsKinds: () => http.get<{ items: T.OpsKind[] }>(`${w}/ops/kinds`),
    opsRecords: (p: { kind?: string; status?: string; q?: string; limit?: number; offset?: number } = {}) => http.get<T.Paged<T.OpsRecord>>(`${w}/ops/records${query(p)}`),
    createOpsRecord: (body: Body<"OpsBody">) => http.post<T.OpsRecord>(`${w}/ops/records`, body),
    updateOpsRecord: (id: string, body: Body<"OpsBody">) => http.put<T.OpsRecord>(`${w}/ops/records/${id}`, body),
    deleteOpsRecord: (id: string) => http.delete<unknown>(`${w}/ops/records/${id}`),
  };
}
export type WorkspaceApi = ReturnType<typeof workspaceApi>;
