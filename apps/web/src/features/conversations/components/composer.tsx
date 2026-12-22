import { ImagePlus, SendHorizontal, X } from "lucide-react";
import * as React from "react";
import { Button } from "@ui/ui/button";
import { Textarea } from "@ui/ui/textarea";
import type { Employee } from "@/shared/api/types";

export interface SlashCommand {
  value: string;
  label: string;
  hint: string;
  /** The command takes arguments: picking it completes the text instead of running it. */
  args?: boolean;
}

/** Mirrors the backend registry in internal/executor/commands.go (names must match; backend enforces). */
export const SLASH_COMMANDS: SlashCommand[] = [
  { value: "/help", label: "List available slash commands", hint: "No AI call" },
  { value: "/new", label: "Start a new conversation with the same people", hint: "/new [title] · No AI call", args: true },
  { value: "/fork", label: "Send this chat to a new conversation", hint: "/fork [title] · copies transcript · No AI call", args: true },
  { value: "/rename", label: "Rename this conversation", hint: "/rename <title> · No AI call", args: true },
  { value: "/keep", label: "Keep this temporary chat in your history", hint: "No AI call" },
  { value: "/add", label: "Add people to this conversation", hint: "/add @Name [@More...] · No AI call", args: true },
  { value: "/remove", label: "Remove people from this conversation", hint: "/remove @Name [@More...] · No AI call", args: true },
  { value: "/tasks", label: "List this conversation's tasks", hint: "/tasks [open|all] · No AI call", args: true },
  { value: "/find", label: "Search this workspace's messages", hint: "/find <words> · No AI call", args: true },
  { value: "/export", label: "Download this conversation as markdown", hint: "No AI call" },
  { value: "/compact", label: "Compact context with the active CLI", hint: "Uses the AI" },
  { value: "/summary", label: "Draft a progress summary", hint: "Opens the artifact editor", args: true },
  { value: "/handoff", label: "Draft a handoff note", hint: "Opens the artifact editor", args: true },
  { value: "/report", label: "Draft a work report", hint: "Opens the artifact editor", args: true },
  { value: "/decisions", label: "Draft the decisions list", hint: "Opens the artifact editor", args: true },
  { value: "/shutdown", label: "Draft a full project summary before shutdown", hint: "Opens the artifact editor", args: true },
];

/** Artifact templates opened by draft slash commands. */
export const SLASH_TEMPLATES: Record<string, string> = {
  "/summary": "summary",
  "/handoff": "handoff",
  "/report": "report",
  "/decisions": "decision",
  "/shutdown": "shutdown",
};

export function slashHelpText(): string {
  return SLASH_COMMANDS.map((c) => `${c.value} — ${c.label} (${c.hint})`).join("\n");
}

/** Match @Name mentions with word boundaries so @Sam never matches @Samson. */
export function resolveMentions(text: string, employees: Employee[]): string[] {
  const out: string[] = [];
  const lower = text.toLowerCase();
  for (const e of employees) {
    const want = `@${e.name.trim().toLowerCase()}`;
    if (!want || want === "@") continue;
    let idx = lower.indexOf(want);
    while (idx >= 0) {
      const after = idx + want.length;
      if (after >= lower.length) {
        out.push(e.id);
        break;
      }
      const c = lower[after];
      if (c === " " || c === "\n" || c === "\t" || c === "," || c === "." || c === "!" || c === "?" || c === ":" || c === ";" || c === ")" || c === "]") {
        out.push(e.id);
        break;
      }
      idx = lower.indexOf(want, after);
    }
  }
  return [...new Set(out)];
}

