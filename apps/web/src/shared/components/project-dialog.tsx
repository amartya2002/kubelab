import { Plus } from "lucide-react";
import * as React from "react";
import { navigate } from "@ui/lib/router";
import { Button } from "@ui/ui/button";
import { Input } from "@ui/ui/input";
import { Textarea } from "@ui/ui/textarea";
import type { Project, ProjectStatus } from "@/shared/api/types";
import { Choice } from "@/shared/components/choice";
import { FormDialog } from "@/shared/components/form-dialog";
import { DirectoryField } from "@/shared/components/directory-picker";
import { ExecutionConfigFields, type ExecConfig } from "@/shared/components/execution-config";
import { Labeled } from "@/shared/components/labeled";
import { useWorkspace } from "@/shared/lib/workspace";

const statuses: { value: ProjectStatus; label: string }[] = [{ value: "planning", label: "Planning" }, { value: "active", label: "Active" }, { value: "paused", label: "Paused" }, { value: "completed", label: "Completed" }];
const kinds = [{ value: "software", label: "Software or code" }, { value: "marketing", label: "Marketing" }, { value: "business", label: "Business initiative" }, { value: "operations", label: "Operations" }, { value: "other", label: "Something else" }];
const colors = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#a855f7", "#14b8a6", "#64748b"];

/** Create (no `project`) or edit a project. */
export function ProjectDialog({ open, onOpenChange, project, parentId, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; project?: Project; parentId?: string; onSaved?: (project: Project) => void }) {
  const { api, id } = useWorkspace();
  const [form, setForm] = React.useState({ name: "", description: "", status: "active" as ProjectStatus, directory: "", color: colors[0]!, kind: "software" });
  const [config, setConfig] = React.useState<ExecConfig>({ provider: "", model: "", effort: "" });
  React.useEffect(() => {
    if (!open) return;
    setForm(project ? { name: project.name, description: project.description, status: project.status, directory: project.directory, color: project.color, kind: project.kind } : { name: "", description: "", status: "active", directory: "", color: colors[Math.floor(Math.random() * colors.length)]!, kind: "software" });
    setConfig(project ? { provider: project.provider, model: project.model, effort: project.effort } : { provider: "", model: "", effort: "" });
  }, [open, project]);
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={project ? "Edit project" : "New project"} description={project ? undefined : "A project holds conversations, tasks and a team."} submitLabel={project ? "Save" : "Create project"} wide
      onSubmit={async () => {
        const body = { ...form, kind: form.kind as "software" };
        const exec = { provider: config.provider as "mock", model: config.model, effort: config.effort as "low" };
        const saved = project ? await api.updateProject(project.id, config.provider ? { ...body, ...exec } : { ...body, clearConfig: true }) : await api.createProject(config.provider ? { ...body, ...exec, ...(parentId ? { parentId } : {}) } : { ...body, ...(parentId ? { parentId } : {}) });
        onSaved?.(saved);
        if (!project) navigate(`/w/${id}/projects`);
      }}>
      {(errors) => (
        <>
          <Labeled label="Name" htmlFor="p-name" error={errors.name}><Input id="p-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Labeled>
          <Labeled label="Description" htmlFor="p-desc" error={errors.description}><Textarea id="p-desc" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Labeled>
          <Labeled label="Kind of project" error={errors.kind}><Choice aria-label="Kind of project" value={form.kind} onChange={(v) => setForm({ ...form, kind: v })} options={kinds} /></Labeled>
          {(form.kind === "software" || form.directory) && <Labeled label="Project folder" error={errors.directory}><DirectoryField value={form.directory} onChange={(directory) => setForm({ ...form, directory })} error={errors.directory} /></Labeled>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Labeled label="Status" error={errors.status}><Choice aria-label="Status" value={form.status} onChange={(v) => setForm({ ...form, status: v as ProjectStatus })} options={statuses} /></Labeled>
            <Labeled label="Color">
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Color">
                {colors.map((c) => <button key={c} type="button" role="radio" aria-checked={form.color === c} aria-label={c} onClick={() => setForm({ ...form, color: c })} className="size-6 rounded-full ring-offset-2 ring-offset-popover aria-checked:ring-2 aria-checked:ring-foreground" style={{ background: c }} />)}
              </div>
            </Labeled>
          </div>
          <details className="rounded-lg border-hair px-3 py-2 text-[13px]">
            <summary className="cursor-pointer select-none font-medium">Default AI tool for this project (optional)</summary>
            <div className="mt-3 grid gap-3"><p className="text-xs text-muted-foreground">New conversations in this project use this unless they choose something else. Leave empty to use Mock Provider.</p>
              <ExecutionConfigFields value={config} onChange={setConfig} inheritLabel="Mock Provider" /></div>
          </details>
        </>
      )}
    </FormDialog>
  );
}

export function NewProjectButton({ variant = "default" }: { variant?: "default" | "outline" }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}><Plus /> New project</Button>
      <ProjectDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
