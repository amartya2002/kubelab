/**
 * Core Web Vitals and interaction latency, measured in the browser with the standard PerformanceObserver API (no
 * dependency). Nothing runs unless asked: open the app with `?vitals` (remembered for the tab) and read
 * `window.__pulseVitals` or the console table; `Interaction` is the slowest click/key/tap seen so far (INP's input).
 *
 * In production a small share of visits (`SAMPLE`) also sends the numbers once, when the tab is hidden, to the server's
 * `/vitals-report` log. Only timings and a route label with ids removed leave the browser; visitors who ask not to be tracked are skipped.
 */
export interface Vitals { ttfb?: number; fcp?: number; lcp?: number; cls: number; interaction?: number; longTasks: number; longTaskMs: number }

const KEY = "pulse.vitals";
const SAMPLE_KEY = "pulse.vitals.sample";
const SAMPLE = 0.1;

/** `/w/ten_01abc…/inbox` becomes `/w/:id/inbox`: the label says which screen, never whose. */
export function routeLabel(pathname: string): string {
  return pathname.split("/").map((part) => (/^[a-z]{2,5}_[0-9a-z]{8,}$/i.test(part) || part.length > 24 || /^\d+$/.test(part) ? ":id" : part)).join("/").slice(0, 120) || "/";
}

function sampled(): boolean {
  try {
    if (!import.meta.env.PROD) return false;
    if (navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return false;
    const kept = sessionStorage.getItem(SAMPLE_KEY);
    if (kept !== null) return kept === "1";
    const pick = Math.random() < SAMPLE;
    sessionStorage.setItem(SAMPLE_KEY, pick ? "1" : "0");
    return pick;
  } catch { return false; }
}

export function enabled(): boolean {
  try {
    if (new URLSearchParams(location.search).has("vitals")) sessionStorage.setItem(KEY, "1");
    return sessionStorage.getItem(KEY) === "1";
  } catch { return false; }
}

export function startVitals(): (() => void) | undefined {
  const debug = enabled();
  const field = !debug && sampled();
  if (typeof PerformanceObserver === "undefined" || (!debug && !field)) return undefined;
  const vitals: Vitals = { cls: 0, longTasks: 0, longTaskMs: 0 };
  (window as unknown as { __pulseVitals: Vitals }).__pulseVitals = vitals;
  const observers: PerformanceObserver[] = [];
  const watch = (type: string, onEntries: (entries: PerformanceEntryList) => void, options: PerformanceObserverInit = {}) => {
    try {
      const observer = new PerformanceObserver((list) => { onEntries(list.getEntries()); });
      observer.observe({ type, buffered: true, ...options });
      observers.push(observer);
    } catch { /* this browser does not report it */ }
  };
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  if (nav) vitals.ttfb = Math.round(nav.responseStart);
  watch("paint", (entries) => { const fcp = entries.find((e) => e.name === "first-contentful-paint"); if (fcp) vitals.fcp = Math.round(fcp.startTime); });
  watch("largest-contentful-paint", (entries) => { const last = entries[entries.length - 1]; if (last) vitals.lcp = Math.round(last.startTime); });
  watch("layout-shift", (entries) => { for (const e of entries as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) vitals.cls = Math.round((vitals.cls + e.value) * 1000) / 1000; });
  watch("event", (entries) => { for (const e of entries) if (e.duration >= 16) vitals.interaction = Math.max(vitals.interaction ?? 0, Math.round(e.duration)); }, { durationThreshold: 16 } as PerformanceObserverInit);
  watch("longtask", (entries) => { for (const e of entries) { vitals.longTasks += 1; vitals.longTaskMs += Math.round(e.duration); } });
  let sent = false;
  const report = () => {
    if (document.visibilityState !== "hidden") return;
    if (debug) console.table({ ...vitals });
    if (field && !sent && (vitals.lcp !== undefined || vitals.fcp !== undefined)) {
      sent = true;
      try { navigator.sendBeacon("/vitals-report", new Blob([JSON.stringify({ ...vitals, page: routeLabel(location.pathname) })], { type: "application/json" })); } catch { /* the measurement is lost, nothing else */ }
    }
  };
  document.addEventListener("visibilitychange", report);
  return () => {
    document.removeEventListener("visibilitychange", report);
    observers.forEach((o) => o.disconnect());
  };
}
