import * as React from "react";
import { toast } from "sonner";
import { Bot, Braces, Check, ChevronDown, FolderOpen, RefreshCw, Sparkles, Terminal, Trash2 } from "lucide-react";
import { navigate } from "@ui/lib/router";
import { Badge } from "@ui/ui/badge";
import { Banner } from "@ui/ui/banner";
import { Button } from "@ui/ui/button";
import { Input } from "@ui/ui/input";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { Switch } from "@ui/ui/switch";
import { Textarea } from "@ui/ui/textarea";
import { ApiError, describeError } from "@/shared/api/client";
import * as relay from "@/shared/api/relay";
import type { Provider } from "@/shared/api/types";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { Choice } from "@/shared/components/choice";
import { Labeled } from "@/shared/components/labeled";
import { effortLabel, effortsFor, relativeTime, shortDate } from "@/shared/lib/format";
import { useRead } from "@/shared/lib/query";
import { useSession } from "@/shared/lib/session";
import { ErrorNotice, Loading, useAction } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";
import { DangerZone, SettingsRow, SettingsSection } from "@/shared/patterns/settings";

const DEFAULT = "default";

/** Runs `save`, shows the server's field errors under the fields, and a toast on success. */
function useSave() {
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const save = async (work: () => Promise<unknown>, success: string) => {
    setBusy(true);
    setErrors({});
    try { await work(); toast.success(success); return true; }
    catch (e) { if (e instanceof ApiError && Object.keys(e.fieldErrors).length) setErrors(e.fieldErrors); else toast.error(describeError(e)); return false; }
    finally { setBusy(false); }
  };
  return { errors, busy, save };
}

function WorkspaceTab() {
  const { workspace, api } = useWorkspace();
  const { refresh } = useSession();
  const providers = useWorkspaceRead(["providers"], (a) => a.providers());
  const settings = (workspace.settings ?? {}) as { defaultProvider?: string; defaultModel?: string; defaultEffort?: string };
  const [f, setF] = React.useState({ name: workspace.name, description: workspace.description, provider: settings.defaultProvider || DEFAULT, model: settings.defaultModel || DEFAULT, effort: settings.defaultEffort || DEFAULT });
  const { errors, busy, save } = useSave();
  const provider = providers.data?.providers.find((p) => p.id === f.provider);
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <form onSubmit={(e) => { e.preventDefault(); void save(async () => { await api.update({ name: f.name, description: f.description, defaultProvider: f.provider === DEFAULT ? "" : f.provider, defaultModel: f.model === DEFAULT ? "" : f.model, defaultEffort: f.effort === DEFAULT ? undefined : (f.effort as "low") }); await refresh(); }, "Workspace saved"); }}>
        <SettingsSection title="Workspace details" description="Name and defaults used when a project or conversation does not specify them." actions={<Button size="sm" type="submit" loading={busy}>Save changes</Button>}>
          <SettingsRow label="Name" description={errors.name || "Shown throughout Relay."} htmlFor="ws-name"><Input className="w-full sm:w-64" id="ws-name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></SettingsRow>
          <SettingsRow label="Description" description={errors.description || "A short description for this workspace."} htmlFor="ws-desc"><Textarea className="w-full sm:w-64" id="ws-desc" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></SettingsRow>
          <SettingsRow label="Default AI tool" description="Used when a project or conversation has no provider choice."><Choice className="w-full sm:w-64" aria-label="Default AI tool" value={f.provider} onChange={(v) => setF({ ...f, provider: v, model: DEFAULT })} options={[{ value: DEFAULT, label: "Not set" }, ...(providers.data?.providers ?? []).map((p) => ({ value: p.id, label: p.name, disabled: !p.implemented }))]} /></SettingsRow>
          <SettingsRow label="Default model" description={errors.defaultModel || "Provider default lets the selected tool decide."}><Choice className="w-full sm:w-64" aria-label="Default model" value={f.model} disabled={!provider} onChange={(v) => setF({ ...f, model: v, effort: DEFAULT })} options={[{ value: DEFAULT, label: "Provider default" }, ...(provider?.models ?? []).map((m) => ({ value: m.id, label: m.name }))]} /></SettingsRow>
          <SettingsRow label="Default effort" description={errors.defaultEffort || "Higher effort takes longer and can produce deeper results."}><Choice className="w-full sm:w-64" aria-label="Default effort" value={f.effort} onChange={(v) => setF({ ...f, effort: v })} options={[{ value: DEFAULT, label: "Not set" }, ...effortsFor(provider, f.model === DEFAULT ? "" : f.model).map((e) => ({ value: e, label: effortLabel(e) }))]} /></SettingsRow>
        </SettingsSection>
      </form>
      <DangerZone>
        <SettingsRow label="Delete workspace" description="Permanently deletes projects, teams, conversations, and agent history.">
          <ConfirmButton size="sm" variant="destructive" title={`Delete “${workspace.name}”?`} description="This cannot be undone. All workspace data will be permanently deleted." confirmLabel="Delete workspace" destructive requireText={workspace.name} onConfirm={async () => { await api.deleteWorkspace(); await refresh(); navigate("/"); }}>Delete workspace</ConfirmButton>
        </SettingsRow>
      </DangerZone>
    </div>
  );
}

