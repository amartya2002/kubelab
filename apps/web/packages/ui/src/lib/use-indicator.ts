import * as React from "react";

export interface IndicatorBox { x: number; y: number; w: number; h: number }

/**
 * Where the active option of a strip sits, so one shared mark (an underline, a pill, a thumb) can glide to it instead
 * of each option painting its own. `selector` finds the active option inside `ref`; re-measured when the choice
 * changes, when the strip or any option resizes (fonts, counts) and when the strip scrolls its content.
 * `ready` stays false for the first measurement so the mark appears in place rather than flying in from the corner.
 */
export function useIndicator<T extends HTMLElement>(selector: string, active: unknown, sharedRef?: React.RefObject<T | null>, preserveOnMissing = false) {
  const ownRef = React.useRef<T>(null);
  const ref = sharedRef ?? ownRef;
  const [box, setBox] = React.useState<IndicatorBox | null>(null);
  const [ready, setReady] = React.useState(false);
  React.useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const el = root.querySelector<HTMLElement>(selector);
        if (!el) { if (!preserveOnMissing) setBox(null); return; }
        const rootBox = root.getBoundingClientRect();
        const itemBox = el.getBoundingClientRect();
        // Absolute children start at the root's padding box, not its border box.
        // Scroll offsets keep the mark aligned with its item in overflow containers.
        setBox({
          x: itemBox.left - rootBox.left - root.clientLeft + root.scrollLeft,
          y: itemBox.top - rootBox.top - root.clientTop + root.scrollTop,
          w: itemBox.width,
          h: itemBox.height,
        });
      });
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(root);
    for (const child of Array.from(root.querySelectorAll<HTMLElement>(selector))) observer?.observe(child);
    root.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    const mutations = typeof MutationObserver === "undefined" ? null : new MutationObserver(measure);
    mutations?.observe(root, { attributes: true, childList: true, subtree: true });
    return () => { cancelAnimationFrame(frame); observer?.disconnect(); mutations?.disconnect(); root.removeEventListener("scroll", measure); window.removeEventListener("resize", measure); };
  }, [selector, active, preserveOnMissing, sharedRef]);
  React.useEffect(() => {
    if (!box) return;
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, [box === null]);
  return { ref, box, ready };
}

/** The shared look of a travelling mark: position and size animate together, slower than a hover so the eye can follow it. */
export const indicatorMotion = "transition-[transform,width,height,opacity] duration-[220ms] ease-[var(--ease-slide)] motion-reduce:transition-none";
