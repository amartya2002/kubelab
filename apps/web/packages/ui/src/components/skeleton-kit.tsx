import type * as React from "react";
import { Skeleton } from "@ui/ui/skeleton";
import { cn } from "@ui/lib/utils";


const widths = ["w-3/4", "w-1/2", "w-2/3", "w-5/6", "w-2/5"];

export { Skeleton };

/** A list of rows (avatar, two lines, trailing chip): the shape of most tables and inboxes. */
export function SkeletonRows({ rows = 6, className }: { rows?: number; className?: string }) {
  return (
    <div data-slot="skeleton-rows" className={cn("divide-y rounded-lg border-hair bg-card", className)} aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3.5" style={{ opacity: 1 - i * 0.1 }}>
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className={cn("h-3.5", widths[i % widths.length])} />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-5 w-14 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** A grid of cards: boards, integrations, widgets. */
export function SkeletonCards({ cards = 6, className }: { cards?: number; className?: string }) {
  return (
    <div className={cn("grid gap-3 sm:grid-cols-2 lg:grid-cols-3", className)} aria-hidden>
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className="space-y-3 rounded-lg border-hair bg-card p-4">
          <div className="flex items-center gap-3"><Skeleton className="size-9 rounded-lg" /><Skeleton className="h-4 w-1/2" /></div>
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-4/5" />
        </div>
      ))}
    </div>
  );
}

/** Settings and detail forms: label over field, repeated. */
export function SkeletonForm({ fields = 4, className }: { fields?: number; className?: string }) {
  return (
    <div className={cn("max-w-xl space-y-5", className)} aria-hidden>
      {Array.from({ length: fields }, (_, i) => (
        <div key={i} className="space-y-2"><Skeleton className="h-3 w-24" /><Skeleton className="h-9 w-full rounded-lg" /></div>
      ))}
      <Skeleton className="h-9 w-24 rounded-lg" />
    </div>
  );
}

/** A title, a paragraph and a side column: a single post or task. */
export function SkeletonDetail({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-5 p-6", className)} aria-hidden>
      <Skeleton className="h-6 w-2/3" />
      <div className="flex gap-2"><Skeleton className="h-5 w-16 rounded-full" /><Skeleton className="h-5 w-20 rounded-full" /></div>
      <div className="space-y-2.5"><Skeleton className="h-3.5 w-full" /><Skeleton className="h-3.5 w-11/12" /><Skeleton className="h-3.5 w-4/5" /><Skeleton className="h-3.5 w-2/3" /></div>
      <div className="space-y-3 pt-2">{[0, 1].map((i) => <div key={i} className="flex gap-3"><Skeleton className="size-7 shrink-0 rounded-full" /><Skeleton className="h-14 flex-1 rounded-xl" /></div>)}</div>
    </div>
  );
}

/** Kanban columns with a few cards each. */
export function SkeletonBoard({ columns = 4 }: { columns?: number }) {
  return (
    <div className="flex gap-3 overflow-hidden p-4" aria-hidden>
      {Array.from({ length: columns }, (_, c) => (
        <div key={c} className="w-72 shrink-0 space-y-2.5 rounded-lg bg-sunken p-3" style={{ opacity: 1 - c * 0.12 }}>
          <Skeleton className="h-4 w-24" />
          {Array.from({ length: 3 - (c % 2) }, (_, i) => <div key={i} className="space-y-2 rounded-lg border-hair bg-card p-3"><Skeleton className="h-3.5 w-5/6" /><Skeleton className="h-3 w-1/2" /></div>)}
        </div>
      ))}
    </div>
  );
}

/** The page frame every admin page uses (same width and gutter as PageContainer), with a title block, while its content loads. */
export function SkeletonPage({ children }: { children: React.ReactNode }) {
  return (
    <div data-slot="page" className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 py-6 md:px-6" aria-hidden>
      <div data-slot="skeleton-head" className="space-y-2"><Skeleton className="h-6 w-44" /><Skeleton className="h-3.5 w-72 max-w-full" /></div>
      {children}
    </div>
  );
}

/** Workspace chrome, drawn exactly like the real shell (top bar, sidebar, content) so nothing moves when it arrives. */
export function SkeletonShell() {
  return (
    <div className="flex h-dvh min-h-[480px] w-full flex-col overflow-hidden bg-background" aria-hidden>
      <div className="flex h-12 shrink-0 items-center gap-3 border-hair-b px-4">
        <Skeleton className="size-6" /><Skeleton className="h-4 w-14" />
        <div className="flex-1" />
        <Skeleton className="h-8 w-56 max-sm:hidden" /><Skeleton className="size-8 rounded-full" />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="sb-aside hidden shrink-0 border-hair-r md:block" style={{ width: "var(--sidebar-width, 232px)" }}>
          <div className="space-y-2 px-3 py-3"><Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-full" /></div>
          <div className="space-y-1.5 px-2">{Array.from({ length: 9 }, (_, i) => <Skeleton key={i} className="h-7 w-full" style={{ opacity: 1 - i * 0.08 }} />)}</div>
        </div>
        <div className="min-w-0 flex-1 overflow-hidden"><SkeletonPage><SkeletonRows /></SkeletonPage></div>
      </div>
    </div>
  );
}
