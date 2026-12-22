import { useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { workspaceApi, type WorkspaceApi } from "@/shared/api/relay";
import type { Workspace } from "@/shared/api/types";
import { useRead, type Read, type ReadOptions } from "@/shared/lib/query";
import { RealtimeClient, type ConnectionState, type RealtimeEvent } from "@/shared/lib/realtime";

/** Pages that exist inside a workspace. The shell highlights the matching entry. */
export type AdminPage = "home" | "dsa" | "system-design" | "question-bank" | "question-studio" | "cluster-manager" | "labs" | "projects" | "boards" | "conversations" | "artifacts" | "work" | "teams" | "employees" | "team-activity" | "crm" | "operations" | "usage" | "settings" | "account" | "providers" | "agents" | "prompts" | "processes" | "system" | "appearance";

interface WorkspaceValue {
  id: string;
  workspace: Workspace;
  api: WorkspaceApi;
  realtime: RealtimeClient;
  connection: ConnectionState;
  /** Dev/demo controls (scenario selector) are on. */
  demoControls: boolean;
}

export const WorkspaceContext = React.createContext<WorkspaceValue | null>(null);

export function useWorkspace(): WorkspaceValue {
  const value = React.useContext(WorkspaceContext);
  if (!value) throw new Error("useWorkspace must be used inside the workspace shell");
  return value;
}

/** A read scoped to the current workspace: the key is prefixed so live events can invalidate by workspace. */
export function useWorkspaceRead<T>(key: readonly unknown[], load: (api: WorkspaceApi, signal: AbortSignal) => Promise<T>, options?: ReadOptions): Read<T> {
  const { id, api } = useWorkspace();
  return useRead<T>(["w", id, ...key], (signal) => load(api, signal), options);
}

/** Which cached reads a live event makes stale. Specific where it is cheap to be, broad otherwise. */
function staleKeys(event: RealtimeEvent): string[] {
  const t = event.type;
  if (t === "message.delta" || t === "execution.progress") return [];
  if (t === "artifact.draft.delta") return [];
  if (t.startsWith("artifact.")) return ["artifacts", "artifact", "conversation", "search"];
  if (t.startsWith("message.") || t.startsWith("conversation.")) return ["conversations", "conversation", "overview"];
  if (t.startsWith("execution.") || t.startsWith("blocker.") || t.startsWith("handoff.")) return ["conversations", "conversation", "executions", "overview", "tasks", "task", "employees", "employee", "activity"];
  if (t.startsWith("employee.")) return ["employees", "employee", "teams", "team", "overview", "project", "activity"];
  if (t.startsWith("task.")) return ["tasks", "task", "board", "projects", "project", "overview", "employee", "activity"];
  if (t.startsWith("context.")) return ["context", "activity", "overview"];
  if (t.startsWith("question.")) return ["questions", "overview", "activity"];
  return ["projects", "project", "teams", "team", "employees", "employee", "tasks", "crm", "ops", "usage", "overview", "activity", "conversations"];
}

/** Opens the workspace's WebSocket, keeps the query cache fresh from its events, and provides the workspace to the page tree. */
export function WorkspaceProvider({ workspace, demoControls, children }: { workspace: Workspace; demoControls: boolean; children: React.ReactNode }) {
  const queries = useQueryClient();
  const id = workspace.id;
  const api = React.useMemo(() => workspaceApi(id), [id]);
  const realtime = React.useMemo(() => new RealtimeClient(id), [id]);
  const [connection, setConnection] = React.useState<ConnectionState>(realtime.state);

  React.useEffect(() => {
    const pending = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const flush = () => {
      timer = null;
      for (const key of pending) void queries.invalidateQueries({ queryKey: ["w", id, key] });
      pending.clear();
    };
    const offEvent = realtime.onEvent((event) => {
      const keys = staleKeys(event);
      if (keys.length === 0) return;
      keys.forEach((k) => pending.add(k));
      if (!timer) timer = setTimeout(flush, 120); // a burst of events becomes one refresh
    });
    const offResync = realtime.onResync(() => { void queries.invalidateQueries({ queryKey: ["w", id] }); });
    const offState = realtime.onState((state) => {
      setConnection(state);
      if (state === "open") void queries.invalidateQueries({ queryKey: ["w", id] }); // anything missed while away
    });
    realtime.start();
    return () => { offEvent(); offResync(); offState(); if (timer) clearTimeout(timer); realtime.close(); };
  }, [realtime, queries, id]);

  const value = React.useMemo(() => ({ id, workspace, api, realtime, connection, demoControls }), [id, workspace, api, realtime, connection, demoControls]);
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
