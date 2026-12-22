/**
 * One press effect for the whole product. Anything clickable dips under the finger the instant it is pressed (on
 * pointer-down, not on click) and springs back on release, so every interaction answers before the network does.
 *
 * It animates the individual `scale` property with the Web Animations API, so it composes with each component's own
 * transforms and transitions and needs no per-component classes. Opt out with `data-no-press`.
 */
const PRESSABLE = 'button, a[href], summary, label[for], [role="button"], [role="tab"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="option"], [role="radio"], [role="switch"], [role="checkbox"], .btn';
const DIP = "cubic-bezier(0.2, 0.8, 0.2, 1)";
const SPRING = "cubic-bezier(0.34, 1.5, 0.64, 1)";

let installed = false;

export function installPressFeedback() {
  if (installed || typeof window === "undefined" || typeof Element.prototype.animate !== "function") return;
  installed = true;
  const reduced = () => document.documentElement.dataset.motion === "reduce" || matchMedia("(prefers-reduced-motion: reduce)").matches;
  let held: { el: HTMLElement; dip: Animation; to: number } | null = null;

  const release = () => {
    if (!held) return;
    const { el, dip, to } = held;
    held = null;
    dip.cancel();
    el.animate({ scale: [String(to), "1"] }, { duration: 240, easing: SPRING });
  };

  window.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || reduced()) return;
    release();
    const el = (event.target as Element | null)?.closest<HTMLElement>(PRESSABLE);
    if (!el || el.matches(":disabled, [aria-disabled='true']") || el.closest("[data-no-press]")) return;
    if (getComputedStyle(el).display === "inline") return; // inline boxes ignore transforms
    const box = el.getBoundingClientRect();
    const long = Math.max(box.width, box.height);
    if (long > 640 || box.height > 240) return; // whole panels and cards should not shrink
    // About 5px of travel whatever the size: small controls dip noticeably, wide rows only a hair.
    const to = 1 - Math.min(0.08, Math.max(0.015, 5 / long));
    held = { el, to, dip: el.animate({ scale: ["1", String(to)] }, { duration: 90, easing: DIP, fill: "forwards" }) };
  }, { passive: true });
  for (const type of ["pointerup", "pointercancel", "dragstart", "blur"] as const) window.addEventListener(type, release, { passive: true, capture: true });
}
