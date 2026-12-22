import * as React from "react";
import { Button } from "@ui/ui/button";
import { ConfirmDialog } from "@/shared/patterns/confirm-dialog";

/** A button that asks first, in the app's own dialog instead of the browser's. */
export function ConfirmButton({ title, description, confirmLabel, destructive, requireText, onConfirm, ...button }: Omit<React.ComponentProps<typeof Button>, "onClick" | "title"> & { title: string; description?: string; confirmLabel: string; destructive?: boolean; requireText?: string; onConfirm: () => void | Promise<unknown> }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button {...button} onClick={() => setOpen(true)} />
      <ConfirmDialog open={open} onOpenChange={setOpen} title={title} description={description} confirmLabel={confirmLabel} destructive={destructive} requireText={requireText} onConfirm={async () => { await onConfirm(); setOpen(false); }} />
    </>
  );
}
