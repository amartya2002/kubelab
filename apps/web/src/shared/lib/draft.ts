import * as React from "react";

/**
 * An unsent message, remembered per conversation. Saved drafts survive a refresh (localStorage); drafts of temporary
 * conversations live in sessionStorage so they stay isolated and are gone when the tab closes. Storage failures are
 * ignored: the draft simply is not remembered.
 */
const store = (temporary: boolean) => { try { return temporary ? window.sessionStorage : window.localStorage; } catch { return null; } };
const keyOf = (workspaceId: string, conversationId: string) => `relay.draft.${workspaceId}.${conversationId}`;

export function useDraft(workspaceId: string, conversationId: string, temporary: boolean): [string, (text: string) => void, () => void] {
  const key = keyOf(workspaceId, conversationId);
  const [text, setText] = React.useState(() => { try { return store(temporary)?.getItem(key) ?? ""; } catch { return ""; } });
  const save = React.useCallback((next: string) => {
    setText(next);
    try { const s = store(temporary); if (!s) return; if (next) s.setItem(key, next); else s.removeItem(key); } catch { /* not remembered */ }
  }, [key, temporary]);
  const clear = React.useCallback(() => save(""), [save]);
  return [text, save, clear];
}

/** Removes the stored draft of a conversation that no longer exists. */
export function forgetDraft(workspaceId: string, conversationId: string) {
  for (const temporary of [false, true]) { try { store(temporary)?.removeItem(keyOf(workspaceId, conversationId)); } catch { /* nothing to forget */ } }
}
