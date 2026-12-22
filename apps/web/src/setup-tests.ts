import { afterEach } from "vitest";

// Runs for every test file; node-environment files (the API-backed ones) have no window and skip all of it.
if (typeof window !== "undefined") {
  // jsdom lacks these; components that measure or match media must still render.
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia;
  window.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  // Each test starts with no title, history entry or leftover storage from the last.
  afterEach(() => {
    document.title = "";
    try { window.sessionStorage.clear(); } catch { /* storage unavailable in this environment */ }
  });
}
