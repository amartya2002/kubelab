import * as React from "react";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem as Item, CommandList, CommandShortcut } from "@ui/ui/command";

export interface CommandItem {
  id: string;
  label: string;
  description?: string;
  group?: string;
  icon?: React.ReactNode;
  shortcut?: string[];
  keywords?: string[];
  /** Came from a server-side search: always shown, because the server already matched it. */
  remote?: boolean;
  onSelect: () => void;
}

/** Cmd/Ctrl+K palette. Controlled via `open` or uncontrolled with the built-in hotkey. */
export function CommandPalette({
  items,
  open: openProp,
  onOpenChange,
  placeholder = "Type a command or search…",
  onQueryChange,
}: {
  items: CommandItem[];
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
  placeholder?: string;
  /** Called as the person types, so the caller can fetch results. */
  onQueryChange?: (query: string) => void;
}) {
  const [internal, setInternal] = React.useState(false);
  const open = openProp ?? internal;
  const setOpen = onOpenChange ?? setInternal;

  React.useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey) && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        setOpen(!open);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, setOpen]);

  const byId = React.useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  // Substring match on the label ranks above keyword matches; avoids fuzzy false positives.
  const score = (id: string, search: string) => {
    const it = byId.get(id);
    const q = search.trim().toLowerCase();
    if (!it) return 0;
    if (!q) return it.remote ? 0 : 1;
    if (it.remote) return 0.9;
    const label = it.label.toLowerCase();
    if (label.startsWith(q)) return 1;
    if (label.includes(q)) return 0.8;
    if (it.keywords?.some((k) => k.toLowerCase().includes(q))) return 0.4;
    return 0;
  };

  const groups = React.useMemo(() => {
    const m = new Map<string, CommandItem[]>();
    for (const it of items)
      m.set(it.group ?? "Actions", [...(m.get(it.group ?? "Actions") ?? []), it]);
    return [...m.entries()];
  }, [items]);

  return (
    <CommandDialog open={open} onOpenChange={setOpen} title="Command palette" description="Search commands" className="sm:max-w-xl">
      <Command loop filter={score} className="rounded-none p-0">
        <CommandInput placeholder={placeholder} onValueChange={onQueryChange} />
        <CommandList className="max-h-80">
          <CommandEmpty>No results found.</CommandEmpty>
          {groups.map(([name, list]) => (
            <CommandGroup key={name} heading={name}>
              {list.map((it) => (
                <Item
                  key={it.id}
                  value={it.id}
                  onSelect={() => {
                    setOpen(false);
                    it.onSelect();
                  }}
                >
                  {it.icon}
                  <span className="min-w-0 flex-1">
                    <span className="block">{it.label}</span>
                    {it.description && <span className="block truncate text-xs text-muted-foreground">{it.description}</span>}
                  </span>
                  {it.shortcut && <CommandShortcut>{it.shortcut.join(" ")}</CommandShortcut>}
                </Item>
              ))}
            </CommandGroup>
          ))}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