function AccountTab() {
  const { state, refresh } = useSession();
  const user = state.status === "ready" ? state.user : null;
  const [profile, setProfile] = React.useState({ name: user?.name ?? "", email: user?.email ?? "" });
  const [pw, setPw] = React.useState({ currentPassword: "", newPassword: "" });
  const p = useSave();
  const w = useSave();
  const sessions = useRead(["auth-sessions"], () => relay.auth.sessions());
  const { run } = useAction();
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <form onSubmit={(e) => { e.preventDefault(); void p.save(async () => { await relay.auth.updateProfile(profile); await refresh(); }, "Profile saved"); }}>
        <SettingsSection title="Profile" description="Your name and email address." actions={<Button size="sm" type="submit" loading={p.busy}>Save profile</Button>}>
          <SettingsRow label="Name" description={p.errors.name || "Shown to people in Relay."} htmlFor="pf-name"><Input className="w-full sm:w-64" id="pf-name" required value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></SettingsRow>
          <SettingsRow label="Email" description={p.errors.email || "Used for signing in."} htmlFor="pf-email"><Input className="w-full sm:w-64" id="pf-email" type="email" required value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} /></SettingsRow>
        </SettingsSection>
      </form>
      <form onSubmit={(e) => { e.preventDefault(); void w.save(async () => { await relay.auth.changePassword(pw); setPw({ currentPassword: "", newPassword: "" }); sessions.reload(); }, "Password changed"); }}>
        <SettingsSection title="Password" description="Changing it signs out your other sessions." actions={<Button size="sm" type="submit" loading={w.busy}>Change password</Button>}>
          <SettingsRow label="Current password" description={w.errors.currentPassword} htmlFor="pw-cur"><Input className="w-full sm:w-64" id="pw-cur" type="password" autoComplete="current-password" required value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></SettingsRow>
          <SettingsRow label="New password" description={w.errors.newPassword || "At least 10 characters."} htmlFor="pw-new"><Input className="w-full sm:w-64" id="pw-new" type="password" autoComplete="new-password" required minLength={10} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></SettingsRow>
        </SettingsSection>
      </form>
      <SettingsSection title="Sessions" description="Where you are signed in. Sessions expire on their own and can be revoked here." actions={<Button size="sm" variant="outline" onClick={() => run(async () => { await relay.auth.revokeOthers(); sessions.reload(); }, "Other sessions signed out")}>Sign out others</Button>}>
        {sessions.loading && !sessions.data ? <Loading shape="rows" /> : (
          <ul className="divide-y divide-border/60">
            {(sessions.data?.sessions ?? []).map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-4 py-3 text-[13px]" data-testid="session-row">
                <div className="min-w-0 flex-1"><div className="truncate font-medium">{s.userAgent || "Unknown device"}</div><div className="text-xs text-muted-foreground">Active {relativeTime(s.lastSeenAt)} · expires {shortDate(s.expiresAt)}</div></div>
                {s.current ? <Badge variant="success">This device</Badge> : <Button size="sm" variant="outline" onClick={() => run(async () => { await relay.auth.revokeSession(s.id); sessions.reload(); }, "Session revoked")}>Revoke</Button>}
              </li>
            ))}
          </ul>
        )}
      </SettingsSection>
    </div>
  );
}

