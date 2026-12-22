import * as React from "react";
import { Input } from "@ui/ui/input";
import { Textarea } from "@ui/ui/textarea";
import type { TaskPriority } from "@/shared/api/types";
import { Choice } from "@/shared/components/choice";
import { FormDialog } from "@/shared/components/form-dialog";
import { Labeled } from "@/shared/components/labeled";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";

const NONE = "none";
const priorityOptions = [{ value: "low", label: "Low" }, { value: "medium", label: "Medium" }, { value: "high", label: "High" }, { value: "urgent", label: "Urgent" }];

/** Creates a task. With `projectId` the project is fixed; otherwise the person picks one. */
export function TaskDialog({ open, onOpenChange, projectId, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; projectId?: string; onSaved?: () => void }) {
  const { api } = useWorkspace();
  const projects = useWorkspaceRead(["projects", "options"], (a) => a.projects({ limit: 200 }), { enabled: open && !projectId });
  const employees = useWorkspaceRead(["employees", "options"], (a) => a.employees(), { enabled: open });
  const [form, setForm] = React.useState({ projectId: projectId ?? "", title: "", description: "", priority: "medium" as TaskPriority, assigneeId: NONE, dueDate: "" });
  React.useEffect(() => { if (open) setForm({ projectId: projectId ?? "", title: "", description: "", priority: "medium", assigneeId: NONE, dueDate: "" }); }, [open, projectId]);
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title="New task" submitLabel="Create task" wide submitDisabled={!form.projectId}
      onSubmit={async () => {
        await api.createTask({ projectId: form.projectId, title: form.title, description: form.description, priority: form.priority, assigneeId: form.assigneeId === NONE ? "" : form.assigneeId, dueDate: form.dueDate });
        onSaved?.();
      }}>
      {(errors) => (
        <>
          <Labeled label="Title" htmlFor="t-title" error={errors.title}><Input id="t-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus /></Labeled>
          {!projectId && <Labeled label="Project" error={errors.projectId}><Choice aria-label="Project" value={form.projectId} onChange={(v) => setForm({ ...form, projectId: v })} placeholder="Choose a project" options={(projects.data?.items ?? []).filter((p) => !p.archivedAt).map((p) => ({ value: p.id, label: p.name }))} /></Labeled>}
          <Labeled label="Description" htmlFor="t-desc" error={errors.description}><Textarea id="t-desc" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Labeled>
          <div className="grid gap-4 sm:grid-cols-3">
            <Labeled label="Assignee"><Choice aria-label="Assignee" value={form.assigneeId} onChange={(v) => setForm({ ...form, assigneeId: v })} options={[{ value: NONE, label: "Unassigned" }, ...(employees.data?.items ?? []).map((e) => ({ value: e.id, label: e.name }))]} /></Labeled>
            <Labeled label="Priority"><Choice aria-label="Priority" value={form.priority} onChange={(v) => setForm({ ...form, priority: v as TaskPriority })} options={priorityOptions} /></Labeled>
            <Labeled label="Due date" htmlFor="t-due" error={errors.dueDate}><Input id="t-due" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Labeled>
          </div>
        </>
      )}
    </FormDialog>
  );
}
