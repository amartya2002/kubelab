import * as React from "react";
import type { Message } from "@/shared/api/types";
import { describeError } from "@/shared/api/client";
import { useWorkspace } from "@/shared/lib/workspace";
import { applyDelta, upsertMessage, type Delta } from "../lib/stream";

export interface Progress { percent: number; label: string }

/**
 * The live message list of one conversation.
 *
 * Messages are read over HTTP, then kept current from WebSocket events: new and updated messages replace by id,
 * streamed deltas are applied by offset (so duplicates and replays are harmless), and a gap or a reconnect re-reads.
 * Several tabs on the same conversation converge because they all apply the same server events.
 */
export function useConversationFeed(conversationId: string) {
  const { api, realtime } = useWorkspace();
  const [messages, setMessages] = React.useState<Message[]>([]);
  const [hasMore, setHasMore] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [progress, setProgress] = React.useState<Record<string, Progress>>({});
  const messagesRef = React.useRef(messages);
  messagesRef.current = messages;

  const load = React.useCallback(async () => {
    try {
      const page = await api.messages(conversationId, { limit: 100 });
      setMessages((current) => page.items.reduce((acc, m) => upsertMessage(acc, m), current));
      setHasMore(page.hasMore);
      setError(null);
    } catch (e) {
      setError(describeError(e));
    } finally {
      setLoading(false);
    }
  }, [api, conversationId]);

  React.useEffect(() => {
    setMessages([]);
    setProgress({});
    setLoading(true);
    void load();
    realtime.watch(conversationId);
    let wasOpen = realtime.state === "open";
    const offState = realtime.onState((state) => {
      if (state === "open" && !wasOpen) void load(); // anything streamed while away is in the stored copy
      wasOpen = state === "open";
    });
    const offResync = realtime.onResync(() => { void load(); });
    const offEvent = realtime.onEvent((event) => {
      if (event.conversationId !== conversationId) return;
      const payload = event.payload as Record<string, unknown> | null;
      switch (event.type) {
        case "message.created":
        case "message.updated":
        case "message.completed":
          if (payload) setMessages((current) => upsertMessage(current, payload as unknown as Message));
          break;
        case "message.delta": {
          if (!payload) break;
          const { messages: next, result } = applyDelta(messagesRef.current, payload as unknown as Delta);
          if (result.kind === "applied") { messagesRef.current = next; setMessages(next); }
          else if (result.kind === "gap") void load();
          break;
        }
        case "execution.progress":
          if (payload) setProgress((p) => ({ ...p, [String(payload.executionId)]: { percent: Number(payload.percent) || 0, label: String(payload.label ?? "") } }));
          break;
        default:
      }
    });
    return () => { offState(); offResync(); offEvent(); realtime.unwatch(conversationId); };
  }, [realtime, conversationId, load]);

  const loadOlder = React.useCallback(async () => {
    const first = messagesRef.current[0];
    if (!first) return;
    const page = await api.messages(conversationId, { before: first.id, limit: 100 });
    setMessages((current) => page.items.reduce((acc, m) => upsertMessage(acc, m), current));
    setHasMore(page.hasMore);
  }, [api, conversationId]);

  const add = React.useCallback((m: Message) => setMessages((current) => upsertMessage(current, m)), []);
  return { messages, hasMore, loading, error, progress, reload: load, loadOlder, add };
}
