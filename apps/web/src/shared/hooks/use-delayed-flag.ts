import * as React from "react";

/**
 * `true` only once `active` has stayed true for `delayMs`. A wait that ends sooner never shows, so a fast answer does
 * not flash a spinner for a frame. It goes back to `false` at once when `active` ends.
 */
export function useDelayedFlag(active: boolean, delayMs = 200): boolean {
  const [shown, setShown] = React.useState(false);
  React.useEffect(() => {
    if (!active) { setShown(false); return; }
    const timer = window.setTimeout(() => setShown(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [active, delayMs]);
  return active && shown;
}
