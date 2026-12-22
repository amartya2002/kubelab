import * as React from "react";
import { cn } from "@ui/lib/utils";
import type { ProjectListItem } from "@/shared/api/types";
import { FormDialog } from "@/shared/components/form-dialog";
import { useWorkspace } from "@/shared/lib/workspace";
import { AnimatedSelectionList } from "@ui/lib/animated-selection";
import { buildIndex, subtreeIds, visibleRows } from "../lib/tree";

/** Pick a new parent (or the top level) for a project. A project cannot move into itself or its own subprojects. */
export function MoveProjectDialog({ project, projects, onClose, onMoved }: { project: ProjectListItem; projects: ProjectListItem[]; onClose: () => void; onMoved: (project: ProjectListItem) => void }) {
  const { api } = useWorkspace();
  const index = React.useMemo(() => buildIndex(projects.filter((p) => !p.archivedAt)), [projects]);
  const blocked = React.useMemo(() => subtreeIds(index, project.id), [index, project.id]);
  const rows = React.useMemo(() => visibleRows(index, new Set(index.byId.keys())), [index]);
  const [target, setTarget] = React.useState<string | null>(project.parentId);
  const unchanged = target === project.parentId;
  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} title={`Move “${project.name}”`} description="Choose where this project should live. Its subprojects move with it." submitLabel="Move" submitDisabled={unchanged}
      onSubmit={async () => { onMoved(await api.updateProject(project.id, { parentId: target }) as unknown as ProjectListItem); }}>
      {() => (
        <AnimatedSelectionList active={target ?? "top-level"} className="max-h-72 overflow-y-auto rounded-lg border-hair p-1.5" selector="[data-selection-item][data-active='true']">
          <div role="radiogroup" aria-label="New location" className="space-y-0.5">
          <button type="button" role="radio" aria-checked={target === null} data-selection-item="" data-active={target === null ? "true" : "false"} onClick={() => setTarget(null)} className="relative z-10 flex w-full items-center rounded-md px-2.5 py-1.5 text-left text-[13px] font-medium hover:bg-transparent">Top level (no parent)</button>
          {rows.map(({ project: p, level }) => {
            const off = blocked.has(p.id);
            return (
              <button key={p.id} type="button" role="radio" aria-checked={target === p.id} data-selection-item="" data-active={target === p.id ? "true" : "false"} disabled={off} onClick={() => setTarget(p.id)} style={{ paddingLeft: `${level * 16 + 10}px` }} className={cn("relative z-10 flex w-full items-center gap-2 rounded-md py-1.5 pr-2.5 text-left text-[13px] hover:bg-transparent disabled:opacity-40 disabled:hover:bg-transparent")}>
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
                <span className="truncate">{p.name}</span>
                {p.id === project.id && <span className="text-[11px] text-muted-foreground">(this project)</span>}
              </button>
            );
          })}
          </div>
        </AnimatedSelectionList>
      )}
    </FormDialog>
  );
}
