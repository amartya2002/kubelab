import { Keyboard } from "lucide-react";
import { Button } from "@ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@ui/ui/dialog";
import { Kbd } from "@ui/ui/kbd";
import { GLOBAL_SHORTCUT_GROUPS } from "../hooks/use-keyboard-shortcuts";

/** Every shortcut in one place. `?` and Cmd/Ctrl+/ open it; Esc closes it. */
export function ShortcutsButton({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <>
      <Button type="button" variant="ghost" size="icon-sm" onClick={() => onOpenChange(true)} aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)"><Keyboard /></Button>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[80dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Keyboard shortcuts</DialogTitle>
            <DialogDescription>Single keys never fire while typing. Cmd/Ctrl combos work everywhere. Combos owned by the browser (minimize, hide, close tab) are never bound.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            {GLOBAL_SHORTCUT_GROUPS.map((g) => (
              <section key={g.label} aria-label={g.label}>
                <h3 className="label-caps pb-1.5">{g.label}</h3>
                <ul className="grid gap-1">
                  {g.items.map((it) => (
                    <li key={`${g.label}-${it.action}`} className="flex items-center justify-between gap-3 text-[13px]">
                      <span className="text-muted-foreground">{it.action}</span>
                      <Kbd>{it.keys}</Kbd>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
