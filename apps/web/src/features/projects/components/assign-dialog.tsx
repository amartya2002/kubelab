import * as React from "react";
import { MultiSelect } from "@ui/ui/multi-select";
import type { ProjectDetail } from "@/shared/api/types";
import { FormDialog } from "@/shared/components/form-dialog";
import { Labeled } from "@/shared/components/labeled";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";

/** Chooses which teams and which individual employees work on a project. Team members count as assigned through their team. */
export function AssignDialog({ open, onOpenChange, project, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; project: ProjectDetail; onSaved: () => void }) {
  const { api } = useWorkspace();
  const teams = useWorkspaceRead(["teams"], (a) => a.teams(), { enabled: open });
  const employees = useWorkspaceRead(["employees", "options"], (a) => a.employees(), { enabled: open });
  const [teamIds, setTeamIds] = React.useState<string[]>([]);
  const [employeeIds, setEmployeeIds] = React.useState<string[]>([]);
  React.useEffect(() => { if (open) { setTeamIds(project.teams.map((t) => t.id)); setEmployeeIds(project.directEmployeeIds); } }, [open, project]);
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title="Assign teams and employees" description="Teams bring all their members. Add individual employees for one-off help." submitLabel="Save assignments"
      onSubmit={async () => { await api.assignProject(project.project.id, { teamIds, employeeIds }); onSaved(); }}>
      {() => (
        <>
          <Labeled label="Teams"><MultiSelect aria-label="Teams" placeholder="No teams" value={teamIds} onChange={setTeamIds} options={(teams.data?.items ?? []).map((t) => ({ value: t.id, label: t.name }))} /></Labeled>
          <Labeled label="Individual employees"><MultiSelect aria-label="Employees" placeholder="No individual employees" value={employeeIds} onChange={setEmployeeIds} options={(employees.data?.items ?? []).map((e) => ({ value: e.id, label: `${e.name} · ${e.role}` }))} /></Labeled>
        </>
      )}
    </FormDialog>
  );
}
