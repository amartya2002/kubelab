import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import * as React from "react";
import { cn } from "@ui/lib/utils";
import { Skeleton } from "@ui/components/skeleton-kit";
import { Checkbox } from "@ui/ui/checkbox";

export interface ColumnDef<T> {
  id: string;
  header: React.ReactNode;
  /** Value used for sorting and default rendering. */
  accessor?: (row: T) => string | number | Date | null | undefined;
  cell?: (row: T) => React.ReactNode;
  sortable?: boolean;
  align?: "left" | "right";
  width?: string;
  /** Render in monospace with tabular numbers. */
  mono?: boolean;
  /** Secondary data: lower contrast so exceptions and key columns stand out. */
  muted?: boolean;
  /** Control rendered in a filter row under the header (search box, select, range). */
  filter?: React.ReactNode;
  /** Totals cell rendered in the footer row. */
  footer?: React.ReactNode;
}

export type RowTone = "warning" | "danger" | "success";

export type SortState = { id: string; desc: boolean } | null;

export interface DataTableProps<T> {
  columns: ColumnDef<T>[];
  data: T[];
  getRowId: (row: T) => string;
  sort?: SortState;
  onSortChange?: (sort: SortState) => void;
  selectedIds?: Set<string>;
  onSelectedIdsChange?: (ids: Set<string>) => void;
  onRowClick?: (row: T) => void;
  activeRowId?: string;
  loading?: boolean;
  empty?: React.ReactNode;
  /** Sticky header with an inner scroll area of this max height. */
  maxHeight?: number | string;
  /** Tint a row to flag an exception, e.g. overdue or out of stock. */
  rowTone?: (row: T) => RowTone | undefined;
  /** Label shown in the first footer cell when any column defines `footer`. */
  footerLabel?: React.ReactNode;
  className?: string;
}

/** Compare helper used when the table sorts client-side. */
export function sortRows<T>(rows: T[], columns: ColumnDef<T>[], sort: SortState): T[] {
  if (!sort) return rows;
  const col = columns.find((c) => c.id === sort.id);
  if (!col?.accessor) return rows;
  const get = col.accessor;
  return [...rows].sort((a, b) => {
    const av = get(a);
    const bv = get(b);
    if (av == null) return 1;
    if (bv == null) return -1;
    const r = av < bv ? -1 : av > bv ? 1 : 0;
    return sort.desc ? -r : r;
  });
}

