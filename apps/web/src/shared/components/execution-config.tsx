import { effortLabel, effortsFor } from "@/shared/lib/format";
import { Choice } from "@/shared/components/choice";
import { Labeled } from "@/shared/components/labeled";
import { useWorkspaceRead } from "@/shared/lib/workspace";

export const INHERIT = "inherit";
export interface ExecConfig { provider: string; model: string; effort: string }
export const emptyConfig: ExecConfig = { provider: "", model: "", effort: "" };

const Shortcut = ({ children }: { children: React.ReactNode }) => <kbd className="ml-1 rounded border border-border bg-muted px-1 py-0.5 font-mono text-[10px] font-normal text-muted-foreground">{children}</kbd>;

/**
 * Provider, model and effort. An empty value means "use the default from above": a conversation inherits its project's choice,
 * and a project inherits Mock Provider.
 */
export function ExecutionConfigFields({ value, onChange, inheritLabel = "Project default", enabled = true, stacked = false, idPrefix, shortcuts = false }: { value: ExecConfig; onChange: (next: ExecConfig) => void; inheritLabel?: string; enabled?: boolean; stacked?: boolean; idPrefix?: string; shortcuts?: boolean }) {
  const providers = useWorkspaceRead(["providers"], (a) => a.providers(), { enabled });
  const list = providers.data?.providers ?? [];
  const provider = list.find((p) => p.id === value.provider);
  const efforts = effortsFor(provider, value.model);
  return (
    <div className={stacked ? "grid gap-3" : "grid gap-4 sm:grid-cols-3"}>
      <Labeled label={<span>AI tool{shortcuts && <Shortcut>⌘/Ctrl⌥1</Shortcut>}</span>}><Choice id={idPrefix ? `${idPrefix}-provider` : undefined} aria-label="AI tool" value={value.provider || INHERIT} onChange={(v) => onChange({ provider: v === INHERIT ? "" : v, model: "", effort: "" })} options={[{ value: INHERIT, label: inheritLabel }, ...list.map((p) => ({ value: p.id, label: p.simulated ? p.name : p.implemented && p.available ? p.name : `${p.name} (not ready)`, disabled: !p.implemented }))]} /></Labeled>
      <Labeled label={<span>Model{shortcuts && <Shortcut>⌘/Ctrl⌥2</Shortcut>}</span>}><Choice id={idPrefix ? `${idPrefix}-model` : undefined} aria-label="Model" value={value.model || INHERIT} disabled={!provider} onChange={(v) => onChange({ ...value, model: v === INHERIT ? "" : v, effort: "" })} options={[{ value: INHERIT, label: "Tool default" }, ...(provider?.models ?? []).map((m) => ({ value: m.id, label: m.name }))]} /></Labeled>
      <Labeled label={<span>Effort{shortcuts && <Shortcut>⌘/Ctrl⌥3</Shortcut>}</span>}><Choice id={idPrefix ? `${idPrefix}-effort` : undefined} aria-label="Effort" value={value.effort || INHERIT} onChange={(v) => onChange({ ...value, effort: v === INHERIT ? "" : v })} options={[{ value: INHERIT, label: "Default" }, ...efforts.map((e) => ({ value: e, label: effortLabel(e) }))]} /></Labeled>
    </div>
  );
}
