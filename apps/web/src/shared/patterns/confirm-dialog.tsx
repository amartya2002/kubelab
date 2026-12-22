import * as React from "react";
import { Button } from "@ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@ui/ui/dialog";
import { Input } from "@ui/ui/input";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  /** When set, the user must type this text before confirming, e.g. the workspace name. */
  requireText?: string;
  loading?: boolean;
  /** Return a promise to keep the dialog open, with the button spinning, until the work is done. */
  onConfirm: () => void | Promise<unknown>;
}

/** Confirmation for irreversible or high-impact actions. */
export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel = "Confirm", destructive, requireText, loading, onConfirm }: ConfirmDialogProps) {
  const [typed, setTyped] = React.useState("");
  React.useEffect(() => {
    if (!open) setTyped("");
  }, [open]);
  const blocked = !!requireText && typed !== requireText;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] sm:max-w-sm"><DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader><div className="-mx-4 min-h-0 flex-1 overflow-y-auto px-4 py-1">
        {requireText && (
          <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
            Type <span className="font-mono text-foreground">{requireText}</span> to confirm
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </label>
        )}
      </div><DialogFooter>{
          <>
            <Button variant="outline" disabled={loading} onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button variant={destructive ? "destructive" : "default"} disabled={blocked} loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
          </>
        }</DialogFooter></DialogContent>
    </Dialog>
  );
}
