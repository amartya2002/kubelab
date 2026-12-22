import { ArrowLeft, PanelRight, Timer } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { navigate, useLocation } from "@ui/lib/router";
import { Button } from "@ui/ui/button";
import { EmptyState } from "@ui/ui/empty-state";
import { Tabs, TabsList, TabsTrigger } from "@ui/ui/tabs";
import { describeError } from "@/shared/api/client";
import type { Employee } from "@/shared/api/types";
import { CreateArtifactDialog } from "@/features/artifacts/components/create-artifact";
import { EmployeeAvatar } from "@/shared/components/employee";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";
import { useDraft } from "@/shared/lib/draft";
import { useSession } from "@/shared/lib/session";
import { ErrorNotice, Loading } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";
import { useConversationFeed } from "../hooks/use-feed";
import { ModelConfig, type ModelConfigHandle } from "./chat-controls";
import { Composer } from "./composer";
import { useChatSend } from "../hooks/use-chat-send";
import { useKeyboardShortcuts } from "@/shared/hooks/use-keyboard-shortcuts";
import { ConversationArtifacts } from "./conversation-artifacts";
import { DetailsPanel } from "./details-panel";
import { Conversation, ConversationContent, ConversationScrollButton } from "@ui/components/ai-elements/conversation";
import type { MessageContext } from "./message-item";
import { MessageRows } from "./message-rows";
import { WorkPanel } from "./work-panel";

const expiry = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" }) : "");

