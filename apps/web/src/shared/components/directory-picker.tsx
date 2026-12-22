import { AlertTriangle, Check, FolderOpen } from "lucide-react";
import * as React from "react";
import { Button } from "@ui/ui/button";
import { Input } from "@ui/ui/input";
import { cn } from "@ui/lib/utils";
import { describeError } from "@/shared/api/client";
import type { FsCheck } from "@/shared/api/types";
import { app } from "@/shared/api/relay";
import { useDebounced } from "@/shared/lib/ui";
import { useRead } from "@/shared/lib/query";

/** Live check of a typed or picked path: exists, is a folder, readable. */
export function useDirectoryCheck(path: string): { check: FsCheck | null; checking: boolean } {
  const settled = useDebounced(path.trim(), 350);
  const read = useRead(["fs", "check", settled], () => app.fsCheck(settled), { enabled: settled !== "" });
  if (settled === "") return { check: null, checking: false };
  return { check: read.data ?? null, checking: read.loading || settled !== path.trim() };
}

/** A project directory field: type a path or browse, with an immediate verdict on whether the folder can be used. Optional by design. */
export function DirectoryField({ value, onChange, error }: { value: string; onChange: (path: string) => void; error?: string }) {
  const [picking, setPicking] = React.useState(false);
  const [pickError, setPickError] = React.useState("");
  const { check, checking } = useDirectoryCheck(value);
  const verdict = value.trim() === "" ? null : checking ? "checking" : check?.ok ? "ok" : "bad";
  return (
    <div className="grid gap-2">
      <div className="flex gap-2">
        <Input aria-label="Project directory" placeholder="No folder (optional)" value={value} onChange={(e) => onChange(e.target.value)} className="font-mono text-xs" />
        <Button type="button" variant="outline" loading={picking} onClick={() => { setPickError(""); setPicking(true); void app.fsPick().then(({ path }) => onChange(path)).catch((e) => setPickError(describeError(e))).finally(() => setPicking(false)); }}><FolderOpen /> Browse</Button>
        {value && <Button type="button" variant="ghost" onClick={() => onChange("")}>Clear</Button>}
      </div>
      <p role="status" className={cn("flex items-center gap-1.5 text-xs", verdict === "ok" ? "text-emerald-600 dark:text-emerald-400" : verdict === "bad" || error || pickError ? "text-destructive" : "text-muted-foreground")}>
        {verdict === "ok" ? <><Check className="size-3.5" /> Folder found{check?.isRepo ? " (Git repository)" : ""}{check && !check.writable ? " · read-only" : ""}</> : verdict === "bad" ? <><AlertTriangle className="size-3.5" /> {check?.reason || "This folder cannot be used."}</> : error || pickError ? error || pickError : verdict === "checking" ? "Checking…" : "Only needed for projects that work with files, like code. Marketing or planning projects can skip this."}
      </p>
    </div>
  );
}
