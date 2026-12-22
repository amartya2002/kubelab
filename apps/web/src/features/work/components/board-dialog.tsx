import * as React from "react";
import { Input } from "@ui/ui/input";
import { MultiSelect } from "@ui/ui/multi-select";
import { Textarea } from "@ui/ui/textarea";
import type { Board } from "@/shared/api/types";
import { FormDialog } from "@/shared/components/form-dialog";
import { Labeled } from "@/shared/components/labeled";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";

const empty = (projectIds: string[]) => ({ name: "", description: "", projectIds, labels: "" });
const names = (text: string) => text.split(",").map((s) => s.trim()).filter(Boolean);

/** Creates or edits a board: a saved scope of projects, optionally narrowed to some label names. */
export function BoardDialog({ open, onOpenChange, board, projectIds = [], onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; board?: Board; projectIds?: string[]; onSaved: (board: Board) => void }) {
  const { api } = useWorkspace();
  const projects = useWorkspaceRead(["projects", "options"], (a) => a.projects({ limit: 200 }), { enabled: open });
  const [form, setForm] = React.useState(empty(projectIds));
  React.useEffect(() => {
    if (open) setForm(board ? { name: board.name, description: board.description, projectIds: board.projectIds, labels: board.labelNames.join(", ") } : empty(projectIds));
  }, [open, board, projectIds]);
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={board ? "Board settings" : "New board"} description="A board shows the tasks of the projects you pick, in one place." submitLabel={board ? "Save" : "Create board"} wide submitDisabled={!form.name.trim() || form.projectIds.length === 0}
      onSubmit={async () => {
        const body = { name: form.name.trim(), description: form.description, projectIds: form.projectIds, labelNames: names(form.labels) };
        onSaved(board ? await api.updateBoard(board.id, body) : await api.createBoard(body));
      }}>
      {(errors) => (
        <>
          <Labeled label="Name" htmlFor="b-name" error={errors.name}><Input id="b-name" required autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Labeled>
          <Labeled label="Projects" error={errors.projectIds}><MultiSelect aria-label="Projects" placeholder="Choose projects" value={form.projectIds} onChange={(v) => setForm({ ...form, projectIds: v })} options={(projects.data?.items ?? []).filter((p) => !p.archivedAt || form.projectIds.includes(p.id)).map((p) => ({ value: p.id, label: p.name }))} /></Labeled>
          <Labeled label="Only these labels" htmlFor="b-labels" hint="Optional. Comma separated label names. Leave empty to show every task of the projects."><Input id="b-labels" value={form.labels} onChange={(e) => setForm({ ...form, labels: e.target.value })} placeholder="bug, launch" /></Labeled>
          <Labeled label="Description" htmlFor="b-desc" error={errors.description}><Textarea id="b-desc" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Labeled>
        </>
      )}
    </FormDialog>
  );
}
