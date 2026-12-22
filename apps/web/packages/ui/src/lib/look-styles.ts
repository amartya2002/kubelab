/**
 * Each look other than Classic has its own stylesheet, fetched only when that look is in use, so people pay for one
 * look's CSS, not all of them. The sheets are unlayered, so they beat Tailwind's layered utilities whatever the
 * order they arrive in.
 */
const sheets: Record<string, () => Promise<unknown>> = {
  sky: () => import("../styles/sky.css"),
  noir: () => import("../styles/noir.css"),
  harbor: () => import("../styles/harbor.css"),
};
const loading = new Map<string, Promise<void>>();

/** Resolves once `look`'s stylesheet is on the page (at once for Classic). A failed fetch resolves too: the look then falls back to Classic styling. */
export function loadLookStyles(look: string | undefined): Promise<void> {
  const load = look ? sheets[look] : undefined;
  if (!load) return Promise.resolve();
  let pending = loading.get(look!);
  if (!pending) {
    pending = load().then(() => undefined, () => { loading.delete(look!); });
    loading.set(look!, pending);
  }
  return pending;
}
