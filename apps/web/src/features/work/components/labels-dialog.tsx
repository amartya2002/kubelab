import { Plus, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@ui/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@ui/ui/dialog";
import { Input } from "@ui/ui/input";
import { describeError } from "@/shared/api/client";
import type { BoardLabel } from "@/shared/lib/board";
import { useWorkspace } from "@/shared/lib/workspace";

const SWATCHES = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#6366f1", "#a855f7", "#ec4899", "#64748b"];

/** Create, recolor, rename and delete a board's labels (shared by name across its projects). Edits save as you leave a field. */
export function LabelsDialog({ open, onOpenChange, boardId, labels, onChanged }: { open: boolean; onOpenChange: (open: boolean) => void; boardId: string; labels: BoardLabel[]; onChanged: () => void }) {
  const { api } = useWorkspace();
  const [name, setName] = React.useState("");
  const [color, setColor] = React.useState(SWATCHES[5]!);
  const run = async (fn: () => Promise<unknown>) => { try { await fn(); onChanged(); } catch (e) { toast.error(describeError(e)); } };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] sm:max-w-md">
        <DialogHeader><DialogTitle>Labels</DialogTitle></DialogHeader>
        <div className="grid gap-2">
          {labels.length === 0 && <p className="text-[13px] text-muted-foreground">No labels yet. Labels group and filter tasks on this board.</p>}
          {labels.map((l) => (
            <div key={l.id} className="flex items-center gap-2">
              <input type="color" aria-label={`Color of ${l.name}`} value={l.color} onChange={(e) => void run(() => api.updateBoardLabel(boardId, l.name, { name: l.name, color: e.target.value }))} className="size-8 shrink-0 cursor-pointer rounded border-hair bg-transparent p-0.5" />
              <Input aria-label={`Name of ${l.name}`} className="h-8" defaultValue={l.name} key={l.name} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== l.name) void run(() => api.updateBoardLabel(boardId, l.name, { name: v, color: l.color })); }} />
              <Button size="icon-sm" variant="ghost" aria-label={`Delete ${l.name}`} onClick={() => void run(() => api.deleteBoardLabel(boardId, l.name))}><Trash2 /></Button>
            </div>
          ))}
        </div>
        <form className="flex items-center gap-2 border-t border-border/60 pt-3" onSubmit={(e) => { e.preventDefault(); const v = name.trim(); if (!v) return; setName(""); void run(() => api.createBoardLabel(boardId, { name: v, color })); }}>
          <div className="flex gap-1" role="radiogroup" aria-label="New label color">{SWATCHES.map((c) => <button key={c} type="button" role="radio" aria-checked={c === color} aria-label={c} onClick={() => setColor(c)} className="size-5 rounded-full ring-offset-2 ring-offset-background aria-checked:ring-2 aria-checked:ring-foreground/60" style={{ backgroundColor: c }} />)}</div>
          <Input aria-label="New label name" className="h-8" placeholder="New label" value={name} onChange={(e) => setName(e.target.value)} />
          <Button size="sm" type="submit" disabled={!name.trim()}><Plus />Add</Button>
        </form>
        <DialogFooter><Button variant="ghost" onClick={() => onOpenChange(false)}>Done</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
