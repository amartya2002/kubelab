import type * as React from "react";
import { cn } from "@ui/lib/utils";

/** A titled group inside a long form or dialog. Sections after the first are divided by a hairline. */
export function FormSection({ title, description, action, className, children }: { title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("flex flex-col gap-3 border-hair-t pt-5 first:border-0 first:pt-0", className)}>
      <div className="flex min-h-7 items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{title}</h3>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}

/** Rows in one bordered, divided box: a feature and its control, a price and its currency. */
export function FormList({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("divide-y divide-border overflow-hidden rounded-lg border-hair bg-card", className)} {...props} />;
}

export function FormListRow({ title, description, children, className }: { title?: React.ReactNode; description?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-h-12 items-center justify-between gap-4 px-3 py-2 text-[13px]", className)}>
      {title && <div className="min-w-0"><div className="truncate font-medium">{title}</div>{description && <div className="truncate text-xs text-muted-foreground">{description}</div>}</div>}
      {children && <div className="flex shrink-0 items-center gap-3">{children}</div>}
    </div>
  );
}
