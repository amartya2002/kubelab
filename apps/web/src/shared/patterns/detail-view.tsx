import * as React from "react";
import { useAppearance } from "@ui/lib/appearance";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@ui/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@ui/ui/sheet";

/**
 * Opens a record as a centered modal (Jira-style) or a side drawer, per the
 * "Open records in" appearance setting. Content stays mounted while the close
 * animation plays, so pass the record whenever you have it and `open` to toggle.
 */
export function DetailView({ open, onOpenChange, title, description, size = "lg", bare, modal, children }: { open: boolean; onOpenChange: (open: boolean) => void; title: React.ReactNode; description?: React.ReactNode; size?: "md" | "lg"; /** Always open as a centered modal, whatever the appearance setting says. */ modal?: boolean; /** The content draws its own header and close button (modal only; the drawer keeps its frame). */ bare?: boolean; children: React.ReactNode }) {
  const { appearance } = useAppearance();
  // Hold the last rendered children so the exit animation does not flash empty.
  const last = React.useRef<{ title: React.ReactNode; description?: React.ReactNode; children: React.ReactNode }>({ title, description, children });
  if (open) last.current = { title, description, children };
  const shown = last.current;
  const wide = size === "lg" ? "sm:max-w-6xl" : "sm:max-w-4xl";
  return appearance.detailView === "drawer" && !modal ? (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        <SheetHeader className="border-b pr-12">
          <SheetTitle className="truncate">{shown.title}</SheetTitle>
          <SheetDescription className={shown.description ? undefined : "sr-only"}>{shown.description ?? "Details panel"}</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{shown.children}</div>
      </SheetContent>
    </Sheet>
  ) : (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {bare ? (
        <DialogContent showCloseButton={false} className={`h-[min(850px,calc(100dvh-2rem))] max-h-none gap-0 overflow-hidden p-0 ${wide}`}>
          <DialogTitle className="sr-only">{shown.title}</DialogTitle>
          <DialogDescription className="sr-only">{shown.description ?? "Details"}</DialogDescription>
          <div className="flex min-h-0 flex-1 flex-col">{shown.children}</div>
        </DialogContent>
      ) : (
        <DialogContent className={`h-[min(850px,calc(100dvh-2rem))] max-h-none ${wide}`}>
          <DialogHeader>
            <DialogTitle>{shown.title}</DialogTitle>
            {shown.description && <DialogDescription>{shown.description}</DialogDescription>}
          </DialogHeader>
          <div className="-mx-4 min-h-0 flex-1 overflow-y-auto px-4">{shown.children}</div>
        </DialogContent>
      )}
    </Dialog>
  );
}
