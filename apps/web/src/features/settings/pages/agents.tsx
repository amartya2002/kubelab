import * as React from "react";
import { toast } from "sonner";
import { Search } from "lucide-react";
import { Button } from "@ui/ui/button";
import { Input } from "@ui/ui/input";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { Switch } from "@ui/ui/switch";
import { describeError } from "@/shared/api/client";
import type { AgentCapability, AgentPolicy } from "@/shared/api/types";
import { EmployeePicker } from "@/shared/components/employee-picker";
import { ErrorNotice, Loading } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";
import { SettingsSection } from "@/shared/patterns/settings";

/** One compact row per permission, in catalog order. The same rows serve the assistant and every employee. */
function Permissions({ capabilities, granted, onChange }: { capabilities: AgentCapability[]; granted: Record<string, boolean>; onChange: (id: string, on: boolean) => void }) {
  if (capabilities.length === 0) return <p className="px-4 py-3 text-xs text-muted-foreground">No matching permissions.</p>;
  return (
    <>
      {capabilities.map((c) => (
        <label key={c.id} className="flex cursor-pointer items-center justify-between gap-3 px-4 py-2 text-[13px] transition-colors hover:bg-accent/40">
          <span className="min-w-0 truncate">{c.label}</span>
          <Switch size="sm" aria-label={c.label} checked={!!granted[c.id]} onCheckedChange={(on: boolean) => onChange(c.id, on)} />
        </label>
      ))}
    </>
  );
}

const withCap = (caps: Record<string, boolean>, id: string, on: boolean) => ({ ...caps, [id]: on });

export function AgentPermissionsPage() {
  const { api } = useWorkspace();
  const state = useWorkspaceRead(["agent-policy"], (a) => a.agentPolicy());
  const employees = useWorkspaceRead(["employees", "agent-rules"], (a) => a.employees());
  const [draft, setDraft] = React.useState<AgentPolicy | null>(null);
  const [picked, setPicked] = React.useState("");
  const [q, setQ] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => { if (state.data && !draft) setDraft(state.data.policy); }, [state.data, draft]);

  if (!state.data || !draft) {
    return <PageContainer><PageHeader title="Agent permissions" description="Control which capabilities the Relay Assistant and employees can use." />{state.error ? <ErrorNotice error={state.error} onRetry={state.reload} /> : <div className="max-w-3xl"><Loading shape="form" /></div>}</PageContainer>;
  }
  const caps = state.data.capabilities;
  const shown = caps.filter((c) => c.label.toLowerCase().includes(q.trim().toLowerCase()));
  const dirty = JSON.stringify(draft) !== JSON.stringify(state.data.policy);
  // The assistant has its own section; everyone else is picked here.
  const people = (employees.data?.items ?? []).filter((e) => e.id !== draft.assistantId);
  const person = people.find((e) => e.id === picked);
  const save = async () => {
    setBusy(true);
    try { const saved = await api.saveAgentPolicy(draft); setDraft(saved.policy); state.reload(); toast.success("Agent permissions saved"); }
    catch (e) { toast.error(describeError(e)); }
    finally { setBusy(false); }
  };
  const setEmployeeCap = (id: string, cap: string, on: boolean) =>
    setDraft({ ...draft, employees: { ...draft.employees, [id]: { capabilities: withCap(draft.employees[id]?.capabilities ?? {}, cap, on) } } });

  return (
    <PageContainer>
      <PageHeader title="Agent permissions" description="Control which capabilities the Relay Assistant and employees can use." actions={<Button size="sm" onClick={() => void save()} loading={busy} disabled={!dirty}>Save changes</Button>} />
      <div className="flex max-w-3xl flex-col gap-8">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search permissions" placeholder="Search permissions" className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <SettingsSection title="Relay Assistant" description="Capabilities available to the built-in assistant." actions={<Switch aria-label="Enable Relay Assistant" checked={draft.assistant.enabled} onCheckedChange={(on: boolean) => setDraft({ ...draft, assistant: { ...draft.assistant, enabled: on } })} />}>
          {draft.assistant.enabled && <Permissions capabilities={shown} granted={draft.assistant.capabilities} onChange={(id, on) => setDraft({ ...draft, assistant: { ...draft.assistant, capabilities: withCap(draft.assistant.capabilities, id, on) } })} />}
        </SettingsSection>
        <SettingsSection title="Employee permissions" description="Choose an employee, then set their available capabilities.">
          <div className="p-2"><EmployeePicker aria-label="Employee" employees={people} value={picked} onChange={setPicked} /></div>
          {person && <Permissions key={person.id} capabilities={shown} granted={draft.employees[person.id]?.capabilities ?? {}} onChange={(id, on) => setEmployeeCap(person.id, id, on)} />}
        </SettingsSection>
      </div>
    </PageContainer>
  );
}
