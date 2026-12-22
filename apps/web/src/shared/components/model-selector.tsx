import { Check, ChevronDown, Search, Sparkles, Zap } from "lucide-react";
import * as React from "react";
import { Button } from "@ui/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@ui/ui/popover";
import { cn } from "@ui/lib/utils";
import { effortLabel } from "@/shared/lib/format";
import type { Provider } from "@/shared/api/types";
import type { ExecConfig } from "@/shared/components/execution-config";

export type ModelRegistryEntry = {
  id: string;
  name: string;
  description?: string;
  efforts?: string[];
};

export type ModelProviderEntry = {
  id: string;
  name: string;
  description?: string;
  models: ModelRegistryEntry[];
  efforts: string[];
  available?: boolean;
  enabled?: boolean;
};

export type ProviderVisual = { shortName: string; className: string };

export const PROVIDER_VISUALS: Record<string, ProviderVisual> = {
  openai: { shortName: "◎", className: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400" },
  anthropic: { shortName: "A", className: "bg-orange-500/12 text-orange-600 dark:text-orange-400" },
  google: { shortName: "G", className: "bg-blue-500/12 text-blue-600 dark:text-blue-400" },
  mistral: { shortName: "M", className: "bg-amber-500/12 text-amber-600 dark:text-amber-400" },
  codex: { shortName: "C", className: "bg-violet-500/12 text-violet-600 dark:text-violet-400" },
  "claude-code": { shortName: "A", className: "bg-orange-500/12 text-orange-600 dark:text-orange-400" },
  mock: { shortName: "✦", className: "bg-sky-500/12 text-sky-600 dark:text-sky-400" },
  opencode: { shortName: "O", className: "bg-slate-500/12 text-slate-600 dark:text-slate-300" },
};

const BRAND_LOGOS: Record<string, string> = {
  anthropic: "M17.3041 3.541h-3.6718l6.696 16.918H24Zm-10.6082 0L0 20.459h3.7442l1.3693-3.5527h7.0052l1.3693 3.5528h3.7442L10.5363 3.5409Zm-.3712 10.2232 2.2914-5.9456 2.2914 5.9456Z",
  opencode: "M22 24H2V0h20zM17 4.8H7v14.4h10z",
  openai: "M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.5044 4.5044 0 0 1-4.4944 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654 2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z",
};

export function providerRegistry(providers: Provider[]): ModelProviderEntry[] {
  return providers.map((provider) => ({
    id: provider.id,
    name: provider.name,
    description: provider.description,
    models: provider.models.map((model) => ({ id: model.id, name: model.name, description: model.description, efforts: model.efforts })),
    efforts: provider.efforts,
    available: provider.available || provider.simulated,
    enabled: provider.config.enabled,
  }));
}

function ProviderIcon({ provider, size = "md" }: { provider: ModelProviderEntry; size?: "sm" | "md" }) {
  const visual = PROVIDER_VISUALS[provider.id] ?? { shortName: provider.name.slice(0, 1).toUpperCase(), className: "bg-muted text-muted-foreground" };
  const logoId = provider.id === "claude-code" ? "anthropic" : provider.id === "codex" ? "openai" : provider.id;
  return <span aria-hidden="true" className={cn("grid shrink-0 place-items-center rounded-xl font-semibold", size === "sm" ? "size-7 text-[11px]" : "size-9 text-sm", visual.className)}>{BRAND_LOGOS[logoId] ? <svg viewBox="0 0 24 24" className={size === "sm" ? "size-4" : "size-5"} fill="currentColor"><path d={BRAND_LOGOS[logoId]} /></svg> : visual.shortName}</span>;
}

function ModelIcon({ provider }: { provider: ModelProviderEntry }) {
  return <ProviderIcon provider={provider} size="sm" />;
}

function readStored(): Partial<ExecConfig> {
  try {
    return JSON.parse(window.localStorage.getItem("relay.ai-selection") ?? "{}") as Partial<ExecConfig>;
  } catch {
    return {};
  }
}

function storeSelection(value: ExecConfig) {
  try { window.localStorage.setItem("relay.ai-selection", JSON.stringify(value)); } catch { /* storage is optional */ }
}

function selectedEfforts(provider: ModelProviderEntry | undefined, modelId: string) {
  const model = provider?.models.find((entry) => entry.id === modelId);
  return model?.efforts?.length ? model.efforts : (provider?.efforts ?? []);
}

export type ModelSelectorHandle = { open: (target?: "provider" | "model" | "effort") => void };

export type ModelSelectorProps = {
  value: ExecConfig;
  providers: ModelProviderEntry[];
  fallbackProviderId?: string;
  fallbackModelId?: string;
  fallbackEffort?: string;
  onChange: (next: ExecConfig) => void;
  onOpen?: (target?: "provider" | "model" | "effort") => void;
  compact?: boolean;
  disabled?: boolean;
};

export const ModelSelector = React.forwardRef<ModelSelectorHandle, ModelSelectorProps>(function ModelSelector({
  value,
  providers,
  fallbackProviderId,
  fallbackModelId,
  fallbackEffort,
  onChange,
  onOpen,
  compact = false,
  disabled = false,
}, ref) {
  const stored = React.useMemo(readStored, []);
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [activeProviderId, setActiveProviderId] = React.useState(value.provider || fallbackProviderId || stored.provider || providers[0]?.id || "");
  const [activeModelId, setActiveModelId] = React.useState(value.model || fallbackModelId || stored.model || "");
  const [highlighted, setHighlighted] = React.useState(0);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const provider = providers.find((entry) => entry.id === activeProviderId) ?? providers[0];
  const model = provider?.models.find((entry) => entry.id === activeModelId) ?? provider?.models[0];
  const modelId = model?.id ?? "";
  const effort = value.effort || fallbackEffort || stored.effort || "auto";
  const efforts = selectedEfforts(provider, modelId);
  const filteredModels = (provider?.models ?? []).filter((entry) => `${entry.name} ${entry.description ?? ""}`.toLowerCase().includes(query.toLowerCase()));
  const selectedProvider = providers.find((entry) => entry.id === (value.provider || fallbackProviderId)) ?? provider;
  const selectedModel = selectedProvider?.models.find((entry) => entry.id === (value.model || fallbackModelId)) ?? selectedProvider?.models[0];

  React.useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => searchRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  React.useImperativeHandle(ref, () => ({ open: () => setOpen(true) }), []);

  const change = (next: ExecConfig) => {
    storeSelection(next);
    onChange(next);
  };
  const selectProvider = (id: string) => {
    const next = providers.find((entry) => entry.id === id);
    setActiveProviderId(id);
    setActiveModelId(next?.models[0]?.id ?? "");
    setQuery("");
    setHighlighted(0);
  };
  const selectModel = (nextModel: ModelRegistryEntry) => {
    setActiveModelId(nextModel.id);
    const nextEffort = selectedEfforts(provider, nextModel.id).includes(value.effort) ? value.effort : "";
    change({ provider: activeProviderId, model: nextModel.id, effort: nextEffort });
    setOpen(false);
  };
  const selectEffort = (next: string) => change({ provider: activeProviderId, model: modelId, effort: next === "auto" ? "" : next });

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown") { event.preventDefault(); setHighlighted((current) => Math.min(current + 1, Math.max(0, filteredModels.length - 1))); }
    if (event.key === "ArrowUp") { event.preventDefault(); setHighlighted((current) => Math.max(0, current - 1)); }
    if (event.key === "Enter" && filteredModels[highlighted]) { event.preventDefault(); selectModel(filteredModels[highlighted]); }
  };

  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); if (next) onOpen?.(); }}>
      <PopoverTrigger render={<Button type="button" variant="ghost" size="xs" disabled={disabled} className={cn("w-44 max-w-full rounded-md px-2 text-muted-foreground hover:bg-muted", compact && "w-32")} aria-label="Choose AI provider, model and reasoning effort" />}>
        {selectedProvider ? <ProviderIcon provider={selectedProvider} size="sm" /> : <Sparkles />}
        <span className="min-w-0 truncate text-[12px] font-medium text-foreground">{compact ? (selectedModel?.name ?? "Choose model") : selectedModel?.name ?? selectedProvider?.name ?? "Choose model"}</span>
        {effort !== "auto" && <span className="hidden rounded-full bg-violet-500/10 px-1.5 py-0.5 text-[10px] text-violet-600 sm:inline dark:text-violet-300">{effortLabel(effort)}</span>}
        <ChevronDown className="size-3.5" />
      </PopoverTrigger>
      <PopoverContent side="top" align="end" sideOffset={12} className="h-[min(620px,calc(100dvh-1rem))] max-h-[calc(100dvh-1rem)] w-[min(720px,calc(100vw-1rem))] overflow-hidden rounded-xl border border-border/70 bg-popover p-0 shadow-[var(--menu-shadow)]">
        <div className="flex h-full min-h-0 min-w-0 overflow-hidden max-sm:flex-col">
          <aside className="flex w-[84px] shrink-0 flex-col items-center gap-2 overflow-y-auto bg-muted/45 p-3 max-sm:w-full max-sm:flex-row max-sm:overflow-x-auto max-sm:overflow-y-hidden max-sm:border-b max-sm:border-border/60">
            {providers.filter((entry) => entry.enabled !== false && entry.available !== false).map((entry) => (
              <button key={entry.id} type="button" title={entry.name} aria-label={entry.name} aria-pressed={entry.id === provider?.id} onClick={() => selectProvider(entry.id)} className={cn("grid size-12 shrink-0 place-items-center rounded-2xl transition-all hover:bg-background/80", entry.id === provider?.id && "bg-background shadow-sm ring-1 ring-border/70", "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring")}>
                <ProviderIcon provider={entry} />
              </button>
            ))}
          </aside>
          <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden p-5 max-sm:p-4">
            <div className="flex min-w-0 items-center justify-between gap-4 max-sm:flex-wrap">
              <div className="min-w-0"><p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Provider</p><h2 className="mt-1 truncate text-lg font-semibold tracking-tight">{provider?.name ?? "Choose a provider"}</h2></div>
              <label className="flex h-9 w-48 shrink-0 items-center gap-2 rounded-full border border-border/70 bg-background px-3 text-muted-foreground focus-within:ring-2 focus-within:ring-ring/30 max-sm:w-full"><Search className="size-4" /><input ref={searchRef} value={query} onChange={(event) => { setQuery(event.target.value); setHighlighted(0); }} onKeyDown={onKeyDown} placeholder="Search models" aria-label="Search models" className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/70" /></label>
            </div>
            <div className="mt-5 flex min-h-0 flex-1 flex-col">
              <div className="mb-2 flex items-center justify-between"><p className="text-xs font-medium text-muted-foreground">Models</p><span className="text-xs text-muted-foreground">{filteredModels.length} available</span></div>
              <div role="listbox" aria-label={`${provider?.name ?? "Provider"} models`} className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain pr-1 [scrollbar-gutter:stable]">
                {filteredModels.length === 0 ? <p className="rounded-2xl bg-muted/50 px-4 py-8 text-center text-sm text-muted-foreground">No models match “{query}”.</p> : filteredModels.map((entry, index) => {
                  const selected = entry.id === selectedModel?.id && provider?.id === selectedProvider?.id;
                  return <button key={entry.id} type="button" role="option" aria-selected={selected} onMouseEnter={() => setHighlighted(index)} onClick={() => selectModel(entry)} className={cn("group flex min-h-[60px] w-full items-center gap-3 rounded-xl px-3 text-left transition-colors hover:bg-muted/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", highlighted === index && "bg-muted/55")}>
                    <ModelIcon provider={provider!} /><span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-medium text-foreground">{entry.name}</span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{entry.description || "General purpose model"}</span></span>{selected && <Check className="size-4 text-primary" />}
                  </button>;
                })}
              </div>
            </div>
            {efforts.length > 0 && <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/60 pt-4"><span className="mr-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Zap className="size-3.5" /> Reasoning</span>{["auto", ...efforts].map((option) => <button key={option} type="button" aria-pressed={(effort === option) || (option === "auto" && !effort)} onClick={() => selectEffort(option)} className={cn("rounded-full border border-border/70 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-muted", (effort === option || (option === "auto" && !effort)) && "border-primary/30 bg-primary/10 text-primary")}>{option === "auto" ? "Auto" : effortLabel(option)}</button>)}</div>}
          </section>
        </div>
      </PopoverContent>
    </Popover>
  );
});
