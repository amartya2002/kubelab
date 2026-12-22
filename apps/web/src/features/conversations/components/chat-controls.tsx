import { FlaskConical } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@ui/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@ui/ui/dropdown-menu";
import { MultiSelect } from "@ui/ui/multi-select";
import { describeError } from "@/shared/api/client";
import type { ConversationDetail } from "@/shared/api/types";
import type { ExecConfig } from "@/shared/components/execution-config";
import { ModelSelector, type ModelSelectorHandle, providerRegistry } from "@/shared/components/model-selector";
import { useAction } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";

export type ModelConfigTarget = "config" | "provider" | "model" | "effort";
export type ModelConfigHandle = ModelSelectorHandle;

/** Who is in the conversation. Changing the selection saves at once. */
export function ParticipantsSelect({ detail, onChanged, className }: { detail: ConversationDetail; onChanged: () => void; className?: string }) {
  const { api } = useWorkspace();
  const employees = useWorkspaceRead(["employees", "options"], (a) => a.employees());
  const { run } = useAction();
  return (
    <MultiSelect aria-label="Participants" className={className ?? "h-8 w-36"} placeholder="Participants" allLabel="Everyone" value={detail.participants.map((p) => p.id)} options={(employees.data?.items ?? []).map((e) => ({ value: e.id, label: `${e.name} · ${e.role}` }))}
      onChange={(ids) => run(async () => { await api.setParticipants(detail.conversation.id, ids); onChanged(); }, undefined, "participants")} />
  );
}

/** The AI tool for this conversation. Anything left on "default" is inherited from the project. */
export const ModelConfig = React.forwardRef<ModelConfigHandle, { detail: ConversationDetail; onChanged: () => void; compact?: boolean }>(function ModelConfig({ detail, onChanged, compact = false }, ref) {
  const { api } = useWorkspace();
  const providers = useWorkspaceRead(["providers"], (a) => a.providers());
  const { run, isBusy } = useAction();
  const c = detail.conversation;
  const inherited = detail.project?.provider ?? "";
  const shownId = c.provider || inherited || "mock";
  const model = c.model || (c.provider ? "" : detail.project?.model ?? "");
  const save = (next: ExecConfig) => run(async () => {
    if (!next.provider && !next.model && !next.effort) await api.updateConversation(c.id, { clearConfig: true });
    else await api.updateConversation(c.id, { provider: (next.provider || shownId) as "mock", model: next.model, effort: next.effort as "low" });
    onChanged();
  }, undefined, "config");
  return (
    <ModelSelector
      ref={ref}
      value={{ provider: c.provider, model: c.model, effort: c.effort }}
      providers={providerRegistry(providers.data?.providers ?? [])}
      fallbackProviderId={shownId}
      fallbackModelId={model}
      fallbackEffort={detail.project?.effort}
      onChange={(next) => void save(next)}
      compact={compact}
      disabled={providers.loading || isBusy("config")}
    />
  );
});

/** Development/demo only: triggers the backend's scripted scenarios. Hidden unless demo controls are enabled in Settings. */
export function ScenarioMenu({ conversationId, onStarted }: { conversationId: string; onStarted: () => void }) {
  const { api, demoControls } = useWorkspace();
  const scenarios = useWorkspaceRead(["scenarios"], (a) => a.scenarios(), { enabled: demoControls });
  const [busy, setBusy] = React.useState(false);
  if (!demoControls) return null;
  const start = async (id: string) => {
    setBusy(true);
    try {
      await api.runScenario(conversationId, id as "single");
      onStarted();
    } catch (e) {
      toast.error(describeError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="sm" loading={busy} aria-label="Demo scenarios" />}><FlaskConical /> Demo</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuGroup>
        <DropdownMenuLabel>Demo scenarios (development only)</DropdownMenuLabel>
        {(scenarios.data?.scenarios ?? []).map((s) => (
          <DropdownMenuItem key={s.id} onClick={() => void start(s.id)} className="flex-col items-start gap-0.5">
            <span className="font-medium">{s.letter}. {s.name}</span>
            <span className="text-xs text-muted-foreground">{s.description}</span>
          </DropdownMenuItem>
        ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
