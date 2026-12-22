import { CheckCircle2, ChevronDown, ChevronRight, CircleDashed, Wrench, XCircle } from "lucide-react";
import * as React from "react";
import { Button } from "@ui/ui/button";
import type { Employee, Message } from "@/shared/api/types";
import { timeOfDay } from "@/shared/lib/format";

export interface ToolCall {
  id: string;
  tool: string;
  title: string;
  detail: string;
  createdAt: string;
  status: Message["status"];
}

export function activityTool(message: Message): ToolCall {
  const metadata = message.metadata && typeof message.metadata === "object" ? message.metadata as Record<string, unknown> : {};
  return { id: message.id, tool: String(metadata.tool ?? "tool"), title: String(metadata.title ?? message.content), detail: String(metadata.detail ?? ""), createdAt: message.createdAt, status: message.status };
}

function summaryFor(calls: ToolCall[]): string {
  if (calls.length === 1) return calls[0]!.title;
  const verbs = calls.map((call) => call.title.match(/^([A-Za-z]+)/)?.[1]?.toLowerCase());
  const verb = verbs[0];
  if (verb && verbs.every((value) => value === verb)) return `${verb[0]!.toUpperCase()}${verb.slice(1)} ${calls.length} actions`;
  return `Completed ${calls.length} actions`;
}

/** Groups consecutive tool calls from the same employee with expand/collapse. */
export function ToolCallGroup({ calls, employee, time }: { calls: ToolCall[]; employee?: Employee; time: string }) {
  const [expanded, setExpanded] = React.useState(false);
  if (calls.length === 0) return null;
  
  const failed = calls.some((call) => call.status === "failed");
  const running = calls.some((call) => call.status === "streaming");
  const StatusIcon = failed ? XCircle : running ? CircleDashed : CheckCircle2;
  const statusLabel = failed ? "Failed" : running ? "Running" : "Completed";
  
  return (
    <div className="min-w-0 rounded-lg border border-border/70 bg-sunken/55 text-xs" data-kind="activity-group">
      <Button
        variant="ghost"
        size="sm"
        className="h-auto w-full min-w-0 justify-start gap-2 px-3 py-2 text-left font-normal"
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? <ChevronDown className="size-4 shrink-0" /> : <ChevronRight className="size-4 shrink-0" />}
        <StatusIcon className={`size-3.5 shrink-0 ${failed ? "text-destructive" : running ? "animate-spin text-brand" : "text-emerald-600 dark:text-emerald-400"}`} />
        <span className="min-w-0 flex-1"><span className="font-medium text-foreground">{summaryFor(calls)}</span><span className="ml-1.5 text-muted-foreground">{calls.length > 1 ? `${calls.length} operations` : statusLabel}</span></span>
        <time className="shrink-0 text-[11px] text-muted-foreground" dateTime={time}>{timeOfDay(time)}</time>
      </Button>
      {expanded && (
        <div className="border-t border-border/70 px-3 py-2">
          <p className="mb-1.5 text-[11px] text-muted-foreground">{employee?.name ?? "Employee"} · {statusLabel.toLowerCase()}</p>
          <ul className="space-y-1.5 text-xs text-muted-foreground">
            {calls.map((c) => (
              <li key={c.id} className="flex min-w-0 items-start gap-2">
                <Wrench className="mt-0.5 size-3 shrink-0" />
                <span className="min-w-0 flex-1 break-words">{c.title}{c.detail ? ` · ${c.detail}` : ""}</span>
                <time className="text-[11px]" dateTime={c.createdAt}>{timeOfDay(c.createdAt)}</time>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
