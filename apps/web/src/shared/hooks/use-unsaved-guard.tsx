import * as React from "react";
import { setNavigationGuard } from "@ui/lib/router";
import { ConfirmDialog } from "@/shared/patterns/confirm-dialog";

/** Every page with unsaved changes on screen right now. */
const dirtyPages = new Set<symbol>();

/**
 * While `dirty`, closing the tab asks first (the browser's own prompt), and so does leaving the page from inside the
 * app: `<UnsavedNavigationGuard />` (mounted once, in the app) stops the move and asks. Call it before any early return.
 */
export function useUnsavedGuard(dirty: boolean): void {
  const id = React.useRef(Symbol("unsaved"));
  React.useEffect(() => {
    if (!dirty) return;
    const mine = id.current;
    dirtyPages.add(mine);
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Older browsers need a return value to show the prompt.
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      dirtyPages.delete(mine);
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty]);
}

/** True when some page on screen has changes that would be lost by leaving it. */
export const hasUnsavedChanges = () => dirtyPages.size > 0;

/** Holds back a move to another page while something is unsaved, and asks whether to leave. Mount once. */
export function UnsavedNavigationGuard() {
  const [held, setHeld] = React.useState<{ proceed: () => void } | null>(null);
  React.useEffect(() => setNavigationGuard((to, proceed, from) => {
    if (!hasUnsavedChanges()) return false;
    // Tabs and filters inside one page change only the query string; the page keeps its draft.
    if (new URL(to, window.location.origin).pathname === new URL(from, window.location.origin).pathname) return false;
    setHeld({ proceed });
    return true;
  }), []);
  return (
    <ConfirmDialog
      open={held !== null}
      onOpenChange={(open) => { if (!open) setHeld(null); }}
      title="Leave without saving?"
      description="You have changes that are not saved. If you leave this page they will be lost."
      confirmLabel="Leave page"
      destructive
      onConfirm={() => { const move = held; setHeld(null); move?.proceed(); }}
    />
  );
}
