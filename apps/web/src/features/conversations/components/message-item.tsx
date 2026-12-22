import { AlertTriangle, ArrowRightLeft, BookMarked, Check, Copy, HelpCircle, RotateCcw, Wrench } from "lucide-react";
import * as React from "react";
import { Message as ChatMessage, MessageAction, MessageActions, MessageContent, MessageResponse } from "@ui/components/ai-elements/message";
import { Button } from "@ui/ui/button";
import type { Employee, Message } from "@/shared/api/types";
import { EmployeeAvatar, UserAvatar } from "@/shared/components/employee";
import { timeOfDay } from "@/shared/lib/format";
import { Markdown } from "@/shared/patterns/markdown";
import { extractHtml, HtmlViewer } from "./html-viewer";

export interface MessageContext {
  employees: Map<string, Employee>;
  userName: string;
  /** Executions that failed and have not been retried: the error message offers a retry for these. */
  retryable: Set<string>;
  onRetry: (executionId: string) => void;
  onSend: (text: string) => Promise<void>;
}

/** Markdown with streaming-safe parsing and highlighted code blocks (AI Elements MessageResponse). */
function Prose({ text, streaming }: { text: string; streaming: boolean }) {
  return <div className="prose-chat min-w-0 text-sm leading-6 [&_pre]:my-2 [&_p]:my-1.5 first:[&_p]:mt-0"><MessageResponse isAnimating={streaming}>{text}</MessageResponse></div>;
}

/** One line in the timeline: who said it, what, when. The speaker is always obvious: name, role and avatar lead each message. */
export const MessageItem = React.memo(function MessageItem({ message, ctx, grouped }: { message: Message; ctx: MessageContext; grouped: boolean }) {
  const employee = message.authorType === "employee" ? ctx.employees.get(message.authorId) : undefined;
  const streaming = message.status === "streaming";
  const [copied, setCopied] = React.useState(false);
  const copy = React.useCallback(async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      // clipboard unavailable; no toast here to avoid noise in tests
    }
  }, [message.content]);
  const failedExec = message.executionId && ctx.retryable.has(message.executionId) ? message.executionId : null;
  const time = <time className="text-[11px] text-muted-foreground" dateTime={message.createdAt}>{timeOfDay(message.createdAt)}</time>;

  if (message.kind === "system") return <div className="py-1 text-left text-xs text-muted-foreground" data-kind="system">{message.content}</div>;

  if (message.kind === "activity") {
    return (
      <div className="flex items-center gap-2 pl-10 text-xs text-muted-foreground" data-kind="activity">
        <Wrench className="size-3.5 shrink-0" />
        <span className="min-w-0 truncate"><span className="font-medium text-foreground/80">{employee?.name ?? "Employee"}</span> {message.content}</span>
        {time}
      </div>
    );
  }

  if (message.kind === "handoff" || message.kind === "context" || message.kind === "blocker" || message.kind === "error") {
    const tone = message.kind === "error" ? "border-destructive/40 bg-destructive/5" : message.kind === "blocker" ? "border-amber-500/40 bg-amber-500/5" : "border-hair bg-sunken";
    const Icon = message.kind === "handoff" ? ArrowRightLeft : message.kind === "context" ? BookMarked : message.kind === "blocker" ? HelpCircle : AlertTriangle;
    const failedExec = message.kind === "error" && message.executionId && ctx.retryable.has(message.executionId) ? message.executionId : null;
    return (
      <div className={`ml-10 flex items-start gap-2.5 rounded-lg border px-3 py-2 text-[13px] ${tone}`} data-kind={message.kind}>
        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium capitalize text-muted-foreground">{message.kind === "context" ? "Context update" : message.kind}{employee ? ` · ${employee.name}` : ""} · {time}</div>
          <div className="mt-0.5 whitespace-pre-wrap break-words">{message.content}</div>
          {failedExec && <Button size="sm" variant="outline" className="mt-2" onClick={() => ctx.onRetry(failedExec)}>Retry</Button>}
        </div>
      </div>
    );
  }

  const isUser = message.authorType === "user";
  const html = !isUser && !streaming ? extractHtml(message.content) : null;

  return (
    <div className="group/msg flex min-w-0 gap-2.5" data-kind="text" data-author={isUser ? "user" : "employee"} data-status={message.status}>
      <div className="w-7 shrink-0 pt-0.5">{grouped ? null : isUser ? <UserAvatar name={ctx.userName} size="sm" /> : <EmployeeAvatar employee={employee} name={employee?.name ?? "Employee"} size="sm" />}</div>
      <div className="min-w-0 flex-1">
        {!grouped && (
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-[13px] font-semibold">{isUser ? "You" : employee?.name ?? "Employee"}</span>
            {employee && <span className="min-w-0 truncate text-xs text-muted-foreground">{employee.role}</span>}
            {time}
          </div>
        )}
        <ChatMessage from={isUser ? "user" : "assistant"} className="max-w-full group-[.is-user]:max-w-[min(100%,38rem)]">
          <MessageContent className="w-full max-w-full group-[.is-user]:ml-0 group-[.is-user]:bg-secondary group-[.is-user]:px-3 group-[.is-user]:py-2">
            {message.content === "" && streaming ? <span className="inline-flex gap-1 py-1" aria-label={`${employee?.name ?? "Employee"} is typing`}><span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60" /><span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:120ms]" /><span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:240ms]" /></span>
              : isUser ? <Markdown className="min-w-0 break-words text-sm leading-6">{message.content}</Markdown> : <Prose text={message.content} streaming={streaming} />}
          </MessageContent>
        </ChatMessage>
        {html && <HtmlViewer html={html} onSend={ctx.onSend} />}
        {message.status === "failed" && <div className="mt-1 text-xs text-destructive">This message was cut short.</div>}
        {!streaming && message.content && (
          <MessageActions className="mt-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover/msg:opacity-100">
            <MessageAction tooltip={copied ? "Copied" : "Copy message"} onClick={() => void copy()} aria-label="Copy message">
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            </MessageAction>
            {failedExec && (
              <MessageAction tooltip="Retry" onClick={() => ctx.onRetry(failedExec)} aria-label="Retry execution">
                <RotateCcw className="size-3.5" />
              </MessageAction>
            )}
          </MessageActions>
        )}
      </div>
    </div>
  );
});
