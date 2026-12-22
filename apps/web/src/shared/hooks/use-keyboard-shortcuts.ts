import * as React from "react";

/**
 * Central shortcut rules. Browsers and the OS own these with Cmd/Ctrl and they
 * cannot be taken over reliably from a web page (Cmd+M minimizes, Cmd+H hides,
 * Cmd+W closes the tab, Cmd+T/N/Q/R/L are tab, window, quit, reload, address).
 * We never bind them; the help dialog says so explicitly.
 */
export const RESERVED_MOD_KEYS = new Set(["m", "h", "w", "t", "n", "q", "r", "l", "p"]);

export function isReservedModCombo(key: string): boolean {
  return RESERVED_MOD_KEYS.has(key.toLowerCase());
}

/** Keys typed into a field belong to the field, not to a shortcut. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.closest("[role='dialog'],[role='menu'],[role='listbox']") !== null;
}

interface Parsed {
  mod: boolean;
  alt: boolean;
  shift: boolean;
  key: string;
  sequence: string[] | null;
}

function parseCombo(combo: string): Parsed {
  if (combo.includes(" ")) return { mod: false, alt: false, shift: false, key: "", sequence: combo.split(" ") };
  const parts = combo.toLowerCase().split("+");
  const key = parts[parts.length - 1]!;
  return { mod: parts.includes("mod"), alt: parts.includes("alt") || parts.includes("opt"), shift: parts.includes("shift"), key, sequence: null };
}

function matchesCombo(event: KeyboardEvent, combo: string): boolean {
  const p = parseCombo(combo);
  if (p.sequence) return false; // sequences handled by pending-state logic
  const mod = event.metaKey || event.ctrlKey;
  if (p.mod !== mod) return false;
  if (p.alt !== event.altKey) return false;
  // "?" is Shift+"/": accept either spelling when shift produces the same key.
  if (p.key === "?" && event.key === "?") return p.shift ? true : true;
  if (p.shift && !event.shiftKey && event.key.length === 1) return false;
  return event.key.toLowerCase() === p.key;
}

/**
 * One registry for every shortcut so bindings stay consistent.
 *
 * Supported combos: single keys ("?", "/", "c", "Escape"), two-key sequences
 * ("g h": press g then h within a second) and mod combos ("mod+k", "mod+.",
 * "mod+/", "mod+alt+1"). Plain keys never fire inside fields; mod combos and
 * Escape do, so the palette and panels stay reachable while typing.
 */
export function useKeyboardShortcuts(shortcuts: Record<string, () => void>, enabled = true) {
  const ref = React.useRef(shortcuts);
  ref.current = shortcuts;
  React.useEffect(() => {
    if (!enabled) return;
    let pending = "";
    let timer = 0;
    const reset = () => { pending = ""; window.clearTimeout(timer); };
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat) { if (!event.metaKey && !event.ctrlKey) reset(); return; }
      const typing = isTypingTarget(event.target);
      const mod = event.metaKey || event.ctrlKey;

      // Mod combos: owned by the app only when not reserved by browser/OS.
      if (mod && !event.key) return;
      if (mod) {
        const combo = Object.keys(ref.current).find((c) => !c.includes(" ") && parseCombo(c).mod && matchesCombo(event, c));
        if (!combo) return; // let the browser handle anything we did not claim
        const key = parseCombo(combo).key;
        if (isReservedModCombo(key)) return; // never steal minimize/hide/close-tab etc.
        event.preventDefault();
        event.stopPropagation();
        reset();
        ref.current[combo]!();
        return;
      }

      // No modifier from here on.
      if (event.altKey) return reset();
      if (typing) {
        // Escape still leaves fields and closes panels.
        if (event.key === "Escape") { reset(); ref.current["Escape"]?.(); return; }
        return reset();
      }
      if (event.key === "Escape") { reset(); ref.current["Escape"]?.(); return; }
      if (event.key.length !== 1) return;
      const typed = pending ? `${pending} ${event.key}` : event.key;
      const run = ref.current[typed];
      if (run) { event.preventDefault(); reset(); run(); return; }
      const startsChord = Object.keys(ref.current).some((combo) => combo.startsWith(`${typed} `));
      if (startsChord) { pending = typed; window.clearTimeout(timer); timer = window.setTimeout(reset, 1000); } else reset();
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); window.clearTimeout(timer); };
  }, [enabled]);
}

/** Display labels for the shortcuts dialog. Keep in sync with layout bindings. */
export const GLOBAL_SHORTCUT_GROUPS: { label: string; items: { keys: string; action: string }[] }[] = [
  {
    label: "Navigate",
    items: [
      { keys: "G then H", action: "Home" },
      { keys: "G then P", action: "Projects" },
      { keys: "G then C", action: "Conversations" },
      { keys: "G then W", action: "My Work" },
      { keys: "G then E", action: "Employees" },
      { keys: "G then A", action: "Artifacts" },
      { keys: "G then T", action: "Team activity" },
      { keys: "G then S", action: "Settings" },
    ],
  },
  {
    label: "Global",
    items: [
      { keys: "⌘/Ctrl K", action: "Command palette" },
      { keys: "⌘/Ctrl .", action: "Quick chat toggle" },
      { keys: "⌘/Ctrl / or ?", action: "Shortcut help" },
      { keys: "Esc", action: "Close panel / leave field" },
    ],
  },
  {
    label: "Boards",
    items: [
      { keys: "C", action: "New task" },
      { keys: "/", action: "Search tasks" },
    ],
  },
  {
    label: "Conversation",
    items: [
      { keys: "⌘/Ctrl ⌥ 0", action: "AI settings" },
      { keys: "⌘/Ctrl ⌥ 1/2/3", action: "Provider / model / effort" },
    ],
  },
  {
    label: "Not available",
    items: [
      { keys: "⌘ M H W T N Q R L P", action: "Owned by browser/OS; never bound" },
    ],
  },
];
