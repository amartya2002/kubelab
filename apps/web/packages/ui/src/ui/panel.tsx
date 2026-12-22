import type * as React from "react";
import { cn } from "@ui/lib/utils";

/** The one bordered surface for a block of a page: optional title row with actions, then content. `flush` removes content padding for lists and tables. */
export function Panel({ title, description, actions, flush, className, children }: { title?: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; flush?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <section data-slot="panel" className={cn("overflow-hidden rounded-lg border-hair bg-card", className)}>
      {(title || actions) && (
        <header className="flex min-h-11 items-center justify-between gap-3 border-hair-b px-4 py-2.5">
          <div className="min-w-0">
            {title && <h2 className="truncate text-sm font-semibold">{title}</h2>}
            {description && <p className="truncate text-xs text-muted-foreground">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={flush ? undefined : "p-4"}>{children}</div>
    </section>
  );
}
