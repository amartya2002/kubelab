import type { Message } from "@/shared/api/types";

/** What the server sends in an ephemeral `message.delta` event. */
export interface Delta { messageId: string; offset: number; text: string }

export type DeltaResult = { kind: "applied" | "duplicate"; message: Message } | { kind: "gap" } | { kind: "unknown" };

/**
 * Applies one streamed delta to the message it belongs to. `offset` is the UTF-16 length of the text the server had
 * before this delta, so applying is idempotent: a repeated or overlapping delta adds only what is new, and a delta that
 * starts beyond what we have (we missed text) reports a gap so the caller re-reads the message.
 */
export function applyDelta(messages: Message[], delta: Delta): { messages: Message[]; result: DeltaResult } {
  const i = messages.findIndex((m) => m.id === delta.messageId);
  if (i < 0) return { messages, result: { kind: "unknown" } };
  const current = messages[i]!;
  const have = current.content.length;
  if (delta.offset > have) return { messages, result: { kind: "gap" } };
  const end = delta.offset + delta.text.length;
  if (end <= have) return { messages, result: { kind: "duplicate", message: current } };
  const next = { ...current, content: current.content + delta.text.slice(have - delta.offset), status: "streaming" as const };
  const copy = messages.slice();
  copy[i] = next;
  return { messages: copy, result: { kind: "applied", message: next } };
}

/**
 * Inserts or replaces a message, keeping the list ordered by ID (IDs are time-ordered). A snapshot from the server must
 * not shorten text we already streamed: the server persists streaming text in batches, so its copy can lag behind.
 */
export function upsertMessage(messages: Message[], incoming: Message): Message[] {
  const i = messages.findIndex((m) => m.id === incoming.id);
  if (i < 0) {
    const copy = [...messages, incoming];
    copy.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return copy;
  }
  const existing = messages[i]!;
  const merged = incoming.status === "streaming" && existing.content.length > incoming.content.length ? { ...incoming, content: existing.content } : incoming;
  const copy = messages.slice();
  copy[i] = merged;
  return copy;
}
