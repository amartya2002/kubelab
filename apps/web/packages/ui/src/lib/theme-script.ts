import { accentPresets, darkThemeIds, fonts, looks } from "./appearance-data.ts";

/** Runs before paint so saved appearance never flashes. Mirrors applyAppearance(). Copied from Entropy UI. */
export const themeScript = `
(() => {
  try {
    const A = ${JSON.stringify(accentPresets)}, F = ${JSON.stringify(fonts)}, D = ${JSON.stringify(darkThemeIds)}, L = ${JSON.stringify(looks.map((l) => ({ id: l.id, light: l.light, dark: l.dark })))};
    const a = JSON.parse(localStorage.getItem("strata:appearance") || "{}");
    const lk = L.find((x) => x.id === a.look) || L[0];
    const sys = window.matchMedia("(prefers-color-scheme: dark)").matches ? lk.dark : lk.light;
    const t = !a.theme || a.theme === "system" ? sys : a.theme;
    const dark = D.includes(t);
    const r = document.documentElement, s = r.style;
    const font = (id, def) => F.find((f) => f.id === id) || F.find((f) => f.id === def);
    r.classList.toggle("dark", dark);
    r.dataset.theme = t;
    r.dataset.look = lk.id;
    r.dataset.density = a.density || "default";
    r.dataset.borders = a.borders || "hairline";
    r.dataset.sidebarBorders = a.sidebarBorders || "hairline";
    r.dataset.motion = a.reduceMotion ? "reduce" : "full";
    r.dataset.sidebar = a.sidebarVariant || "clean";
    r.dataset.sidebarBg = a.sidebarBackground || "default";
    if (a.sidebarWidth) s.setProperty("--sidebar-width", a.sidebarWidth + "px");
    if (a.radius != null) s.setProperty("--radius", a.radius / 16 + "rem");
    if (a.fontSize) s.setProperty("--font-scale", String(a.fontSize / 14));
    const body = font(a.bodyFont || (a.font === "plex" ? "plex-sans" : a.font === "serif" ? "newsreader" : "geist"), "geist");
    const head = font(a.headingFont, "geist");
    s.setProperty("--font-family-sans", body.stack);
    s.setProperty("--font-family-heading", head.stack);
    for (const f of [body, head]) if (f.google && !document.querySelector('link[data-strata-font="' + f.id + '"]')) {
      const l = document.createElement("link"); l.rel = "stylesheet"; l.dataset.strataFont = f.id;
      l.href = "https://fonts.googleapis.com/css2?family=" + f.google + "&display=swap"; document.head.appendChild(l);
    }
    const ac = A[a.accent || 0] || A[0], br = dark ? ac.dark : ac.light;
    s.setProperty("--brand", br); s.setProperty("--ring", br); s.setProperty("--chart-1", br);
    // Text on the accent is derived from the fill in CSS (strata.css), not set here.
    if (ac.name === "Ink") s.removeProperty("--primary"); else s.setProperty("--primary", br);
  } catch {}
})();`;
