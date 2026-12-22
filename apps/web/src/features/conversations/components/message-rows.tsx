import type { Employee, Message } from "@/shared/api/types";
import { MessageItem, type MessageContext } from "./message-item";
import { activityTool, ToolCallGroup } from "./tool-call-group";

/** The rows of a conversation: text messages (grouped by speaker) and runs of tool calls folded into one block. */
export function MessageRows({ messages, employees, ctx }: { messages: Message[]; employees: Map<string, Employee>; ctx: MessageContext }) {
  return (
    <>
      {messages.map((m, i) => {
        if (m.kind === "activity" && (!messages[i - 1] || messages[i - 1]!.kind !== "activity" || messages[i - 1]!.authorId !== m.authorId || messages[i - 1]!.executionId !== m.executionId)) {
          const calls = [];
          for (let j = i; j < messages.length; j += 1) {
            const next = messages[j]!;
            if (next.kind !== "activity" || next.authorId !== m.authorId || next.executionId !== m.executionId) break;
            calls.push(activityTool(next));
          }
          return <ToolCallGroup key={m.id} calls={calls} employee={employees.get(m.authorId)} time={m.createdAt} />;
        }
        if (m.kind === "activity") return null;
        const prev = messages[i - 1];
        const grouped = !!prev && prev.kind === "text" && m.kind === "text" && prev.authorType === m.authorType && prev.authorId === m.authorId;
        return <MessageItem key={m.id} message={m} ctx={ctx} grouped={grouped} />;
      })}
    </>
  );
}
