import * as React from "react";

/** Where the side chat is remembered. Open state is a per-browser preference; the chat itself lasts for the tab. */
const read = (storage: () => Storage, key: string) => { try { return storage().getItem(key); } catch { return null; } };
const write = (storage: () => Storage, key: string, value: string | null) => {
  try { if (value === null) storage().removeItem(key); else storage().setItem(key, value); } catch { /* not remembered */ }
};
const local = () => window.localStorage;
const session = () => window.sessionStorage;

/** Open/closed state of the side panel and the id of its temporary conversation, per workspace. */
export function useSideChat(workspaceId: string) {
  const openKey = `relay.sidechat.open.${workspaceId}`;
  const chatKey = `relay.sidechat.chat.${workspaceId}`;
  const [open, setOpenState] = React.useState(() => read(local, openKey) === "1");
  const [conversationId, setConversationState] = React.useState<string | null>(() => read(session, chatKey));
  const setOpen = React.useCallback((next: boolean) => { setOpenState(next); write(local, openKey, next ? "1" : "0"); }, [openKey]);
  const setConversationId = React.useCallback((next: string | null) => { setConversationState(next); write(session, chatKey, next); }, [chatKey]);
  return { open, setOpen, conversationId, setConversationId };
}
