import { describe, expect, it } from "vitest";
import type { Message } from "@/shared/api/types";
import { applyDelta, upsertMessage } from "./stream";

const msg = (over: Partial<Message> = {}): Message => ({ id: "msg_1", workspaceId: "w", conversationId: "c", authorType: "employee", authorId: "e", kind: "text", content: "", status: "streaming", executionId: null, metadata: {}, createdAt: "", updatedAt: "", ...over });

describe("applyDelta", () => {
  it("appends a delta that starts where the text ends", () => {
    const r = applyDelta([msg({ content: "Hello" })], { messageId: "msg_1", offset: 5, text: " world" });
    expect(r.messages[0]!.content).toBe("Hello world");
    expect(r.result.kind).toBe("applied");
  });
  it("ignores a delta it has already applied (idempotent)", () => {
    const start = [msg({ content: "Hello world" })];
    const r = applyDelta(start, { messageId: "msg_1", offset: 5, text: " world" });
    expect(r.messages).toBe(start);
    expect(r.result.kind).toBe("duplicate");
  });
  it("adds only the new tail of an overlapping delta", () => {
    const r = applyDelta([msg({ content: "Hello wo" })], { messageId: "msg_1", offset: 5, text: " world" });
    expect(r.messages[0]!.content).toBe("Hello world");
  });
  it("reports a gap when text was missed", () => {
    expect(applyDelta([msg({ content: "Hi" })], { messageId: "msg_1", offset: 10, text: "x" }).result.kind).toBe("gap");
  });
  it("counts offsets in UTF-16 units like the server", () => {
    const r = applyDelta([msg({ content: "a😀" })], { messageId: "msg_1", offset: 3, text: "b" });
    expect(r.messages[0]!.content).toBe("a😀b");
  });
  it("reports an unknown message", () => {
    expect(applyDelta([], { messageId: "msg_9", offset: 0, text: "x" }).result.kind).toBe("unknown");
  });
});

describe("upsertMessage", () => {
  it("keeps messages ordered by id", () => {
    const out = upsertMessage([msg({ id: "msg_2" })], msg({ id: "msg_1" }));
    expect(out.map((m) => m.id)).toEqual(["msg_1", "msg_2"]);
  });
  it("does not let a lagging snapshot shorten streamed text", () => {
    const out = upsertMessage([msg({ content: "Hello world" })], msg({ content: "Hello" }));
    expect(out[0]!.content).toBe("Hello world");
  });
  it("lets the completed message replace the text", () => {
    const out = upsertMessage([msg({ content: "Hello wor" })], msg({ content: "Hello world", status: "complete" }));
    expect(out[0]).toMatchObject({ content: "Hello world", status: "complete" });
  });
});
