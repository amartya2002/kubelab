import * as React from "react";
import { Button } from "@ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@ui/ui/dialog";
import { Banner } from "@ui/ui/banner";
import { ApiError, describeError } from "@/shared/api/client";

/** Field errors by name, from a 422 answer. */
export function fieldErrors(error: unknown): Record<string, string> {
  return error instanceof ApiError ? error.fieldErrors : {};
}

/**
 * A dialog around a form. `onSubmit` may throw: the message is shown inside the dialog and the dialog stays open, so
 * nothing the person typed is lost. Closing resets the error.
 */
export function FormDialog({ open, onOpenChange, title, description, submitLabel = "Save", onSubmit, children, wide, submitDisabled }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description?: string; submitLabel?: string; onSubmit: () => Promise<unknown>; children: (errors: Record<string, string>) => React.ReactNode; wide?: boolean; submitDisabled?: boolean }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);
  React.useEffect(() => { if (!open) { setError(null); setBusy(false); } }, [open]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit();
      onOpenChange(false);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const errors = fieldErrors(error);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={wide ? "sm:max-w-lg" : undefined}>
        <form onSubmit={submit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          {error != null && Object.keys(errors).length === 0 && <Banner tone="danger" title="Could not save" description={describeError(error)} />}
          <div className="grid gap-4">{children(errors)}</div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={busy} disabled={submitDisabled}>{submitLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