/** One open conversation: header, Chat and Artifacts tabs, composer and the optional details panel. */
export function Chat({ conversationId, showDetails, onToggleDetails }: { conversationId: string; showDetails: boolean; onToggleDetails: () => void }) {
  const { id, api } = useWorkspace();
  const location = useLocation();
  const { state } = useSession();
  const detail = useWorkspaceRead(["conversation", conversationId], (a) => a.conversation(conversationId));
  const everyone = useWorkspaceRead(["employees", "options"], (a) => a.employees({ includeArchived: true }));
  const feed = useConversationFeed(conversationId);
  const [tab, setTab] = React.useState("chat");
  const [creating, setCreating] = React.useState(false);
  const [artifactTemplate, setArtifactTemplate] = React.useState("summary");
  const modelConfig = React.useRef<ModelConfigHandle>(null);
  useKeyboardShortcuts({
    "mod+alt+0": () => modelConfig.current?.open(),
    "mod+alt+1": () => modelConfig.current?.open("provider"),
    "mod+alt+2": () => modelConfig.current?.open("model"),
    "mod+alt+3": () => modelConfig.current?.open("effort"),
  });
  const d = detail.data;
  const temporary = d?.conversation.kind === "temporary";
  const [draft, setDraft] = useDraft(id, conversationId, temporary);
  React.useEffect(() => {
    if (!d || location.search.get("summarize") !== "1") return;
    setCreating(true);
    navigate(location.pathname, { replace: true });
  }, [d, location.pathname, location.search]);
  useDocumentTitle(d?.conversation.title);

  const employees = React.useMemo(() => {
    const map = new Map<string, Employee>();
    for (const e of everyone.data?.items ?? []) map.set(e.id, e);
    for (const e of d?.participants ?? []) map.set(e.id, e); // participants carry the freshest status
    return map;
  }, [everyone.data, d?.participants]);

  const retried = React.useMemo(() => new Set((d?.executions ?? []).map((e) => e.retryOf).filter(Boolean) as string[]), [d?.executions]);
  const retryable = React.useMemo(() => new Set((d?.executions ?? []).filter((e) => e.status === "failed" && !retried.has(e.id)).map((e) => e.id)), [d?.executions, retried]);
  const { send, handleSlash } = useChatSend(conversationId, employees, feed.add, detail.reload, {
    onArtifact: (t) => { setArtifactTemplate(t); setCreating(true); },
  });
  const ctx: MessageContext = React.useMemo(() => ({
    employees, userName: state.status === "ready" ? state.user.name : "You", retryable,
    onRetry: (execId) => { api.retryExecution(execId).then(() => detail.reload(), (e) => toast.error(describeError(e))); },
    onSend: send,
  }), [employees, state, retryable, api, detail, send]);

  if (detail.error && !d) return <ErrorNotice error={detail.error} onRetry={detail.reload} />;
  if (!d) return <Loading shape="rows" />;

  const working = d.participants.filter((p) => p.status === "working");
  const c = d.conversation;

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b border-border/60 pr-4 pl-4 lg:pl-14">
          <div className="flex items-center gap-3 py-3">
            <Button variant="ghost" size="icon-sm" className="lg:hidden" aria-label="Back to conversations" onClick={() => navigate(`/w/${id}/conversations`)}><ArrowLeft /></Button>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-[15px] font-semibold" data-testid="conversation-title">{c.title}</h2>
              <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                {d.project ? <button type="button" className="hover:text-foreground hover:underline" onClick={() => navigate(`/w/${id}/projects/${d.project!.id}`)}>{d.project.name}</button> : <span>{temporary ? "Temporary chat" : "General chat"}</span>}
                {working.length > 0 && <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400" data-testid="working-now"><span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />{working.map((w) => w.name).join(", ")} working</span>}
              </div>
            </div>
            <div className="hidden -space-x-1.5 sm:flex" aria-label="Participants">{d.participants.slice(0, 4).map((p) => <EmployeeAvatar key={p.id} employee={p} status size="sm" className="rounded-full ring-2 ring-background" />)}</div>
            <Button variant={showDetails ? "secondary" : "ghost"} size="icon-sm" className="max-xl:hidden" aria-label="Toggle details panel" aria-pressed={showDetails} onClick={onToggleDetails}><PanelRight /></Button>
          </div>
          <Tabs value={tab} onValueChange={(v) => setTab(String(v))}><TabsList variant="line" className="-mb-px"><TabsTrigger value="chat">Chat</TabsTrigger><TabsTrigger value="artifacts">Artifacts</TabsTrigger></TabsList></Tabs>
        </header>
        {temporary && (
          <div className="flex items-center gap-3 border-b border-border/60 bg-amber-500/5 px-4 py-2 text-[13px] lg:pl-14" data-testid="temporary-banner">
            <Timer className="size-4 shrink-0 text-amber-600" /><span className="min-w-0 flex-1">Temporary chat. It is deleted automatically{c.expiresAt ? ` around ${expiry(c.expiresAt)}` : ""} and stays out of your history.</span>
            <Button size="sm" variant="outline" onClick={() => { api.updateConversation(c.id, { keep: true }).then(() => { toast.success("Chat saved to your history"); detail.reload(); }, (e) => toast.error(describeError(e))); }}>Keep this chat</Button>
          </div>
        )}

        {tab === "artifacts" ? (
          <div className="min-h-0 flex-1 overflow-y-auto"><ConversationArtifacts conversationId={conversationId} onCreate={() => setCreating(true)} /></div>
        ) : (
          <>
            <Conversation className="min-h-0 flex-1" aria-label="Messages">
              <ConversationContent className="gap-0 px-4 py-6">
                {feed.loading && feed.messages.length === 0 ? <Loading shape="rows" /> : feed.error && feed.messages.length === 0 ? <ErrorNotice error={feed.error} onRetry={() => void feed.reload()} /> : feed.messages.length === 0 ? (
                  <div className="mx-auto grid w-full max-w-[50rem] gap-3">
                    <EmptyState title="No messages yet" description={d.participants.length ? `Say hello. Mention @${d.participants[0]!.name} to ask them directly.` : "Add someone to the conversation, then send a message."} />
                    {d.participants.length > 0 && (
                      <div className="grid gap-2" role="group" aria-label="Starter prompts">
                        {[`@${d.participants[0]!.name} summarize this project`, `/tasks`, `/summary`].map((s) => (
                          <button key={s} type="button" onClick={() => setDraft(s)} className="rounded-md border border-border px-3 py-2 text-left text-xs hover:bg-accent/50">{s}</button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid w-full gap-4">
                    {feed.hasMore && <div className="text-center"><Button size="sm" variant="ghost" onClick={() => void feed.loadOlder()}>Load earlier messages</Button></div>}
                    <MessageRows messages={feed.messages} employees={employees} ctx={ctx} />
                  </div>
                )}
              </ConversationContent>
              <ConversationScrollButton />
            </Conversation>
            <WorkPanel executions={d.executions} blockers={d.blockers} employees={employees} progress={feed.progress} onChanged={detail.reload} />
            <div className="flex items-end gap-2 px-0">
            <div className="min-w-0 flex-1"><Composer participants={d.participants} employees={[...employees.values()]} onSend={send} text={draft} onText={setDraft} footer={<ModelConfig ref={modelConfig} detail={d} onChanged={detail.reload} />} onSlashCommand={handleSlash} /></div>
            </div>
          </>
        )}
      </div>
      <div className={`hidden shrink-0 overflow-hidden transition-[width,opacity] duration-200 ease-out xl:block ${showDetails ? "w-80 opacity-100" : "w-0 opacity-0"}`} aria-hidden={!showDetails}>
        <DetailsPanel detail={d} employees={employees} onChanged={detail.reload} />
      </div>
      <CreateArtifactDialog open={creating} onOpenChange={setCreating} initialTemplate={artifactTemplate} conversationId={conversationId} conversationTitle={c.title} participants={d.participants} onSaved={() => { setTab("artifacts"); detail.reload(); }} />
    </div>
  );
}