/** The message box. Enter sends, Shift+Enter adds a line. Chips insert @mentions of the people in the conversation. */
export function Composer({ participants, employees, onSend, disabled, text, onText, footer, onSlashCommand }: { participants: Employee[]; employees?: Employee[]; onSend: (text: string) => Promise<void>; disabled?: boolean; text: string; onText: (text: string) => void; footer?: React.ReactNode; onSlashCommand?: (cmd: string) => void }) {
  const setText = (next: string | ((t: string) => string)) => onText(typeof next === "function" ? next(text) : next);
  const [busy, setBusy] = React.useState(false);
  const [showSlash, setShowSlash] = React.useState(false);
  const [slashFilter, setSlashFilter] = React.useState("");
  const [slashActive, setSlashActive] = React.useState(0);
  const [mentionQuery, setMentionQuery] = React.useState<string | null>(null);
  const [mentionActive, setMentionActive] = React.useState(0);
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [image, setImage] = React.useState<{ name: string; data: string } | null>(null);
  const [imageError, setImageError] = React.useState("");

  const roster = React.useMemo(() => {
    const map = new Map<string, Employee>();
    for (const p of participants) map.set(p.id, p);
    for (const e of employees ?? []) map.set(e.id, e);
    const present = new Set(participants.map((p) => p.id));
    return [...map.values()].sort((a, b) => Number(present.has(b.id)) - Number(present.has(a.id)) || a.name.localeCompare(b.name));
  }, [participants, employees]);

  React.useEffect(() => {
    if (text.startsWith("/") && !text.includes(" ")) {
      setShowSlash(true);
      setSlashFilter(text.slice(1).toLowerCase());
    } else {
      setShowSlash(false);
    }
    const m = /@([\w ]{0,30})$/.exec(text);
    setMentionQuery(m ? m[1].toLowerCase() : null);
  }, [text]);

  const filtered = SLASH_COMMANDS.filter((c) => c.value.toLowerCase().includes(slashFilter));
  const mentionHits = React.useMemo(() => {
    if (mentionQuery === null) return [];
    return roster.filter((e) => e.name.toLowerCase().includes(mentionQuery)).slice(0, 8);
  }, [roster, mentionQuery]);

  React.useEffect(() => { setSlashActive(0); }, [slashFilter]);
  React.useEffect(() => { setMentionActive(0); }, [mentionQuery]);

  const send = async () => {
    const value = text.trim();
    if ((!value && !image) || busy) return;
    const content = image ? `${value}${value ? "\n\n" : ""}![${image.name}](${image.data})` : value;
    setBusy(true);
    try {
      await onSend(content);
      onText(""); // the draft is cleared only after the message was accepted
      setImage(null);
    } catch {
      // the caller shows the error; the draft stays so nothing is lost
    } finally {
      setBusy(false);
      ref.current?.focus();
    }
  };
  const chooseImage = (file: File | undefined) => {
    if (!file) return;
    setImageError("");
    if (!file.type.startsWith("image/")) { setImageError("Choose an image file."); return; }
    if (file.size > 8 * 1024 * 1024) { setImageError("Images must be 8 MB or smaller."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const source = new Image();
      source.onload = () => {
        const scale = Math.min(1, 1600 / Math.max(source.naturalWidth, source.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
        canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
        setImage({ name: file.name, data: canvas.toDataURL("image/jpeg", 0.82) });
      };
      source.onerror = () => setImageError("Could not read that image.");
      source.src = String(reader.result);
    };
    reader.onerror = () => setImageError("Could not read that image.");
    reader.readAsDataURL(file);
  };
  const mention = (name: string) => {
    setText((t) => `${t}${t && !t.endsWith(" ") && !t.endsWith("@") ? " " : ""}@${name} `);
    ref.current?.focus();
  };

  const pickMention = (name: string) => {
    setText((t) => t.replace(/@[\w ]{0,30}$/, `@${name} `));
    setMentionQuery(null);
    ref.current?.focus();
  };

  const executeSlash = (cmd: string) => {
    const info = SLASH_COMMANDS.find((c) => c.value === cmd);
    if (info?.args) {
      onText(`${cmd} `);
      setShowSlash(false);
      ref.current?.focus();
      return;
    }
    onSlashCommand?.(cmd);
    onText("");
    setShowSlash(false);
    ref.current?.focus();
  };

  const slashOpen = showSlash && filtered.length > 0;
  const mentionOpen = mentionQuery !== null && mentionHits.length > 0;
  const activeDescendant = slashOpen ? `slash-opt-${slashActive}` : mentionOpen ? `mention-opt-${mentionActive}` : undefined;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (slashOpen) {
      if (e.key === "ArrowDown") { e.preventDefault(); setSlashActive((i) => (i + 1) % filtered.length); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setSlashActive((i) => (i - 1 + filtered.length) % filtered.length); return; }
      if (e.key === "Enter" || e.key === "Tab") {
        const pick = filtered[slashActive];
        if (pick && (e.key === "Enter" || slashFilter.length > 0)) { e.preventDefault(); executeSlash(pick.value); return; }
      }
      if (e.key === "Escape") { e.preventDefault(); setShowSlash(false); return; }
    }
    if (mentionOpen) {
      if (e.key === "ArrowDown") { e.preventDefault(); setMentionActive((i) => (i + 1) % mentionHits.length); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setMentionActive((i) => (i - 1 + mentionHits.length) % mentionHits.length); return; }
      if (e.key === "Enter" || e.key === "Tab") {
        const pick = mentionHits[mentionActive];
        if (pick && mentionQuery !== "") { e.preventDefault(); pickMention(pick.name); return; }
      }
      if (e.key === "Escape") { e.preventDefault(); setMentionQuery(null); return; }
    }
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); }
  };

  return (
    <form className="mx-auto w-full max-w-[50rem] px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] @[48rem]:px-5" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <div className="relative rounded-2xl border border-border bg-card p-2 shadow-sm">
        {slashOpen && (
          <div role="listbox" id="slash-listbox" aria-label="Slash commands" className="absolute bottom-full left-0 mb-2 max-h-72 w-80 overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-lg">
            {filtered.map((cmd, i) => (
              <button
                key={cmd.value}
                id={`slash-opt-${i}`}
                role="option"
                aria-selected={i === slashActive}
                type="button"
                onMouseEnter={() => setSlashActive(i)}
                onClick={() => executeSlash(cmd.value)}
                className={`flex w-full flex-col items-start rounded px-3 py-2 text-left text-sm ${i === slashActive ? "bg-accent" : "hover:bg-accent"}`}
              >
                <span className="font-medium">{cmd.value}</span>
                <span className="text-xs text-muted-foreground">{cmd.label}</span>
                <span className="text-[11px] text-muted-foreground/70">{cmd.hint}</span>
              </button>
            ))}
          </div>
        )}
        {mentionOpen && (
          <div role="listbox" id="mention-listbox" aria-label="Mention someone" className="absolute bottom-full left-0 mb-2 w-64 rounded-lg border border-border bg-popover p-1 shadow-lg">
            {mentionHits.map((e, i) => (
              <button
                key={e.id}
                id={`mention-opt-${i}`}
                role="option"
                aria-selected={i === mentionActive}
                type="button"
                onMouseEnter={() => setMentionActive(i)}
                onClick={() => pickMention(e.name)}
                className={`flex w-full flex-col items-start rounded px-3 py-2 text-left text-sm ${i === mentionActive ? "bg-accent" : "hover:bg-accent"}`}
              >
                <span className="font-medium">@{e.name}</span>
                <span className="text-xs text-muted-foreground">{e.role}{participants.some((p) => p.id === e.id) ? " · in this chat" : ""}</span>
              </button>
            ))}
          </div>
        )}
        <div className="flex min-w-0 items-end gap-1.5">
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={(e) => { chooseImage(e.target.files?.[0]); e.currentTarget.value = ""; }} />
          <Button type="button" variant="ghost" size="icon" onClick={() => fileRef.current?.click()} disabled={disabled || busy} aria-label="Attach image"><ImagePlus /></Button>
          <Textarea
            ref={ref}
            aria-label="Message"
            rows={1}
            value={text}
            disabled={disabled}
            role="combobox"
            aria-expanded={slashOpen || mentionOpen}
            aria-controls={slashOpen ? "slash-listbox" : mentionOpen ? "mention-listbox" : undefined}
            aria-activedescendant={activeDescendant}
            aria-autocomplete="list"
            placeholder={participants.length > 1 ? `Message ${participants[0]!.name}, or @mention someone else. Only they will reply.` : participants.length ? `Message ${participants[0]!.name}.` : "Add an employee to this conversation to get a reply."}
            className="max-h-40 min-h-11 flex-1 resize-none border-0 bg-transparent px-2 py-2 text-sm leading-6 shadow-none focus-visible:border-0 focus-visible:ring-0"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
          />
          <Button type="submit" size="icon" loading={busy} disabled={disabled || (!text.trim() && !image)} aria-label="Send message"><SendHorizontal /></Button>
        </div>
        {image && <div className="mt-2 flex items-center gap-2 rounded-md border border-border bg-muted/30 p-2 text-xs"><img src={image.data} alt={image.name} className="size-12 rounded object-cover" /><span className="min-w-0 flex-1 truncate">{image.name}</span><Button type="button" variant="ghost" size="icon-xs" onClick={() => setImage(null)} aria-label="Remove image"><X /></Button></div>}
        {imageError && <p className="mt-1 text-xs text-destructive">{imageError}</p>}
        {(participants.length > 0 || footer) && <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 border-t border-border/60 px-1 pt-1.5 text-xs text-muted-foreground">
          {participants.length > 0 && <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto" data-testid="mention-chips"><span className="shrink-0">Ask:</span>{participants.map((p) => <button key={p.id} type="button" onClick={() => mention(p.name)} className="shrink-0 rounded-full px-1.5 py-0.5 hover:bg-accent hover:text-foreground">@{p.name}</button>)}</div>}
          {footer && <div className="ml-auto flex min-w-0 flex-wrap items-center gap-1">{footer}</div>}
        </div>}
      </div>
    </form>
  );
}
