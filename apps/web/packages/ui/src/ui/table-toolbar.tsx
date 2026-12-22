import { Columns3 } from "lucide-react";
import type * as React from "react";
import { cn } from "@ui/lib/utils";
import { Button } from "@ui/ui/button";
import { Checkbox } from "@ui/ui/checkbox";
import { Label } from "@ui/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@ui/ui/popover";

/** Row above a table: search and filters on the left, view controls and actions on the right. */
export function TableToolbar({ children, actions, className }: { children?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <div data-slot="table-toolbar" className={cn("flex flex-wrap items-center justify-between gap-2", className)}>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Appears when rows are selected. Put bulk actions as children. */
export function BulkActionBar({ count, onClear, children, className }: { count: number; onClear: () => void; children: React.ReactNode; className?: string }) {
  if (count === 0) return null;
  return (
    <div data-slot="bulk-bar" role="region" aria-label="Bulk actions" className={cn("flex items-center gap-3 rounded-lg border-hair bg-foreground px-3 py-2 text-[13px] text-background", className)}>
      <span className="tabular font-medium">{count} selected</span>
      <div className="flex items-center gap-1.5">{children}</div>
      <button type="button" onClick={onClear} className="ml-auto text-xs underline underline-offset-4 opacity-80 hover:opacity-100">Clear</button>
    </div>
  );
}

export interface ColumnOption {
  id: string;
  label: string;
}

/** Show or hide table columns. Controlled by a set of visible ids. */
export function ColumnToggle({ columns, visible, onVisibleChange }: { columns: ColumnOption[]; visible: ReadonlySet<string>; onVisibleChange: (ids: Set<string>) => void }) {
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" size="sm"><Columns3 /> Columns</Button>} />
      <PopoverContent align="end" className="w-52 p-2">
        <div className="flex flex-col gap-1.5">
          {columns.map((c) => (
            <Label key={c.id} className="items-start gap-2.5"><Checkbox className="mt-0.5" checked={visible.has(c.id)} onCheckedChange={(on) => {
                const next = new Set(visible);
                if (on) next.add(c.id);
                else next.delete(c.id);
                onVisibleChange(next);
              }} /><span className="flex flex-col gap-0.5"><span className="font-medium">{c.label}</span></span></Label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
