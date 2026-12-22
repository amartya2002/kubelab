import { Plus, ShieldAlert, Sparkles, Timer, X } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { navigate } from "@ui/lib/router";
import { Button } from "@ui/ui/button";
import { MultiSelect } from "@ui/ui/multi-select";
import { Conversation, ConversationContent, ConversationScrollButton } from "@ui/components/ai-elements/conversation";
import { describeError } from "@/shared/api/client";
import type { Employee } from "@/shared/api/types";
import { Labeled } from "@/shared/components/labeled";
import { useDraft } from "@/shared/lib/draft";
import { useSession } from "@/shared/lib/session";
import { ErrorNotice, Loading } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";
import { ModelConfig, ParticipantsSelect } from "@/features/conversations/components/chat-controls";
import { Composer } from "@/features/conversations/components/composer";
import { useChatSend } from "@/features/conversations/hooks/use-chat-send";
import type { MessageContext } from "@/features/conversations/components/message-item";
import { MessageRows } from "@/features/conversations/components/message-rows";
import { useConversationFeed } from "@/features/conversations/hooks/use-feed";

const EXAMPLES = ["Create two teams, Design and Engineering, with two employees each.", "Create an employee called Sam, a QA lead, and add them to a new QA team.", "What projects and teams do we have right now?"];

/** Shown while the Relay Assistant is switched off, which is what lets a chat create teams and employees. */
function ActionsNotice() {
  const { id } = useWorkspace();
  const policy = useWorkspaceRead(["agent-policy"], (a) => a.agentPolicy());
  if (!policy.data || policy.data.policy.assistant.enabled) return null;
  return (
    <div className="mx-3 mt-3 flex items-start gap-2 rounded-md border-hair bg-amber-500/5 px-3 py-2 text-xs" role="note">
      <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
      <span className="min-w-0 flex-1">The Relay Assistant cannot create teams or employees yet. <button type="button" className="underline" onClick={() => navigate(`/w/${id}/agents`)}>Turn it on in Agent permissions</button>.</span>
    </div>
  );
}

/** Starts a temporary chat with the workspace assistant. Provider settings stay in the active chat. */
function StartChat({ onStarted }: { onStarted: (conversationId: string) => void }) {
  const { api } = useWorkspace();
  const employees = useWorkspaceRead(["employees", "options"], (a) => a.employees());
  const [who, setWho] = React.useState<string[] | null>(null);
  const [busy, setBusy] = React.useState(false);
  const autoStarted = React.useRef(false);
  const policy = useWorkspaceRead(["agent-policy"], (a) => a.agentPolicy());
  const items = React.useMemo(() => employees.data?.items ?? [], [employees.data?.items]);
  const assistant = items.find((e) => e.id === policy.data?.policy.assistantId);
  const chosen = React.useMemo(() => assistant ? [assistant.id] : who ?? items.slice(0, 1).map((e) => e.id), [assistant, items, who]);
  const makeAssistant = async () => {
    setBusy(true);
    try {
      const e = await api.createEmployee({ name: "Relay Assistant", role: "Workspace assistant", bio: "Helps set up the workspace.", responsibilities: "Create teams, employees, projects and tasks, and create or delete files and folders, when asked.", instructions: "You manage this workspace for the owner. Use Relay actions to create teams and employees as asked, then say what you created. Answer questions about teams, subteams, employees and projects from the workspace roster in your context; never say you cannot see them.", canEditFiles: true });
      setWho([e.id]);
      employees.reload();
    } catch (err) {
      toast.error(describeError(err));
    } finally {
      setBusy(false);
    }
  };
  const start = React.useCallback(async (participants = chosen) => {
    setBusy(true);
    try {
      const created = await api.createConversation({
        kind: "temporary", title: "Quick chat", participantIds: participants,
      });
      onStarted(created.id);
    } catch (e) {
      toast.error(describeError(e));
      autoStarted.current = false;
    } finally {
      setBusy(false);
    }
  }, [api, chosen, onStarted]);
  React.useEffect(() => {
    if (!assistant || autoStarted.current) return;
    autoStarted.current = true;
    void start([assistant.id]);
  }, [assistant, start]);
  return (
    <div className="grid gap-4 p-4">
      <div className="flex items-start gap-2.5"><Sparkles className="mt-0.5 size-4 text-muted-foreground" /><div><p className="text-[13px] font-medium">{assistant ? `Starting chat with ${assistant.name}` : "Ask anything, from any page"}</p><p className="text-xs text-muted-foreground">{assistant ? "Your current provider, model, and thinking settings remain available from AI settings." : "Choose who answers."}</p></div></div>
      <ActionsNotice />
      {!assistant && items.length === 0 && !employees.loading && (
        <Button variant="outline" loading={busy} onClick={() => void makeAssistant()}><Plus />Create a workspace assistant</Button>
      )}
      {!assistant && <Labeled label="Who answers" hint={items.length === 0 && !employees.loading ? "There are no employees yet. Create the assistant above, or hire one on the Employees page." : "Mention others with @name."}>
        <MultiSelect aria-label="Who answers" placeholder="Choose people" value={chosen} onChange={setWho} options={items.map((e) => ({ value: e.id, label: `${e.name} · ${e.role}` }))} />
      </Labeled>}
      {!assistant && <Button onClick={() => void start()} loading={busy} disabled={chosen.length === 0}>Start chat</Button>}
    </div>
  );
}

