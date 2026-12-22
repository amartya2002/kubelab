import { ChevronDown, FileText, MessagesSquare, MoreHorizontal, Pencil, Plus, Search, Timer, Trash2 } from "lucide-react";
import * as React from "react";
import { navigate } from "@ui/lib/router";
import { Button } from "@ui/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@ui/ui/dropdown-menu";
import { FormDialog } from "@/shared/components/form-dialog";
import { EmptyState } from "@ui/ui/empty-state";
import { Input } from "@ui/ui/input";
import { cn } from "@ui/lib/utils";
import type { ConversationListItem } from "@/shared/api/types";
import { Choice } from "@/shared/components/choice";
import { ConfirmDialog } from "@/shared/patterns/confirm-dialog";
import { relativeTime } from "@/shared/lib/format";
import { Loading, useDebounced } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";
import { AnimatedSelectionList } from "@ui/lib/animated-selection";

const ALL = "all";
const GENERAL = "general";

function Row({ c, active, subtitle, onOpen, onAction }: { c: ConversationListItem; active: boolean; subtitle: string; onOpen: () => void; onAction: (action: "rename" | "summarize" | "delete") => void }) {
  return (
    <li className="group relative min-w-0 overflow-hidden rounded-lg" data-selection-item="" data-active={active ? "true" : "false"}>
      <button type="button" onClick={onOpen} aria-current={active ? "page" : undefined} className="relative z-10 flex w-full min-w-0 flex-1 flex-col gap-0.5 rounded-lg px-3 py-2.5 text-left transition-colors">
        <span className="flex min-w-0 items-center gap-2"><span className="min-w-0 truncate text-[13px] font-medium">{c.title}</span>{c.activeExecutions > 0 && <span className="size-2 shrink-0 animate-pulse rounded-full bg-emerald-500" title="Someone is working" />}<span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{relativeTime(c.lastMessageAt)}</span></span>
        <span className="min-w-0 truncate text-xs text-muted-foreground">{subtitle}</span>
      </button>
      <div className="pointer-events-none absolute inset-0 z-20"><DropdownMenu>
        <DropdownMenuTrigger render={<Button size="icon-xs" variant="ghost" className="pointer-events-auto absolute top-3 right-3 z-10 bg-background/80 opacity-100 backdrop-blur-sm sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 data-[popup-open]:opacity-100" aria-label={`Actions for ${c.title}`} />}><MoreHorizontal /></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => onAction("rename")}><Pencil /> Rename</DropdownMenuItem>
          <DropdownMenuItem onClick={() => onAction("summarize")}><FileText /> Full summarize</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => onAction("delete")}><Trash2 /> Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu></div>
    </li>
  );
}

