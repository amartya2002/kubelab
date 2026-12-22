import type * as React from "react";
import { cn } from "@ui/lib/utils";

export interface TimelineItem {
  id: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  time: React.ReactNode;
  icon?: React.ReactNode;
  tone?: "default" | "success" | "warning" | "destructive" | "info";
}

const tones = {
  default: "bg-active text-muted-foreground",
  success: "bg-success/15 text-success",
  warning: "bg-warning/18 text-warning",
  destructive: "bg-destructive/15 text-destructive",
  info: "bg-info/15 text-info",
};

export function Timeline({ items, className }: { items: TimelineItem[]; className?: string }) {
  return (
    <ol className={cn("relative", className)}>
      {items.map((it, i) => (
        <li key={it.id} className="relative flex gap-3 pb-5 last:pb-0">
          {i < items.length - 1 && (
            <span className="absolute left-[11px] top-6 h-[calc(100%-1.5rem)] w-px bg-border" />
          )}
          <span
            className={cn(
              "z-[1] mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full [&_svg]:size-3",
              tones[it.tone ?? "default"],
            )}
          >
            {it.icon ?? <span className="size-1.5 rounded-full bg-current" />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <div className="text-[13px] font-medium">{it.title}</div>
              <time className="shrink-0 text-xs text-faint tabular">{it.time}</time>
            </div>
            {it.description && (
              <div className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{it.description}</div>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
