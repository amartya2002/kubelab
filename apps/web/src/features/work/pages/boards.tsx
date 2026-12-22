import { Columns3, Plus } from "lucide-react";
import * as React from "react";
import { navigate, useLocation } from "@ui/lib/router";
import { Button } from "@ui/ui/button";
import { EmptyState } from "@ui/ui/empty-state";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";
import { ErrorNotice, Loading } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";
import { BoardDialog } from "../components/board-dialog";

/** Every board of the workspace. `?project=<id>` opens the new-board dialog with that project chosen. */
export function BoardsPage() {
  const { id } = useWorkspace();
  const location = useLocation();
  const preset = location.search.get("project");
  const presetIds = React.useMemo(() => (preset ? [preset] : []), [preset]);
  const [creating, setCreating] = React.useState(!!preset);
  const list = useWorkspaceRead(["boards"], (a) => a.boards());
  useDocumentTitle("Boards");
  if (!list.data) return list.error ? <ErrorNotice error={list.error} onRetry={list.reload} /> : <Loading shape="cards" label="Loading boards" />;
  const items = list.data.items;
  const open = (b: { id: string }) => navigate(`/w/${id}/boards/${b.id}`);
  return (
    <PageContainer>
      <PageHeader title="Boards" description="Task boards over any projects and labels you choose." actions={<Button onClick={() => setCreating(true)}><Plus />New board</Button>} />
      {items.length === 0 ? (
        <EmptyState title="No boards yet" description="Create a board from one or more projects to plan their tasks in board, list, table, timeline and calendar views." action={<Button onClick={() => setCreating(true)}><Plus />New board</Button>} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((b) => (
            <button key={b.id} type="button" onClick={() => open(b)} className="grid gap-2 rounded-lg border border-hair bg-card p-4 text-left transition-colors hover:bg-accent/40">
              <span className="flex items-center gap-2"><span className="grid size-7 place-items-center rounded-md bg-primary/10 text-primary [&_svg]:size-4"><Columns3 /></span><span className="font-medium tracking-[-0.01em]">{b.name}</span></span>
              {b.description && <span className="line-clamp-2 text-[13px] text-muted-foreground">{b.description}</span>}
              <span className="text-xs text-muted-foreground">{b.projectIds.length} project{b.projectIds.length === 1 ? "" : "s"}{b.labelNames.length > 0 ? ` · ${b.labelNames.join(", ")}` : ""} · {b.done}/{b.total} done</span>
            </button>
          ))}
        </div>
      )}
      <BoardDialog open={creating} onOpenChange={(o) => { setCreating(o); if (!o && preset) navigate(`/w/${id}/boards`, { replace: true }); }} projectIds={presetIds} onSaved={(b) => open(b)} />
    </PageContainer>
  );
}