/** Conversation history: filterable by project, searchable by title and message text. Temporary chats are listed apart. */
export function ConversationList({ activeId, onNew }: { activeId?: string; onNew: () => void }) {
  const { id, api } = useWorkspace();
  const [q, setQ] = React.useState("");
  const [project, setProject] = React.useState(ALL);
  const [showTemp, setShowTemp] = React.useState(true);
  const [rename, setRename] = React.useState<ConversationListItem | null>(null);
  const [deleting, setDeleting] = React.useState<ConversationListItem | null>(null);
  const [renameTitle, setRenameTitle] = React.useState("");
  const search = useDebounced(q.trim(), 250);
  const projects = useWorkspaceRead(["projects", "options"], (a) => a.projects({ limit: 200 }));
  const list = useWorkspaceRead(["conversations", "list", project, search], (a) => a.conversations({ projectId: project === ALL || project === GENERAL ? undefined : project, q: search || undefined, limit: 100 }));
  const temps = useWorkspaceRead(["conversations", "temporary"], (a) => a.conversations({ kind: "temporary", limit: 50 }));
  const hits = useWorkspaceRead(["search", search], (a) => a.search(search), { enabled: search.length >= 2 });
  const projectName = new Map((projects.data?.items ?? []).map((p) => [p.id, p.name]));
  const items = (list.data?.items ?? []).filter((c) => project !== GENERAL || !c.projectId);
  const messageHits = (hits.data?.items ?? []).filter((h) => h.kind === "message");
  const open = (cid: string) => navigate(`/w/${id}/conversations/${cid}`);
  const subtitle = (c: ConversationListItem) => [c.projectId ? projectName.get(c.projectId) : "General", c.lastMessage].filter(Boolean).join(" · ");
  const tempItems = temps.data?.items ?? [];
  const remove = async (conversationId: string) => {
    await api.deleteConversation(conversationId);
    setDeleting(null);
    list.reload();
    if (conversationId === activeId) navigate(`/w/${id}/conversations`);
  };
  const action = (c: ConversationListItem, next: "rename" | "summarize" | "delete") => {
    if (next === "rename") { setRename(c); setRenameTitle(c.title); }
    else if (next === "delete") setDeleting(c);
    else navigate(`/w/${id}/conversations/${c.id}?summarize=1`);
  };
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="grid gap-2.5 px-4 pt-4 pb-3">
        <div className="flex items-center gap-2">
          <h2 className="flex-1 text-sm font-semibold">Conversations</h2>
          <Button size="sm" onClick={onNew}><Plus /> New</Button>
        </div>
        <div className="flex items-center gap-2"><div className="relative min-w-0 flex-1"><Search className="pointer-events-none absolute top-2 left-2 size-3.5 text-muted-foreground" /><Input aria-label="Search conversations" placeholder="Search" className="h-7 pl-7 text-xs" value={q} onChange={(e) => setQ(e.target.value)} /></div><Choice size="sm" className="h-7 w-32 shrink-0 text-xs" aria-label="Show conversations from" value={project} onChange={setProject} options={[{ value: ALL, label: "Everything" }, { value: GENERAL, label: "General chats" }, ...(projects.data?.items ?? []).filter((p) => !p.archivedAt).map((p) => ({ value: p.id, label: p.name }))]} /></div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-3 scrollbar-thin">
        {list.loading && !list.data ? <Loading shape="rows" /> : items.length === 0 && messageHits.length === 0 && tempItems.length === 0 ? (
          <EmptyState icon={<MessagesSquare />} title={search ? "No matches" : "No conversations yet"} description={search ? "Try different words." : "Start one with your team."} action={!search ? <Button onClick={onNew}><Plus /> New conversation</Button> : undefined} />
        ) : (
          <AnimatedSelectionList active={activeId} className="-mx-0">
            <ul aria-label="Conversations" className="grid grid-cols-1 gap-0.5">{items.map((c) => <Row key={c.id} c={c} active={c.id === activeId} subtitle={subtitle(c)} onOpen={() => open(c.id)} onAction={(next) => action(c, next)} />)}</ul>
          </AnimatedSelectionList>
        )}
        {messageHits.length > 0 && (
          <div className="mt-3">
            <h3 className="label-caps px-3 pb-1">In messages</h3>
            <ul aria-label="Matching messages">{messageHits.map((m) => <li key={m.id} className="min-w-0"><button type="button" onClick={() => open(m.conversationId ?? "")} className="flex w-full min-w-0 flex-col gap-0.5 rounded-lg px-3 py-2 text-left hover:bg-accent/60"><span className="text-xs text-muted-foreground">{m.title}</span><span className="line-clamp-2 text-[13px]">{m.snippet}</span></button></li>)}</ul>
          </div>
        )}
        {tempItems.length > 0 && !search && (
          <div className="mt-4">
            <button type="button" onClick={() => setShowTemp(!showTemp)} aria-expanded={showTemp} className="label-caps flex w-full items-center gap-1.5 px-3 pb-1"><Timer className="size-3" /> Temporary <ChevronDown className={cn("ml-auto size-3 transition-transform", !showTemp && "-rotate-90")} /></button>
            {showTemp && <AnimatedSelectionList active={activeId}><ul aria-label="Temporary conversations" className="grid grid-cols-1 gap-0.5">{tempItems.map((c) => <Row key={c.id} c={c} active={c.id === activeId} subtitle="Deleted automatically" onOpen={() => open(c.id)} onAction={(next) => action(c, next)} />)}</ul></AnimatedSelectionList>}
          </div>
        )}
      </div>
      <FormDialog open={!!rename} onOpenChange={(open) => { if (!open) setRename(null); }} title="Rename conversation" submitLabel="Save" onSubmit={async () => { if (rename) { await api.updateConversation(rename.id, { title: renameTitle.trim() }); list.reload(); setRename(null); } }}>
        {(errors) => <Input aria-label="Conversation title" value={renameTitle} onChange={(e) => setRenameTitle(e.target.value)} autoFocus aria-invalid={!!errors.title} />}
      </FormDialog>
      <ConfirmDialog open={!!deleting} onOpenChange={(open) => { if (!open) setDeleting(null); }} title={`Delete “${deleting?.title ?? "conversation"}”?`} description="This permanently deletes the conversation and its messages." confirmLabel="Delete conversation" destructive onConfirm={() => deleting ? remove(deleting.id) : undefined} />
    </div>
  );
}
