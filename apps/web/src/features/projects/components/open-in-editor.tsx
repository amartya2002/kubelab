import { Check, ChevronDown, Code2, Copy, ExternalLink } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@ui/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@ui/ui/dropdown-menu";
import { ApiError } from "@/shared/api/client";
import { useWorkspace } from "@/shared/lib/workspace";

const editors = [{ id: "vscode", name: "VS Code" }, { id: "cursor", name: "Cursor" }, { id: "zed", name: "Zed" }] as const;
type EditorId = (typeof editors)[number]["id"];

interface Fallback { message: string; command: string; directory: string }

/**
 * Opens the project directory in a local editor through the Relay service. When the editor cannot be launched (no
 * directory, no command-line launcher), the person sees why and a command to run themselves.
 */
export function OpenInEditor({ projectId, hasDirectory, defaultEditor }: { projectId: string; hasDirectory: boolean; defaultEditor?: string }) {
  const { api } = useWorkspace();
  const [busy, setBusy] = React.useState(false);
  const [fallback, setFallback] = React.useState<Fallback | null>(null);
  const [copied, setCopied] = React.useState(false);
  const open = async (editor?: EditorId) => {
    setBusy(true);
    try {
      const result = await api.openProject(projectId, editor);
      toast.success(`Opened in ${result.editor}`);
    } catch (e) {
      if (e instanceof ApiError && e.code === "EDITOR_UNAVAILABLE") {
        const d = (e.details ?? {}) as { command?: string; directory?: string };
        setFallback({ message: e.message, command: d.command ?? "", directory: d.directory ?? "" });
      } else {
        toast.error(e instanceof ApiError ? e.message : "Could not open the editor.");
      }
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(fallback?.command ?? ""); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { toast.error("Could not copy. Select the command and copy it by hand."); }
  };
  const label = editors.find((e) => e.id === defaultEditor)?.name ?? "editor";
  return (
    <>
      <div className="inline-flex">
        <Button variant="outline" loading={busy} onClick={() => void open()} className="rounded-r-none" title={hasDirectory ? undefined : "Set a project directory first"}><ExternalLink /> Open in {label}</Button>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" aria-label="Choose editor" className="rounded-l-none border-l-0 px-2" />}><ChevronDown /></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {editors.map((e) => <DropdownMenuItem key={e.id} onClick={() => void open(e.id)}><Code2 /> {e.name}</DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <Dialog open={!!fallback} onOpenChange={(o) => !o && setFallback(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Could not open the editor</DialogTitle><DialogDescription>{fallback?.message}</DialogDescription></DialogHeader>
          {fallback?.command && (
            <div className="grid gap-2">
              <p className="text-xs text-muted-foreground">Run this in a terminal instead:</p>
              <code className="block overflow-x-auto rounded-md bg-sunken px-3 py-2 font-mono text-xs">{fallback.command}</code>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setFallback(null)}>Close</Button>
            {fallback?.command && <Button onClick={() => void copy()}>{copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy command"}</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