function DataTableImpl<T>({
  columns,
  data,
  getRowId,
  sort,
  onSortChange,
  selectedIds,
  onSelectedIdsChange,
  onRowClick,
  activeRowId,
  loading,
  empty,
  maxHeight,
  rowTone,
  footerLabel = "Total",
  className,
}: DataTableProps<T>) {
  const hasFilters = columns.some((c) => c.filter);
  const hasFooter = columns.some((c) => c.footer !== undefined);
  const selectable = !!onSelectedIdsChange;
  const allSelected =
    selectable && data.length > 0 && data.every((r) => selectedIds?.has(getRowId(r)));
  const someSelected =
    selectable && !allSelected && data.some((r) => selectedIds?.has(getRowId(r)));

  const toggleAll = () => {
    onSelectedIdsChange?.(allSelected ? new Set() : new Set(data.map(getRowId)));
  };
  const toggleOne = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelectedIdsChange?.(next);
  };
  const cycleSort = (id: string) => {
    if (!onSortChange) return;
    if (sort?.id !== id) onSortChange({ id, desc: false });
    else if (!sort.desc) onSortChange({ id, desc: true });
    else onSortChange(null);
  };

  return (
    <div
      data-slot="data-table"
      className={cn("overflow-auto rounded-lg border-hair bg-card scrollbar-thin", className)}
      style={{ maxHeight }}
    >
      <table className="w-full border-separate border-spacing-0 whitespace-nowrap text-sm">
        <thead className="sticky top-0 z-10 bg-surface-3">
          <tr>
            {selectable && (
              <th className="w-9 border-hair-b px-3">
                <RowCheckbox
                  checked={allSelected}
                  indeterminate={someSelected}
                  onChange={toggleAll}
                  label="Select all rows"
                />
              </th>
            )}
            {columns.map((c) => {
              const active = sort?.id === c.id;
              return (
                <th
                  data-slot="dt-head"
                  key={c.id}
                  style={{ width: c.width }}
                  aria-sort={active ? (sort!.desc ? "descending" : "ascending") : undefined}
                  className={cn(
                    "h-[calc(2rem*var(--density))] border-hair-b px-3 text-left text-xs font-medium text-muted-foreground",
                    c.align === "right" && "text-right",
                  )}
                >
                  {c.sortable ? (
                    <button
                      type="button"
                      onClick={() => cycleSort(c.id)}
                      className={cn(
                        "-mx-1.5 inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-accent hover:text-foreground",
                        active && "text-foreground",
                      )}
                    >
                      {c.header}
                      {active ? (
                        sort!.desc ? (
                          <ArrowDown className="size-3" />
                        ) : (
                          <ArrowUp className="size-3" />
                        )
                      ) : (
                        <ChevronsUpDown className="size-3 opacity-50" />
                      )}
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              );
            })}
          </tr>
          {hasFilters && (
            <tr>
              {selectable && <th className="border-hair-b" />}
              {columns.map((c) => (
                <th key={c.id} className={cn("border-hair-b px-3 pb-2 pt-0.5 font-normal", c.align === "right" && "text-right")}>
                  {c.filter}
                </th>
              ))}
            </tr>
          )}
        </thead>
        <tbody>
          {loading &&
            Array.from({ length: 6 }).map((_, i) => (
              <tr key={i}>
                {selectable && <td className="border-hair-b px-3" />}
                {columns.map((c) => (
                  <td key={c.id} className="h-[calc(2.5rem*var(--density))] border-hair-b px-3">
                    <Skeleton className="h-3.5 w-3/4" />
                  </td>
                ))}
              </tr>
            ))}
          {!loading && data.length === 0 && (
            <tr>
              <td
                colSpan={columns.length + (selectable ? 1 : 0)}
                className="px-3 py-14 text-center text-muted-foreground"
              >
                {empty ?? "No results"}
              </td>
            </tr>
          )}
          {!loading &&
            data.map((row) => {
              const id = getRowId(row);
              const selected = selectedIds?.has(id);
              return (
                <tr
                  data-slot="dt-row"
                  key={id}
                  data-state={selected ? "selected" : undefined}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(
                    "group transition-colors hover:bg-accent/50 data-[state=selected]:bg-brand/6",
                    onRowClick && "cursor-pointer",
                    activeRowId === id && "bg-accent",
                    rowTone?.(row) === "warning" && "bg-warning/[0.07]",
                    rowTone?.(row) === "danger" && "bg-destructive/[0.06]",
                    rowTone?.(row) === "success" && "bg-success/[0.06]",
                  )}
                >
                  {selectable && (
                    <td className="w-9 border-hair-b px-3" onClick={(e) => e.stopPropagation()}>
                      <RowCheckbox
                        checked={!!selected}
                        onChange={() => toggleOne(id)}
                        label="Select row"
                      />
                    </td>
                  )}
                  {columns.map((c) => (
                    <td
                      data-slot="dt-cell"
                      key={c.id}
                      className={cn(
                        "h-[calc(2.5rem*var(--density))] border-hair-b px-3 group-last:border-b-0",
                        c.align === "right" && "text-right",
                        c.mono && "font-mono text-[13px] tabular",
                        c.muted && "text-muted-foreground",
                      )}
                    >
                      {c.cell ? c.cell(row) : String(c.accessor?.(row) ?? "")}
                    </td>
                  ))}
                </tr>
              );
            })}
        </tbody>
        {hasFooter && !loading && (
          <tfoot className="sticky bottom-0 z-10 bg-surface-3">
            <tr className="font-medium">
              {selectable && <td className="border-hair-t" />}
              {columns.map((c, i) => (
                <td key={c.id} className={cn("h-[calc(2.25rem*var(--density))] border-hair-t px-3 tabular", c.align === "right" && "text-right")}>
                  {i === 0 && c.footer === undefined ? <span className="text-muted-foreground">{footerLabel}</span> : c.footer}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

function RowCheckbox({
  checked,
  indeterminate,
  onChange,
  label,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  label: string;
}) {
  return <Checkbox aria-label={label} checked={checked} indeterminate={indeterminate} onCheckedChange={onChange} />;
}

/** Rows only redraw when the table's own props change, so typing in a search box above it does not repaint every row. */
export const DataTable = React.memo(DataTableImpl) as typeof DataTableImpl;
