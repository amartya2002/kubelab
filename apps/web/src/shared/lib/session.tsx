import { clearDrafts } from "@/shared/hooks/use-draft";
import { useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { ApiError, onUnauthorized, setCsrfToken } from "@/shared/api/client";
import * as relay from "@/shared/api/relay";
import { setErrorUser } from "./observability";
import type { AuthState, User, Workspace } from "@/shared/api/types";

type State =
  | { status: "loading" }
  | { status: "setup" }
  | { status: "anonymous" }
  | { status: "ready"; user: User; workspaces: Workspace[] };

interface SessionValue {
  state: State;
  /** Re-reads who is signed in (after creating a workspace, changing the profile, a 401). */
  refresh: () => Promise<void>;
  /** Called with the answer of login or setup. */
  accept: (auth: AuthState) => void;
  signOut: () => Promise<void>;
}

const Context = React.createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<State>({ status: "loading" });
  const queries = useQueryClient();
  // Nothing read for one person may be shown to the next: signed out, by choice or by the server, drops the whole cache.
  React.useEffect(() => { if (state.status === "anonymous" || state.status === "setup") { queries.clear(); clearDrafts(); setCsrfToken(""); } }, [state.status, queries]);
  React.useEffect(() => { setErrorUser(state.status === "ready" ? { userId: state.user.id, email: state.user.email, name: state.user.name } : null); }, [state]);

  const accept = React.useCallback((auth: AuthState) => {
    setCsrfToken(auth.csrfToken);
    setState({ status: "ready", user: auth.user, workspaces: auth.workspaces });
  }, []);

  const refresh = React.useCallback(async () => {
    try {
      accept(await relay.auth.me());
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) throw error;
      const { setupRequired } = await relay.auth.status();
      setState({ status: setupRequired ? "setup" : "anonymous" });
    }
  }, [accept]);

  React.useEffect(() => { void refresh().catch(() => setState({ status: "anonymous" })); }, [refresh]);

  // A call the server refuses as signed-out, or coming back to the tab after a while, re-checks the session, so a
  // sign-out done elsewhere (another tab, "sign out other devices") ends this screen too.
  React.useEffect(() => {
    let last = Date.now();
    const check = () => { last = Date.now(); void refresh().catch(() => undefined); };
    const onVisible = () => { if (document.visibilityState === "visible" && Date.now() - last > 30_000) check(); };
    const off = onUnauthorized(check);
    document.addEventListener("visibilitychange", onVisible);
    return () => { off(); document.removeEventListener("visibilitychange", onVisible); };
  }, [refresh]);

  const signOut = React.useCallback(async () => {
    await relay.auth.logout().catch(() => undefined);
    setState({ status: "anonymous" });
  }, []);

  return <Context.Provider value={{ state, refresh, accept, signOut }}>{children}</Context.Provider>;
}

export function useSession(): SessionValue {
  const value = React.useContext(Context);
  if (!value) throw new Error("useSession must be used inside <SessionProvider>");
  return value;
}
