import { ChevronRight, FolderKanban, MoreHorizontal, Move, Pencil, Plus, Trash2, Users } from "lucide-react";
import { cn } from "@ui/lib/utils";
import { Button } from "@ui/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@ui/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@ui/ui/table";
import type { TeamListItem } from "@/shared/api/types";
import { AnimatedSelectionList } from "@ui/lib/animated-selection";

const teamColors = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#a855f7", "#ef4444", "#14b8a6"];
export function teamColor(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return teamColors[Math.abs(hash) % teamColors.length]!;
}

export interface TeamRow { team: TeamListItem; level: number; hasChildren: boolean; expanded: boolean }

function RowMenu({ team, onEdit, onMove, onNewChild, onDelete }: { team: TeamListItem; onEdit: (team: TeamListItem) => void; onMove: (team: TeamListItem) => void; onNewChild: (team: TeamListItem) => void; onDelete: (team: TeamListItem) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${team.name}`} className="opacity-100 md:opacity-0 md:group-hover/row:opacity-100 md:group-focus-within/row:opacity-100 data-[popup-open]:opacity-100" />}><MoreHorizontal /></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuItem onClick={() => onNewChild(team)}><Plus /> New subteam</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onMove(team)}><Move /> Move team</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onEdit(team)}><Pencil /> Edit team</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => onDelete(team)}><Trash2 /> Delete team</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function TeamTree({ rows, onToggle, onEdit, onMove, onNewChild, onDelete }: { rows: TeamRow[]; onToggle: (id: string) => void; onEdit: (team: TeamListItem) => void; onMove: (team: TeamListItem) => void; onNewChild: (team: TeamListItem) => void; onDelete: (team: TeamListItem) => void }) {
  return (
    <AnimatedSelectionList active={null}>
    <Table>
      <TableHeader><TableRow className="hover:bg-transparent"><TableHead className="pl-4">Team</TableHead><TableHead className="hidden sm:table-cell">Description</TableHead><TableHead className="hidden text-right md:table-cell">Members</TableHead><TableHead className="hidden text-right lg:table-cell">Projects</TableHead><TableHead className="w-12"><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader>
      <TableBody>
        {rows.map(({ team, level, hasChildren, expanded }) => (
          <TableRow key={team.id} className="group/row hover:bg-transparent" data-selection-item="" data-active="false">
            <TableCell className="py-2.5 pl-4"><div className="flex min-w-0 items-center gap-1" style={{ paddingLeft: `${level * 22}px` }}>
              <button type="button" aria-expanded={hasChildren ? expanded : undefined} aria-label={hasChildren ? `${expanded ? "Collapse" : "Expand"} ${team.name}` : undefined} onClick={() => onToggle(team.id)} className={cn("flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent", !hasChildren && "pointer-events-none invisible")}><ChevronRight className={cn("size-3.5 transition-transform", expanded && "rotate-90")} /></button>
              <span className="flex size-7 shrink-0 items-center justify-center rounded-md" style={{ background: `${teamColor(team.name)}18`, color: teamColor(team.name) }} aria-hidden><Users className="size-3.5" /></span>
              <div className="ml-1.5 min-w-0"><div className="truncate text-[13px] font-medium">{team.name}</div>{team.responsibilities && <div className="max-w-sm truncate text-xs text-muted-foreground">{team.responsibilities}</div>}</div>
            </div></TableCell>
            <TableCell className="hidden max-w-sm truncate text-xs text-muted-foreground sm:table-cell">{team.description || "—"}</TableCell>
            <TableCell className="hidden text-right text-[13px] tabular-nums md:table-cell"><span className="inline-flex items-center gap-1"><Users className="size-3.5 text-muted-foreground" />{team.memberCount}</span></TableCell>
            <TableCell className="hidden text-right text-[13px] tabular-nums lg:table-cell"><span className="inline-flex items-center gap-1"><FolderKanban className="size-3.5 text-muted-foreground" />{team.projectCount}</span></TableCell>
            <TableCell className="pr-3 text-right"><RowMenu team={team} onEdit={onEdit} onMove={onMove} onNewChild={onNewChild} onDelete={onDelete} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
    </AnimatedSelectionList>
  );
}
