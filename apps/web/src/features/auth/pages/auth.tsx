import { Check, Database, LogOut, Radio, ShieldCheck, Users } from "lucide-react";
import * as React from "react";
import { navigate } from "@ui/lib/router";
import { AuthFrame } from "@ui/ui/auth-frame";
import { AuthCard } from "@ui/ui/auth-shell";
import { Banner } from "@ui/ui/banner";
import { Button } from "@ui/ui/button";
import { Input } from "@ui/ui/input";
import { describeError, ApiError } from "@/shared/api/client";
import * as relay from "@/shared/api/relay";
import { Labeled } from "@/shared/components/labeled";
import { useSession } from "@/shared/lib/session";
import { Loading } from "@/shared/lib/ui";
import { DevAccounts } from "../components/dev-accounts";
import type { DevAccount } from "../lib/dev-accounts";

const points = [
  { icon: Users, title: "Hands-on Kubernetes practice", text: "Import exercises and work through them on disposable clusters." },
  { icon: Database, title: "Local-first", text: "Your questions and progress stay in KubeLab's local database." },
  { icon: ShieldCheck, title: "Private by default", text: "The service listens on loopback and uses server-side sessions." },
];

function Frame({ children }: { children: React.ReactNode }) {
  return <AuthFrame name="KubeLab" mark={Radio} headline="Learn Kubernetes by solving real problems" tagline="Practice on disposable clusters in your own workspace." points={points}>{children}</AuthFrame>;
}

/** Only same-site paths are followed after sign-in. */
const safeNext = (next: string | null) => (next && next.startsWith("/") && !next.startsWith("//") ? next : "/");

export function LoginPage({ search }: { search: URLSearchParams }) {
  const { accept, state } = useSession();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => { if (state.status === "setup") navigate("/setup", { replace: true }); if (state.status === "ready") navigate(safeNext(search.get("next")), { replace: true }); }, [state.status, search]);
  const signIn = async (creds: { email: string; password: string }) => {
    setBusy(true);
    setError(null);
    try {
      accept(await relay.auth.login(creds));
      navigate(safeNext(search.get("next")), { replace: true });
    } catch (e) {
      setError(e instanceof ApiError && e.status === 429 ? "Too many attempts. Wait a minute and try again." : describeError(e));
    } finally {
      setBusy(false);
    }
  };
  const submit = (event: React.FormEvent) => { event.preventDefault(); void signIn({ email, password }); };
  const quick = (a: DevAccount) => { setEmail(a.email); setPassword(a.password); void signIn({ email: a.email, password: a.password }); };
  return (
    <Frame>
      <AuthCard title="Sign in to KubeLab" description="Use the account for this KubeLab installation.">
        <form onSubmit={submit} className="grid gap-4">
          <DevAccounts onPick={quick} busy={busy} />
          {error && <Banner tone="danger" title="Could not sign in" description={error} />}
          <Labeled label="Email" htmlFor="email"><Input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus /></Labeled>
          <Labeled label="Password" htmlFor="password"><Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Labeled>
          <Button type="submit" loading={busy}>Sign in</Button>
          <Button type="button" variant="ghost" onClick={() => navigate("/signup")}>Create an account</Button>
        </form>
      </AuthCard>
    </Frame>
  );
}

/** First run: creates the owner account and the first workspace. Only works while no account exists. */
export function SetupPage() {
  const { accept, state } = useSession();
  const [form, setForm] = React.useState({ name: "", email: "", password: "", workspaceName: "" });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);
  React.useEffect(() => { if (state.status === "anonymous") navigate("/login", { replace: true }); if (state.status === "ready") navigate("/", { replace: true }); }, [state.status]);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const fields = error instanceof ApiError ? error.fieldErrors : {};
  const create = async (body: typeof form) => {
    setBusy(true);
    setError(null);
    try {
      accept(await relay.auth.setup({ ...body, workspaceName: body.workspaceName || undefined }));
      navigate("/", { replace: true });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const submit = (event: React.FormEvent) => { event.preventDefault(); void create(form); };
  const quick = (a: DevAccount) => { const next = { name: a.name, email: a.email, password: a.password, workspaceName: "" }; setForm(next); void create(next); };
  return (
    <Frame>
      <AuthCard title="Create your account" description="This is the owner account for this KubeLab installation. It stays on this machine.">
        <form onSubmit={submit} className="grid gap-4">
          <DevAccounts onPick={quick} busy={busy} />
          {error != null && Object.keys(fields).length === 0 && <Banner tone="danger" title="Could not create the account" description={describeError(error)} />}
          <Labeled label="Your name" htmlFor="name" error={fields.name}><Input id="name" required value={form.name} onChange={set("name")} autoComplete="name" autoFocus /></Labeled>
          <Labeled label="Email" htmlFor="email" error={fields.email}><Input id="email" type="email" required value={form.email} onChange={set("email")} autoComplete="username" /></Labeled>
          <Labeled label="Password" htmlFor="password" error={fields.password} hint="At least 10 characters."><Input id="password" type="password" required minLength={10} value={form.password} onChange={set("password")} autoComplete="new-password" /></Labeled>
          <Labeled label="KubeLab workspace" htmlFor="workspace" error={fields.workspaceName} hint="Optional. Blank creates a workspace named My KubeLab."><Input id="workspace" value={form.workspaceName} onChange={set("workspaceName")} /></Labeled>
          <Button type="submit" loading={busy}>Create account</Button>
        </form>
      </AuthCard>
    </Frame>
  );
}

/** Public signup entry: creates the installation owner only on an empty KubeLab database. */
export function SignupPage() {
  const { state } = useSession();
  React.useEffect(() => { if (state.status === "ready") navigate("/", { replace: true }); }, [state.status]);
  if (state.status === "loading") return <Loading shape="form" label="Checking this installation" page />;
  if (state.status === "setup") return <SetupPage />;
  if (state.status === "ready") return <Loading shape="form" label="Opening KubeLab" page />;
  return <Frame><AuthCard title="Account already exists" description="This installation has already been set up. Public registration is disabled; sign in with its owner account."><Button onClick={() => navigate("/login", { replace: true })}>Go to sign in</Button></AuthCard></Frame>;
}

/** A small, explicit sign-out destination so users can confirm the session ended. */
export function LogoutPage() {
  const { state, signOut } = useSession();
  const [complete, setComplete] = React.useState(state.status === "anonymous" || state.status === "setup");
  const started = React.useRef(false);
  React.useEffect(() => {
    if (state.status === "ready" && !started.current) {
      started.current = true;
      void signOut().finally(() => setComplete(true));
    } else if (state.status === "anonymous" || state.status === "setup") {
      setComplete(true);
    }
  }, [state.status, signOut]);
  if (!complete) return <Loading shape="form" label="Signing out" page />;
  return <Frame><AuthCard title="You’re signed out" description="Your KubeLab session has ended."><div className="grid gap-3"><p className="flex items-center gap-2 text-sm text-muted-foreground"><Check className="size-4" /> Sign out complete</p><Button onClick={() => navigate("/login", { replace: true })}><LogOut /> Sign in again</Button></div></AuthCard></Frame>;
}
