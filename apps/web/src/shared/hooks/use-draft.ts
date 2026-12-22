import * as React from "react";

const PREFIX = "pulse.draft.";

const read = (key: string): string => {
  try { return window.localStorage.getItem(PREFIX + key) ?? ""; } catch { return ""; }
};

/** Forgets every saved draft; called when the person signs out so the next one on this browser never sees them. */
export function clearDrafts(): void {
  try {
    for (const key of Object.keys(window.localStorage)) if (key.startsWith(PREFIX)) window.localStorage.removeItem(key);
  } catch { /* storage refused: nothing was kept */ }
}

/**
 * Text that survives a reload or an accidental close: kept in this browser a moment after the last keystroke, restored when the same
 * `key` is opened again, and removed by `discard` (after sending). An empty value is not stored. Storage may be unavailable
 * (private windows); the text then behaves like plain state.
 */
export function useDraft(key: string, delayMs = 500): [string, (value: string) => void, () => void] {
  const [value, setValue] = React.useState(() => read(key));
  const [loadedKey, setLoadedKey] = React.useState(key);
  if (loadedKey !== key) { setLoadedKey(key); setValue(read(key)); }
  const latest = React.useRef({ key, value });
  latest.current = { key, value };

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        if (value) window.localStorage.setItem(PREFIX + key, value);
        else window.localStorage.removeItem(PREFIX + key);
      } catch { /* not remembered */ }
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [key, value, delayMs]);
  // Leaving the screen inside the delay would lose the last words.
  React.useEffect(() => () => {
    const { key: k, value: v } = latest.current;
    try { if (v) window.localStorage.setItem(PREFIX + k, v); } catch { /* not remembered */ }
  }, []);

  const discard = React.useCallback(() => {
    setValue("");
    try { window.localStorage.removeItem(PREFIX + latest.current.key); } catch { /* nothing kept */ }
  }, []);
  return [value, setValue, discard];
}
