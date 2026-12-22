import { MessagesSquare, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import * as React from "react";
import { Button } from "@ui/ui/button";
import { EmptyState } from "@ui/ui/empty-state";
import { cn } from "@ui/lib/utils";
import { NewConversationDialog } from "@/shared/components/new-conversation-dialog";
import { Chat } from "../components/chat";
import { ConversationList } from "../components/conversation-list";

/** A remembered per-browser preference (never data); falls back quietly when storage is unavailable. */
function useStoredFlag(key: string, initial: boolean): [boolean, (value: boolean) => void] {
  const [value, setValue] = React.useState(() => {
    try { const stored = window.localStorage.getItem(key); return stored === null ? initial : stored === "1"; } catch { return initial; }
  });
  const set = React.useCallback((next: boolean) => {
    setValue(next);
    try { window.localStorage.setItem(key, next ? "1" : "0"); } catch { /* not remembered */ }
  }, [key]);
  return [value, set];
}

export function ConversationsPage({ conversationId }: { conversationId?: string }) {
  const [listOpen, setListOpen] = useStoredFlag("relay.conversations.list", true);
  const [details, setDetails] = useStoredFlag("relay.conversations.details", false);
  const [creating, setCreating] = React.useState(false);
  return (
    <div className="flex h-[calc(100dvh-3rem)] min-h-0">
      {/* On large screens the list slides closed (width and opacity animate); on small screens it is a page of its own. */}
      <div className={cn("shrink-0 overflow-hidden border-r border-border/60 transition-[width,opacity] duration-200 ease-out max-lg:w-full", listOpen ? "lg:w-80 lg:opacity-100" : "lg:w-0 lg:border-r-0 lg:opacity-0", conversationId && "max-lg:hidden")} aria-hidden={!listOpen ? true : undefined}>
        <div className="h-full w-full lg:w-80"><ConversationList activeId={conversationId} onNew={() => setCreating(true)} /></div>
      </div>
      <div className={cn("relative flex min-w-0 flex-1 flex-col", !conversationId && "max-lg:hidden")}>
        <Button variant="ghost" size="icon-sm" className="absolute top-3 left-3 z-10 max-lg:hidden" aria-label={listOpen ? "Collapse conversation list" : "Expand conversation list"} aria-pressed={!listOpen} onClick={() => setListOpen(!listOpen)}>{listOpen ? <PanelLeftClose /> : <PanelLeftOpen />}</Button>
        {conversationId ? <Chat key={conversationId} conversationId={conversationId} showDetails={details} onToggleDetails={() => setDetails(!details)} /> : (
          <EmptyState className="py-24" icon={<MessagesSquare />} title="Pick a conversation" description="Choose one on the left, or start a new conversation with your team." action={<Button onClick={() => setCreating(true)}>New conversation</Button>} />
        )}
      </div>
      <NewConversationDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}