function statusOf(p: Provider): { tone: "success" | "neutral" | "warning"; label: string; help: string } {
  if (p.available) return { tone: "success", label: "Available", help: p.simulated ? "Always ready. Nothing to install." : "Found on this computer. Employees can use it now." };
  if (!p.config.enabled) return { tone: "neutral", label: "Disabled", help: "You turned this off. Switch it on to let employees use it." };
  if (!p.installed) return { tone: "warning", label: "Not installed", help: `Relay could not find the “${p.binary}” app on this computer. Install it and sign in to it, then reload this page.` };
  return { tone: "warning", label: "Setup required", help: p.reason || "This tool cannot run right now." };
}

function ProviderIcon({ id }: { id: string }) {
  const Icon = id === "claude-code" ? Sparkles : id === "codex" ? Braces : id === "opencode" ? Terminal : Bot;
  return <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-border/70 bg-muted/50 text-muted-foreground"><Icon className="size-4" /></span>;
}

function ProviderCard({ provider, onSaved }: { provider: Provider; onSaved: () => void }) {
  const { api } = useWorkspace();
  const initial = { enabled: provider.config.enabled, defaultModel: provider.config.defaultModel || DEFAULT, defaultEffort: provider.config.defaultEffort || DEFAULT };
  const [f, setF] = React.useState(initial);
  const [saved, setSaved] = React.useState(initial);
  const [expanded, setExpanded] = React.useState(false);
  const [recentlySaved, setRecentlySaved] = React.useState(false);
  const { errors, busy, save } = useSave();
  const s = statusOf(provider);
  const dirty = f.enabled !== saved.enabled || f.defaultModel !== saved.defaultModel || f.defaultEffort !== saved.defaultEffort;
  const detailsId = `provider-details-${provider.id}`;
  const toggle = (enabled: boolean) => setF((current) => ({ ...current, enabled }));
  const saveProvider = async () => {
    const didSave = await save(async () => {
      await api.updateProvider(provider.id, { enabled: f.enabled, defaultModel: f.defaultModel === DEFAULT ? "" : f.defaultModel, defaultEffort: f.defaultEffort === DEFAULT ? undefined : (f.defaultEffort as "low"), executablePath: provider.config.executablePath });
      onSaved();
    }, `${provider.name} saved`);
    if (didSave) {
      setSaved(f);
      setRecentlySaved(true);
      window.setTimeout(() => setRecentlySaved(false), 2200);
    }
  };
  return (
    <article className="overflow-hidden rounded-xl border border-border/70 bg-card transition-colors hover:border-border hover:bg-muted/20 motion-reduce:transition-none" data-expanded={expanded} data-testid="provider-card" data-provider={provider.id}>
      <div className="flex items-center gap-3 px-4 py-3.5">
        <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-2" aria-expanded={expanded} aria-controls={detailsId} onClick={() => setExpanded((open) => !open)}>
          <ProviderIcon id={provider.id} />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-medium">{provider.name}</span>
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><span className={`size-1.5 rounded-full ${s.tone === "success" ? "bg-success" : s.tone === "warning" ? "bg-warning" : "bg-muted-foreground/50"}`} />{s.label}</span>
            </span>
            <span className="mt-0.5 block truncate text-xs text-muted-foreground">{provider.description}</span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 data-[expanded=true]:rotate-180 motion-reduce:transition-none" data-expanded={expanded} />
        </button>
        <Switch id={`en-${provider.id}`} size="sm" aria-label={`Allow ${provider.name} use`} checked={f.enabled} onClick={(event) => event.stopPropagation()} onCheckedChange={toggle} />
      </div>
      <div id={detailsId} aria-hidden={!expanded} className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-200 data-[expanded=true]:grid-rows-[1fr] motion-reduce:transition-none" data-expanded={expanded}>
        <div className="min-h-0 overflow-hidden">
          <div className="border-t border-border/60 px-4 pb-4 pt-1">
            <SettingsRow label="Default model" description={errors.defaultModel || "Tool default lets the provider decide."}><Choice className="w-full sm:w-64" aria-label={`${provider.name} default model`} value={f.defaultModel} onChange={(v) => setF({ ...f, defaultModel: v, defaultEffort: DEFAULT })} options={[{ value: DEFAULT, label: "Tool default" }, ...provider.models.map((m) => ({ value: m.id, label: m.name }))]} /></SettingsRow>
            <SettingsRow label="Thinking effort" description={errors.defaultEffort || s.help}><Choice className="w-full sm:w-64" aria-label={`${provider.name} default effort`} value={f.defaultEffort} onChange={(v) => setF({ ...f, defaultEffort: v })} options={[{ value: DEFAULT, label: "Not set" }, ...effortsFor(provider, f.defaultModel === DEFAULT ? "" : f.defaultModel).map((e) => ({ value: e, label: effortLabel(e) }))]} /></SettingsRow>
            <div className="flex items-center justify-end gap-2 border-t border-border/60 pt-3">
              {recentlySaved && <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Check className="size-3.5 text-success" />Saved</span>}
              {dirty && <Button size="sm" loading={busy} onClick={() => void saveProvider()}>Save changes</Button>}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

/** How fast Mock Provider "types". */
function MockSpeed() {
  const settings = useRead(["app-settings"], () => relay.app.settings());
  const { run } = useAction();
  if (!settings.data) return null;
  return (
    <div className="grid gap-1.5 rounded-xl border-hair bg-card p-4 sm:max-w-sm">
      <Labeled label="Mock Provider response speed" hint="How quickly Mock Provider replies appear. Higher effort levels take a little longer."><Choice aria-label="Mock Provider response speed" value={settings.data.mockSpeed ?? "normal"} onChange={(v) => run(async () => { await relay.app.saveSettings({ ...settings.data!, mockSpeed: v as "slow" }); settings.reload(); }, "Speed saved")} options={[{ value: "slow", label: "Slow" }, { value: "normal", label: "Normal" }, { value: "fast", label: "Fast" }]} /></Labeled>
    </div>
  );
}

function ProvidersTab() {
  const providers = useWorkspaceRead(["providers"], (a) => a.providers());
  if (providers.loading && !providers.data) return <Loading shape="cards" />;
  if (!providers.data) return <ErrorNotice error={providers.error} onRetry={providers.reload} />;
  const real = providers.data.providers.filter((p) => !p.simulated);
  const mock = providers.data.providers.filter((p) => p.simulated);
  const ready = real.filter((p) => p.available).length;
  return (
    <div className="flex max-w-4xl flex-col gap-8">
      <section className="grid gap-4" aria-label="AI providers" data-testid="providers-real">
        {ready === 0 && <Banner tone="warning" title="No real AI tool is ready" description="Install and sign in to at least one of the tools below to get real work done. Until then you can still try Relay with Mock Provider further down." />}
        {real.map((p) => <ProviderCard key={p.id} provider={p} onSaved={providers.reload} />)}
      </section>
      <section className="grid gap-3" aria-label="Mock Provider" data-testid="providers-mock">
        <div>
          <h2 className="text-base font-semibold">Mock Provider</h2>
          <p className="text-[13px] text-muted-foreground">Nothing real happens here. Employees follow a script so you can explore Relay safely. No AI is called, no files are touched, and any token or cost numbers are made up.</p>
        </div>
        {mock.map((p) => <ProviderCard key={p.id} provider={p} onSaved={providers.reload} />)}
        <MockSpeed />
        <p className="text-xs text-muted-foreground">Usage from Mock Provider is always labelled “simulated” on the Usage page and is never mixed with real usage.</p>
      </section>
      <ProviderStorageSection />
    </div>
  );
}

function ProviderStorageSection() {
  const storage = useRead(["provider-storage"], () => relay.app.storageProviders());
  const { run, isBusy } = useAction();
  if (storage.loading && !storage.data) return <SettingsSection title="Local storage" description="Provider-owned files on this computer."><div className="p-4"><Loading shape="rows" /></div></SettingsSection>;
  if (!storage.data) return <ErrorNotice error={storage.error} onRetry={storage.reload} />;
  return (
    <SettingsSection title="Local storage" description="Inspect provider disk usage. Cache cleanup never removes sessions, memory, credentials, or configuration.">
      {storage.data.providers.map((p) => (
        <SettingsRow key={p.providerId} label={<span className="flex items-center gap-2">{p.providerName}<span className="text-xs font-normal text-muted-foreground">{bytes(p.totalBytes)} total</span></span>} description={<>{p.rootExists ? p.root : "Storage directory not created yet."}<details className="mt-2"><summary className="cursor-pointer">Show managed paths</summary><ul className="mt-2 grid gap-1 font-mono">{p.paths.map((path) => <li key={path.path}><span className={path.clearable ? "text-foreground" : undefined}>{path.name}: {path.path} · {bytes(path.bytes)}{path.clearable ? " · clearable" : " · protected"}</span></li>)}</ul></details></>}>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className="mr-1 text-xs text-muted-foreground">Cache {bytes(p.cacheBytes)} · Protected {bytes(p.protectedBytes)}</span>
            <Button size="sm" variant="outline" disabled={!p.canOpen || isBusy(`open-${p.providerId}`)} onClick={() => run(async () => { await relay.app.storageOpen(p.providerId); }, `${p.providerName} folder opened`, `open-${p.providerId}`)}><FolderOpen /> Open</Button>
            <Button size="sm" variant="outline" disabled={isBusy(`scan-${p.providerId}`)} loading={isBusy(`scan-${p.providerId}`)} onClick={() => run(async () => { const next = await relay.app.storageScan(p.providerId); storage.mutate((current) => current ? { providers: current.providers.map((item) => item.providerId === p.providerId ? next.provider : item) } : current); }, "Storage size refreshed", `scan-${p.providerId}`)}><RefreshCw /> Refresh</Button>
            <ConfirmButton size="sm" variant="destructive" disabled={!p.canClear} title={`Clear ${p.providerName} cache?`} description={`This removes ${bytes(p.cacheBytes)} from declared cache paths. Sessions, memory, credentials, and configuration stay untouched.`} confirmLabel="Clear cache" destructive onConfirm={async () => { await run(async () => { await relay.app.storageClearCache(p.providerId); storage.reload(); }, `${p.providerName} cache cleared`, `clear-${p.providerId}`); }}><Trash2 /> Clear cache</ConfirmButton>
          </div>
        </SettingsRow>
      ))}
    </SettingsSection>
  );
}

/** Development only: run the backend's scripted scenarios in a conversation of the current workspace. */
function DemoScenarios() {
  const { id, api } = useWorkspace();
  const convs = useWorkspaceRead(["conversations", "demo-options"], (a) => a.conversations({ kind: "project", limit: 100 }));
  const scenarios = useWorkspaceRead(["scenarios"], (a) => a.scenarios());
  const [conv, setConv] = React.useState("");
  const { run, isBusy } = useAction();
  return (
    <SettingsSection title="Demo scenarios" description="Development only. Runs a scripted scenario in a conversation, using Mock Provider.">
      <div className="grid gap-3 p-4">
        <Labeled label="Conversation"><Choice aria-label="Conversation" value={conv} onChange={setConv} placeholder="Choose a project conversation" options={(convs.data?.items ?? []).map((c) => ({ value: c.id, label: c.title }))} /></Labeled>
        <div className="flex flex-wrap gap-2">{(scenarios.data?.scenarios ?? []).map((s) => <Button key={s.id} size="sm" variant="outline" disabled={!conv} loading={isBusy(s.id)} title={s.description} onClick={() => run(async () => { await api.runScenario(conv, s.id as "single"); navigate(`/w/${id}/conversations/${conv}`); }, undefined, s.id)}>{s.letter}. {s.name}</Button>)}</div>
      </div>
    </SettingsSection>
  );
}

const PROMPT_ORDER = ["summary", "handoff", "decision", "report", "shutdown", "custom"];

function PromptsTab() {
  const { api } = useWorkspace();
  const prompts = useWorkspaceRead(["prompts"], (a) => a.prompts());
  const [edits, setEdits] = React.useState<Record<string, string>>({});
  const [openId, setOpenId] = React.useState<string | null>(null);
  const { run, isBusy } = useAction();
  if (prompts.loading && !prompts.data) return <Loading shape="cards" />;
  if (!prompts.data) return <ErrorNotice error={prompts.error} onRetry={prompts.reload} />;
  const items = PROMPT_ORDER.map((id) => prompts.data!.items.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p);
  const drop = (id: string) => setEdits((cur) => Object.fromEntries(Object.entries(cur).filter(([k]) => k !== id)));
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <div className="overflow-hidden rounded-lg border-hair bg-transparent">
        <div className="divide-y divide-border/60">
          {items.map((p) => {
            const value = edits[p.id] ?? p.prompt;
            const open = openId === p.id;
            const editable = p.id !== "custom";
            const dirty = editable && value !== p.prompt;
            const contentId = `prompt-editor-${p.id}`;
            return (
              <article key={p.id} className="overflow-hidden" aria-label={p.label} data-testid="prompt-card">
                <button type="button" aria-expanded={open} aria-controls={contentId} onClick={() => setOpenId(open ? null : p.id)} className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{p.label}</span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{p.description}</span></span>
                  {dirty && <span className="size-1.5 shrink-0 rounded-full bg-brand" aria-hidden="true" />}
                  <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
                </button>
                {open && <div id={contentId} className="grid gap-4 border-t border-border/60 bg-muted/10 p-4">
                  <Textarea aria-label={`${p.label} prompt`} rows={6} autoFocus value={value} onChange={(e) => setEdits({ ...edits, [p.id]: e.target.value })} placeholder={p.id === "custom" ? "Write your own instruction each time." : undefined} />
                  <footer className="flex flex-wrap justify-end gap-2">
                    {editable && <><Button size="sm" disabled={!dirty || !value.trim()} loading={isBusy(`save-${p.id}`)} onClick={() => run(async () => { await api.savePrompt(p.id, value); drop(p.id); prompts.reload(); }, "Prompt updated", `save-${p.id}`)}>Save changes</Button><Button size="sm" variant="outline" disabled={!p.customized && !dirty} loading={isBusy(`reset-${p.id}`)} onClick={() => run(async () => { await api.resetPrompt(p.id); drop(p.id); prompts.reload(); }, "Prompt reset", `reset-${p.id}`)}>Reset</Button></>}
                  </footer>
                </div>}
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function ProcessesTab() {
  const system = useRead(["system"], () => relay.app.system(), { refetchEveryMs: 4_000 });
  const sys = system.data;
  if (!sys) return <Loading shape="rows" />;
  return (
    <div className="flex max-w-3xl flex-col gap-8">
        <SettingsSection title="Agent manager" description={`CLI processes started by this Relay instance (${sys.processes.length} running). Updates every 4 seconds.`} actions={sys.processes.length > 0 ? <ConfirmButton size="sm" variant="destructive" title="Terminate all agent processes?" description="This stops every managed CLI process and its current execution." confirmLabel="Terminate all" onConfirm={async () => { await Promise.all(sys.processes.map((p) => relay.app.terminateProcess(p.id))); system.reload(); }}>Terminate all</ConfirmButton> : undefined}>
          {sys.processes.length === 0 ? <p className="p-4 text-[13px] text-muted-foreground">No provider CLI sessions are open.</p> : <ul className="divide-y divide-border/60">{sys.processes.map((p) => <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-[13px]" data-testid="managed-process"><div className="min-w-0 flex-1"><div className="font-medium">{p.provider} · PID {p.pid} · Port {p.port || "—"} · up {relativeTime(p.startedAt).replace(/ ago$/, "")}</div><div className="truncate text-xs text-muted-foreground" title={p.command}>{p.command}</div><div className="truncate text-xs text-muted-foreground">Agent: {p.employee || "Unknown"} · Conversation: {p.conversationId || "Unknown"}</div><div className="truncate text-xs text-muted-foreground" title={p.directory}>{p.directory}</div></div><ConfirmButton size="sm" variant="destructive" title="Terminate provider process?" description="This stops the managed CLI session and its current execution." confirmLabel="Terminate" onConfirm={async () => { await relay.app.terminateProcess(p.id); system.reload(); }}>Terminate</ConfirmButton></li>)}</ul>}
        </SettingsSection>
    </div>
  );
}

function GeneralTab() {
  const { refresh, state } = useSession();
  const settings = useRead(["app-settings"], () => relay.app.settings());
  const system = useRead(["system"], () => relay.app.system(), { refetchEveryMs: 10_000 });
  const [f, setF] = React.useState<{ idle: string; editor: string; demo: boolean; sessionMode: "persistent" | "resume" } | null>(null);
  React.useEffect(() => { if (settings.data && !f) setF({ idle: String(settings.data.idleShutdownMinutes), editor: settings.data.defaultEditor, demo: settings.data.demoControls, sessionMode: settings.data.sessionMode ?? "persistent" }); }, [settings.data, f]);
  const { errors, busy, save } = useSave();
  const { run, isBusy } = useAction();
  const hasDemo = state.status === "ready" && state.workspaces.some((w) => w.isDemo);
  if (!settings.data || !f) return settings.error ? <ErrorNotice error={settings.error} onRetry={settings.reload} /> : <Loading shape="form" />;
  const sys = system.data;
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <form onSubmit={(e) => { e.preventDefault(); void save(async () => { await relay.app.saveSettings({ idleShutdownMinutes: Number(f.idle) || 0, defaultEditor: f.editor as "vscode", demoControls: f.demo, sessionMode: f.sessionMode }); settings.reload(); }, "Settings saved"); }}>
        <SettingsSection title="General" description="Settings for this Relay installation." actions={<Button size="sm" type="submit" loading={busy}>Save settings</Button>}>
          <SettingsRow label="Idle shutdown (minutes)" description={errors.idleShutdownMinutes || "0 keeps Relay running. Closing Relay disconnects the UI and stops active executions."} htmlFor="idle"><Input className="w-full sm:w-64" id="idle" type="number" min={0} max={1440} value={f.idle} onChange={(e) => setF({ ...f, idle: e.target.value })} /></SettingsRow>
          <SettingsRow label="Default editor" description={errors.defaultEditor || "Used when opening a project."}><Choice className="w-full sm:w-64" aria-label="Default editor" value={f.editor} onChange={(v) => setF({ ...f, editor: v })} options={[{ value: "vscode", label: "VS Code" }, { value: "cursor", label: "Cursor" }, { value: "zed", label: "Zed" }]} /></SettingsRow>
          <SettingsRow label="Agent session mode" description="Persistent keeps one provider runtime per conversation. Resume releases it after each turn."><Choice className="w-full sm:w-64" aria-label="Agent session mode" value={f.sessionMode} onChange={(v) => setF({ ...f, sessionMode: v as "persistent" | "resume" })} options={[{ value: "persistent", label: "Persistent (recommended)" }, { value: "resume", label: "Resume per turn" }]} /></SettingsRow>
          <SettingsRow label="Demo controls" description="Shows scripted scenarios for development and demos."><Switch id="demo" aria-label="Demo controls" checked={f.demo} onCheckedChange={(v: boolean) => setF({ ...f, demo: v })} /></SettingsRow>
        </SettingsSection>
      </form>
      {settings.data.demoControls && <DemoScenarios />}
      <SettingsSection title="Service" description="The local Relay service this page is talking to.">
        {sys ? <dl className="grid gap-x-6 gap-y-2 p-4 text-[13px] sm:grid-cols-2" data-testid="system-info">{[["Version", sys.version], ["Address", sys.addr], ["Process ID", String(sys.pid)], ["Started", relativeTime(sys.startedAt)], ["Connected clients", String(sys.connectedClients)], ["Running executions", String(sys.activeExecutions)], ["Schema version", String(sys.schemaVersion)]].map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-border/40 py-1"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl> : <Loading shape="rows" />}
      </SettingsSection>
      {sys && <>
        <SettingsSection title="Runtime metrics" description="Current Relay process and host memory. Updates every 10 seconds.">
          <dl className="grid gap-x-6 gap-y-2 p-4 text-[13px] sm:grid-cols-2">
            {[["Relay RSS", bytes(sys.metrics.rssBytes)], ["Heap allocated", bytes(sys.metrics.heapAllocBytes)], ["Heap reserved", bytes(sys.metrics.heapSysBytes)], ["Host RAM", bytes(sys.metrics.systemRamBytes)], ["Goroutines", String(sys.metrics.goroutines)]].map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-border/40 py-1"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium tabular-nums">{v}</dd></div>)}
          </dl>
        </SettingsSection>
      </>}
      <SettingsSection title="Sample data" description="Lumen Corp opens automatically on first run. You can remove it or restore it here.">
        <div className="flex flex-wrap items-center gap-3 p-4">
          <Button variant="outline" disabled={hasDemo} loading={isBusy("seed")} onClick={() => run(async () => { const r = await relay.app.seedDemo(); await refresh(); navigate(`/w/${r.workspaceId}/home`); }, "Demo workspace created", "seed")}>Load demo data</Button>
          <ConfirmButton variant="outline" disabled={!hasDemo} title="Remove the demo workspace?" description="Deletes the demo company and everything in it. Your own workspaces are not touched." confirmLabel="Remove demo data" destructive onConfirm={async () => { await relay.app.resetDemo(); await refresh(); navigate("/"); }}>Remove demo data</ConfirmButton>
          {hasDemo ? <span className="text-xs text-muted-foreground">A demo workspace exists.</span> : <span className="text-xs text-muted-foreground">No demo workspace.</span>}
        </div>
      </SettingsSection>
    </div>
  );
}

function bytes(value: number): string { if (!value) return "Unavailable"; const units = ["B", "KB", "MB", "GB"]; let n = value; let i = 0; while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; } return `${n.toFixed(i ? 1 : 0)} ${units[i]}`; }

const Section = ({ title, description, children }: { title: string; description: string; children: React.ReactNode }) => (
  <PageContainer><PageHeader title={title} description={description} />{children}</PageContainer>
);

export const SettingsPage = () => <Section title="Workspace" description="Name and default AI tool."><WorkspaceTab /></Section>;
export const AccountPage = () => <Section title="My account" description="Your profile, password and sessions."><AccountTab /></Section>;
export const ProvidersPage = () => <Section title="AI Providers" description="Manage which AI tools your team can access and configure their defaults."><ProvidersTab /></Section>;
export const PromptsPage = () => <Section title="Prompts & actions" description="Edit what “Create artifact” asks the AI to write."><PromptsTab /></Section>;
export const SystemPage = () => <Section title="General" description="The local service and sample data."><GeneralTab /></Section>;
export const ProcessesPage = () => <Section title="Agent manager" description="Running CLI processes. Terminate any of them here."><ProcessesTab /></Section>;
