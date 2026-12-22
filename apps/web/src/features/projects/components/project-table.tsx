import { Archive, ChevronRight, FolderInput, MoreHorizontal, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { cn } from "@ui/lib/utils";
import { Badge } from "@ui/ui/badge";
import { Button } from "@ui/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@ui/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@ui/ui/table";
import type { ProjectListItem } from "@/shared/api/types";
import { ProjectStatusBadge } from "@/shared/components/badges";
import { relativeTime } from "@/shared/lib/format";
import { AnimatedSelectionList } from "@ui/lib/animated-selection";
import type { VisibleRow } from "../lib/tree";

export interface RowActions {
  onEdit: (p: ProjectListItem) => void;
  onNewChild: (p: ProjectListItem) => void;
  onMove: (p: ProjectListItem) => void;
  onArchive: (p: ProjectListItem) => void;
  onDelete: (p: ProjectListItem) => void;
}

function Progress({ done, total }: { done: number; total: number }) {
  if (total === 0) return <span className="text-xs text-muted-foreground">No tasks</span>;
  const pct = Math.round((done / total) * 100);
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${done} of ${total} tasks done`}><div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} /></div>
      <span className="text-xs tabular-nums text-muted-foreground">{done}/{total}</span>
    </div>
  );
}

function RowMenu({ p, actions }: { p: ProjectListItem; actions: RowActions }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${p.name}`} className="opacity-100 md:opacity-0 md:group-hover/row:opacity-100 md:group-focus-within/row:opacity-100 data-[popup-open]:opacity-100" />}><MoreHorizontal /></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuItem onClick={() => actions.onNewChild(p)}><Plus /> New subproject</DropdownMenuItem>
        <DropdownMenuItem onClick={() => actions.onEdit(p)}><Pencil /> Rename or edit</DropdownMenuItem>
        <DropdownMenuItem onClick={() => actions.onMove(p)}><FolderInput /> Move to…</DropdownMenuItem>
        <DropdownMenuItem onClick={() => actions.onArchive(p)}>{p.archivedAt ? <><RotateCcw /> Restore</> : <><Archive /> Archive</>}</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => actions.onDelete(p)}><Trash2 /> Delete…</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Projects as a table; subprojects nest under their parent and fold away. */
export function ProjectTable({ rows, subCounts, actions, onToggle, onOpen }: { rows: VisibleRow[]; subCounts: Map<string, number>; actions: RowActions; onToggle: (id: string, open?: boolean) => void; onOpen: (id: string) => void }) {
  return (
    <AnimatedSelectionList active={null}>
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-4">Name</TableHead>
            <TableHead className="hidden sm:table-cell">Status</TableHead>
            <TableHead className="hidden md:table-cell">Progress</TableHead>
            <TableHead className="hidden text-right lg:table-cell">Chats</TableHead>
            <TableHead className="hidden text-right lg:table-cell">People</TableHead>
            <TableHead className="hidden xl:table-cell">Updated</TableHead>
            <TableHead className="w-12"><span className="sr-only">Actions</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ project: p, level, hasChildren, expanded }) => (
            <TableRow key={p.id} className="group/row cursor-pointer hover:bg-transparent" data-selection-item="" data-active="false" onClick={() => onOpen(p.id)}>
              <TableCell className="py-2.5 pl-4">
                <div className="flex min-w-0 items-center gap-1" style={{ paddingLeft: `${level * 22}px` }}>
                  <button type="button" aria-expanded={hasChildren ? expanded : undefined} aria-label={hasChildren ? `${expanded ? "Collapse" : "Expand"} ${p.name}` : undefined} onClick={(e) => { e.stopPropagation(); onToggle(p.id); }} className={cn("flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent", !hasChildren && "pointer-events-none invisible")}>
                    <ChevronRight className={cn("size-3.5 transition-transform", expanded && "rotate-90")} />
                  </button>
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold uppercase" style={{ background: `${p.color}22`, color: p.color }} aria-hidden>{p.name.slice(0, 1)}</span>
                  <div className="ml-1.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <a href="#" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onOpen(p.id); }} className={cn("truncate text-[13px] font-medium hover:underline", p.archivedAt && "text-muted-foreground")}>{p.name}</a>
                      {hasChildren && <span className="shrink-0 rounded-full bg-muted px-1.5 py-px text-[10px] font-medium text-muted-foreground">{subCounts.get(p.id) ?? 0} sub</span>}
                      {p.archivedAt && <Badge variant="outline" className="text-[10px]">Archived</Badge>}
                    </div>
                    {p.description && <p className="max-w-md truncate text-xs text-muted-foreground">{p.description}</p>}
                  </div>
                </div>
              </TableCell>
              <TableCell className="hidden sm:table-cell"><ProjectStatusBadge status={p.status} /></TableCell>
              <TableCell className="hidden md:table-cell"><Progress done={p.taskDone} total={p.taskTotal} /></TableCell>
              <TableCell className="hidden text-right text-[13px] tabular-nums lg:table-cell">{p.conversationCount}</TableCell>
              <TableCell className="hidden text-right text-[13px] tabular-nums lg:table-cell">{p.employeeCount}</TableCell>
              <TableCell className="hidden text-xs text-muted-foreground xl:table-cell">{relativeTime(p.updatedAt)}</TableCell>
              <TableCell className="pr-3 text-right" onClick={(e) => e.stopPropagation()}><RowMenu p={p} actions={actions} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </AnimatedSelectionList>
  );
}
