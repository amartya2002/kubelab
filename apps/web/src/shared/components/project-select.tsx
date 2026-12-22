import { Check, ChevronsUpDown, FolderKanban, Search } from "lucide-react";
import * as React from "react";
import { AnimatedSelectionList } from "@ui/lib/animated-selection";
import { Input } from "@ui/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@ui/ui/popover";
import { useWorkspaceRead } from "@/shared/lib/workspace";

const short = (dir: string) => (dir ? dir.replace(/^\/Users\/[^/]+/, "~") : "No folder");

/** A searchable project picker that shows each project's folder, so similarly named projects are easy to tell apart. */
export function ProjectSelect({ value, onChange, disabled, "aria-label": ariaLabel = "Project" }: { value: string; onChange: (projectId: string) => void; disabled?: boolean; "aria-label"?: string }) {
  const projects = useWorkspaceRead(["projects", "options"], (a) => a.projects({ limit: 200 }));
  const [q, setQ] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const all = (projects.data?.items ?? []).filter((p) => !p.archivedAt);
  const current = all.find((p) => p.id === value);
  const shown = all.filter((p) => !q.trim() || `${p.name} ${p.directory}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger disabled={disabled} aria-label={ariaLabel} className="flex h-9 w-full items-center justify-between gap-2 rounded-md border-hair bg-background px-3 text-left text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60">
        {current ? <span className="flex min-w-0 items-center gap-2"><span className="size-2.5 shrink-0 rounded-full" style={{ background: current.color }} /><span className="truncate">{current.name}</span><span className="hidden truncate text-xs text-muted-foreground sm:inline">{short(current.directory)}</span></span> : <span className="text-muted-foreground">Choose a project</span>}
        <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--anchor-width)] min-w-72 p-1">
        <div className="relative p-1"><Search className="pointer-events-none absolute top-3.5 left-3.5 size-3.5 text-muted-foreground" /><Input autoFocus aria-label="Search projects" placeholder="Search projects" className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <AnimatedSelectionList active={value} className="max-h-60 overflow-y-auto" selector="[data-selection-item][data-active='true']">
          {shown.length === 0 ? <p className="px-3 py-4 text-center text-[13px] text-muted-foreground">{all.length === 0 ? "No projects yet." : "No matches."}</p> : shown.map((p) => (
            <div key={p.id} data-selection-item="" data-active={p.id === value ? "true" : "false"}><button type="button" role="option" aria-selected={p.id === value} onClick={() => { onChange(p.id); setOpen(false); setQ(""); }} className="relative z-10 flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left hover:bg-transparent">
              <FolderKanban className="size-4 shrink-0" style={{ color: p.color }} />
              <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium">{p.name}</span><span className="block truncate text-xs text-muted-foreground">{short(p.directory)}</span></span>
              {p.id === value && <Check className="size-3.5 text-muted-foreground" />}
            </button></div>
          ))}
        </AnimatedSelectionList>
      </PopoverContent>
    </Popover>
  );
}