/** The open temporary chat: messages, composer, and the same participant and tool/model/effort controls as a normal chat. */
function Thread({ conversationId, onGone }: { conversationId: string; onGone: () => void }) {
  const { id, api } = useWorkspace();
  const { state } = useSession();
  const detail = useWorkspaceRead(["conversation", conversationId], (a) => a.conversation(conversationId));
  const everyone = useWorkspaceRead(["employees", "options"], (a) => a.employees({ includeArchived: true }));
  const feed = useConversationFeed(conversationId);
  const [draft, setDraft] = useDraft(id, conversationId, true);
  const policy = useWorkspaceRead(["agent-policy"], (a) => a.agentPolicy());
  const solo = !!policy.data?.policy.assistantId;
  const d = detail.data;
  const gone = !!detail.error && /not found|404/i.test(String(detail.error));
  React.useEffect(() => { if (gone) onGone(); }, [gone, onGone]);

  const employees = React.useMemo(() => {
    const map = new Map<string, Employee>();
    for (const e of everyone.data?.items ?? []) map.set(e.id, e);
    for (const e of d?.participants ?? []) map.set(e.id, e);
    return map;
  }, [everyone.data, d?.participants]);
  const retried = React.useMemo(() => new Set((d?.executions ?? []).map((e) => e.retryOf).filter(Boolean) as string[]), [d?.executions]);
  const retryable = React.useMemo(() => new Set((d?.executions ?? []).filter((e) => e.status === "failed" && !retried.has(e.id)).map((e) => e.id)), [d?.executions, retried]);
  const { send, handleSlash } = useChatSend(conversationId, employees, feed.add, detail.reload);
  const ctx: MessageContext = React.useMemo(() => ({
    employees, userName: state.status === "ready" ? state.user.name : "You", retryable,
    onRetry: (execId) => { api.retryExecution(execId).then(() => detail.reload(), (e) => toast.error(describeError(e))); },
    onSend: send,
  }), [employees, state, retryable, api, detail, send]);

  if (detail.error && !d) return <ErrorNotice error={detail.error} onRetry={detail.reload} />;
  if (!d) return <Loading shape="rows" />;
  const working = d.participants.filter((p) => p.status === "working");
  const controls = (
    <>
      {solo ? <span className="truncate">{d.participants.map((p) => p.name).join(", ") || "Assistant"}</span> : <ParticipantsSelect detail={d} onChanged={detail.reload} />}
      {working.length > 0 && <span className="flex min-w-0 items-center gap-1 truncate text-emerald-600 dark:text-emerald-400"><span className="size-1.5 shrink-0 animate-pulse rounded-full bg-emerald-500" />{working.map((w) => w.name).join(", ")} working</span>}
      <ModelConfig detail={d} onChanged={detail.reload} compact />
    </>
  );
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <ActionsNotice />
      <Conversation className="min-h-0 min-w-0 flex-1" aria-label="Quick chat messages">
        <ConversationContent className="gap-0 px-3 py-4 @[42rem]:px-5">
          {feed.messages.length === 0 ? (
            <div className="mx-auto grid w-full max-w-[50rem] gap-2 text-[13px]">
              <p className="text-muted-foreground">{d.participants.length ? `Say what you need. ${d.participants[0]!.name} will do it.` : "Add someone above, then send a message."}</p>
              {EXAMPLES.map((x) => <button key={x} type="button" onClick={() => setDraft(x)} className="rounded-md border-hair px-3 py-2 text-left text-xs hover:bg-accent/50">{x}</button>)}
            </div>
          ) : <div className="grid w-full gap-4"><MessageRows messages={feed.messages} employees={employees} ctx={ctx} /></div>}
        </ConversationContent>
        <ConversationScrollButton className="bottom-3" aria-label="Jump to latest messages" />
      </Conversation>
      <Composer participants={d.participants} employees={[...employees.values()]} onSend={send} text={draft} onText={setDraft} onSlashCommand={handleSlash} footer={<>{controls}<span className="flex shrink-0 items-center gap-1 text-[11px]"><Timer className="size-3" />Temporary</span></>} />
    </div>
  );
}

/** Right-hand temporary chat that stays open while you move between pages. */
export function SideChat({ conversationId, onConversation, onClose }: { conversationId: string | null; onConversation: (id: string | null) => void; onClose: () => void }) {
  const clear = React.useCallback(() => onConversation(null), [onConversation]);
  return (
    <section aria-label="Quick chat" className="@container flex h-full min-h-0 min-w-0 w-full flex-col overflow-hidden bg-background">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border/60 px-3">
        <Sparkles className="size-4 shrink-0 text-muted-foreground" /><h2 className="min-w-0 flex-1 truncate text-[13px] font-semibold">Quick chat</h2>
        {conversationId && <Button variant="ghost" size="sm" className="shrink-0" onClick={clear}><Plus />New</Button>}
        <Button variant="ghost" size="icon-sm" aria-label="Close quick chat" onClick={onClose}><X /></Button>
      </header>
      {conversationId ? <Thread key={conversationId} conversationId={conversationId} onGone={clear} /> : <div className="min-h-0 flex-1 overflow-y-auto"><StartChat onStarted={onConversation} /></div>}
    </section>
  );
}
