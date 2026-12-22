import * as React from "react";
import { cn } from "@ui/lib/utils";
import { AnimatedSelectionList } from "@ui/lib/animated-selection";
import type { TeamListItem } from "@/shared/api/types";
import { FormDialog } from "@/shared/components/form-dialog";
import { useWorkspace } from "@/shared/lib/workspace";

type Row = { team: TeamListItem; level: number };

function subtreeIDs(teams: TeamListItem[], rootID: string) {
  const blocked = new Set([rootID]);
  for (let changed = true; changed;) {
    changed = false;
    for (const team of teams) {
      if (team.parentId && blocked.has(team.parentId) && !blocked.has(team.id)) {
        blocked.add(team.id);
        changed = true;
      }
    }
  }
  return blocked;
}

function rowsFor(teams: TeamListItem[]) {
  const byParent = new Map<string | null, TeamListItem[]>();
  for (const team of teams) {
    const parentID = team.parentId ?? null;
    byParent.set(parentID, [...(byParent.get(parentID) ?? []), team]);
  }
  const rows: Row[] = [];
  const visit = (parentID: string | null, level: number) => {
    for (const team of byParent.get(parentID) ?? []) {
      rows.push({ team, level });
      visit(team.id, level + 1);
    }
  };
  visit(null, 0);
  return rows;
}

/** Move a team without moving its members or projects. Child teams move with it. */
export function MoveTeamDialog({ team, teams, onClose, onMoved }: { team: TeamListItem; teams: TeamListItem[]; onClose: () => void; onMoved: () => void }) {
  const { api } = useWorkspace();
  const blocked = React.useMemo(() => subtreeIDs(teams, team.id), [teams, team.id]);
  const rows = React.useMemo(() => rowsFor(teams), [teams]);
  const [target, setTarget] = React.useState<string | null>(team.parentId);
  return (
    <FormDialog open onOpenChange={(open) => !open && onClose()} title={`Move “${team.name}”`} description="Choose its parent team. Subteams move with it." submitLabel="Move" submitDisabled={target === team.parentId}
      onSubmit={async () => { await api.updateTeam(team.id, { parentId: target }); onMoved(); }}>
      {() => <AnimatedSelectionList active={target ?? "top-level"} className="max-h-72 overflow-y-auto rounded-lg border-hair p-1.5" selector="[data-selection-item][data-active='true']">
        <div role="radiogroup" aria-label="New parent team" className="space-y-0.5">
          <button type="button" role="radio" aria-checked={target === null} data-selection-item="" data-active={target === null ? "true" : "false"} onClick={() => setTarget(null)} className="relative z-10 flex w-full items-center rounded-md px-2.5 py-1.5 text-left text-[13px] font-medium hover:bg-transparent">Top level (no parent)</button>
          {rows.map(({ team: option, level }) => <button key={option.id} type="button" role="radio" aria-checked={target === option.id} data-selection-item="" data-active={target === option.id ? "true" : "false"} disabled={blocked.has(option.id)} onClick={() => setTarget(option.id)} style={{ paddingLeft: `${level * 16 + 10}px` }} className={cn("relative z-10 flex w-full items-center rounded-md py-1.5 pr-2.5 text-left text-[13px] hover:bg-transparent disabled:opacity-40 disabled:hover:bg-transparent")}><span className="truncate">{option.name}</span>{option.id === team.id && <span className="ml-2 text-[11px] text-muted-foreground">(this team)</span>}</button>)}
        </div>
      </AnimatedSelectionList>}
    </FormDialog>
  );
}
