import * as React from "react";
import { cn } from "@ui/lib/utils";
import { Topbar } from "@ui/ui/topbar";

export interface AppShellProps {
  /** Sidebar content, usually <AppSidebar />. Rendered fixed on desktop, in a drawer on mobile. */
  sidebar: React.ReactNode;
  topbarLeft?: React.ReactNode;
  topbarRight?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/** Sidebar + topbar + scrolling content. The layout every module (ERP, CRM, HRMS, Pulse) sits in. */
export function AppShell({ sidebar, topbarLeft, topbarRight, children, className }: AppShellProps) {
  const [open, setOpen] = React.useState(false);
  // The drawer is a phone-only layer: Escape closes it, the page behind does not scroll, and growing past the
  // breakpoint (rotating a tablet) drops it so it cannot stay open behind the fixed sidebar.
  React.useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    const wide = window.matchMedia("(min-width: 768px)");
    const onWide = () => { if (wide.matches) setOpen(false); };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => { document.body.style.overflow = overflow; document.removeEventListener("keydown", onKey); wide.removeEventListener("change", onWide); };
  }, [open]);
  return (
    <div className={cn("flex h-full min-h-[480px] w-full overflow-hidden bg-background", className)}>
      <aside className="hidden w-60 shrink-0 border-hair-r md:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button type="button" aria-label="Close navigation" className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          {/* Choosing anything in the menu (a page, a workspace) closes it. */}
          <aside className="absolute inset-y-0 left-0 w-[min(16rem,85vw)] overflow-y-auto border-hair-r bg-background pb-[env(safe-area-inset-bottom)]" onClick={(e) => { if ((e.target as HTMLElement).closest("a, button")) setOpen(false); }}>{sidebar}</aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenuClick={() => setOpen(true)} left={topbarLeft} right={topbarRight} />
        <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">{children}</main>
      </div>
    </div>
  );
}
