import * as React from "react";
import { onFill } from "@ui/lib/contrast";
import { accentPresets, darkThemeIds, fonts, looks, themes } from "./appearance-data.ts";
import { loadLookStyles } from "./look-styles.ts";

export { accentPresets, darkThemeIds, fonts, looks, themes };

export type Theme = (typeof themes)[number]["id"];
export type ConcreteTheme = Exclude<Theme, "system">;
export type Density = "compact" | "default" | "comfortable";
export type Borders = "hairline" | "strong" | "none";
/** How a clicked record (post, task, roadmap item) opens: a centered modal or a side drawer. */
export type DetailView = "modal" | "drawer";

/** Ids of dark themes (used by the pre-paint script and the resolver). */
export const isDarkTheme = (t: Theme) => darkThemeIds.includes(t);

export const sidebarVariants = [
  { id: "clean", label: "Clean outline", hint: "Quiet rows, soft active fill" },
  { id: "rail", label: "Active left rail", hint: "A thin accent bar marks the page" },
  { id: "pills", label: "Pills", hint: "Solid rounded active item" },
  { id: "cards", label: "Cards", hint: "Each item is a bordered card" },
  { id: "floating", label: "Floating", hint: "Rounded panel detached from the edge" },
  { id: "minimal", label: "Minimal text", hint: "No fills, weight and color only" },
] as const;
export type SidebarVariant = (typeof sidebarVariants)[number]["id"];

export const sidebarBackgrounds = [
  { id: "default", label: "Match page" },
  { id: "soft", label: "Soft tone" },
  { id: "contrast", label: "Contrast" },
] as const;
export type SidebarBackground = (typeof sidebarBackgrounds)[number]["id"];

export type Look = (typeof looks)[number]["id"];

export interface Appearance {
  /** The whole feel: shell structure plus a starting set of values. See `looks`. */
  look: Look;
  theme: Theme;
  /** Index into `accentPresets`. */
  accent: number;
  /** Corner radius in px (0-16). */
  radius: number;
  density: Density;
  /** Font id for headings (see `fonts`). */
  headingFont: string;
  /** Font id for body and interface text (see `fonts`). */
  bodyFont: string;
  /** Base interface text size in px (12-16). */
  fontSize: number;
  borders: Borders;
  /** Border weight of the sidebar alone; `borders` covers everything else. */
  sidebarBorders: Borders;
  reduceMotion: boolean;
  detailView: DetailView;
  sidebarVariant: SidebarVariant;
  sidebarBackground: SidebarBackground;
  /** Docs sidebar width in px. */
  sidebarWidth: number;
}

export const defaultAppearance: Appearance = {
  look: "classic",
  theme: "system",
  accent: 0,
  radius: 6,
  density: "default",
  headingFont: "geist",
  bodyFont: "geist",
  fontSize: 14,
  borders: "hairline",
  sidebarBorders: "hairline",
  reduceMotion: false,
  detailView: "modal",
  sidebarVariant: "clean",
  sidebarBackground: "default",
  sidebarWidth: 232,
};



const fontById = (id: string) => fonts.find((f) => f.id === id) ?? fonts[0];

const STORAGE_KEY = "strata:appearance";
/** Each look's last settings, so switching away and back restores them. */
const LOOKS_KEY = "strata:appearance:looks";

const oneOf = <T extends string>(list: readonly { id: T }[], v: unknown, fallback: T): T =>
  list.some((x) => x.id === v) ? (v as T) : fallback;

/** Validates untrusted input (storage, import) against the registries. Old keys migrate. */
export function parseAppearance(raw: unknown): Appearance {
  const j = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = defaultAppearance;
  const num = (v: unknown, min: number, max: number, fb: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fb;
  // Pre-registry versions stored a single `font` id.
  const legacy = { geist: "geist", plex: "plex-sans", serif: "newsreader" }[String(j.font)] ?? d.bodyFont;
  return {
    look: oneOf(looks, j.look, d.look),
    theme: oneOf(themes, j.theme, d.theme),
    accent: Math.round(num(j.accent, 0, accentPresets.length - 1, d.accent)),
    radius: num(j.radius, 0, 16, d.radius),
    density: j.density === "compact" || j.density === "comfortable" ? j.density : d.density,
    headingFont: oneOf(fonts, j.headingFont, d.headingFont),
    bodyFont: oneOf(fonts, j.bodyFont ?? legacy, d.bodyFont),
    fontSize: num(j.fontSize, 12, 16, d.fontSize),
    borders: j.borders === "strong" || j.borders === "none" ? j.borders : d.borders,
    sidebarBorders: j.sidebarBorders === "strong" || j.sidebarBorders === "none" ? j.sidebarBorders : d.sidebarBorders,
    reduceMotion: j.reduceMotion === true,
    detailView: j.detailView === "drawer" ? "drawer" : d.detailView,
    sidebarVariant: oneOf(sidebarVariants, j.sidebarVariant, d.sidebarVariant),
    sidebarBackground: oneOf(sidebarBackgrounds, j.sidebarBackground, d.sidebarBackground),
    sidebarWidth: Math.round(num(j.sidebarWidth, 200, 320, d.sidebarWidth)),
  };
}

function load(): Appearance {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return parseAppearance(JSON.parse(raw));
  } catch {
    /* storage unavailable */
  }
  return defaultAppearance;
}

/** Resolves "system" to a concrete theme. */
export function resolveTheme(theme: Theme, look: Look = "classic"): ConcreteTheme {
  if (theme !== "system") return theme;
  const dark = typeof matchMedia !== "undefined" && matchMedia("(prefers-color-scheme: dark)").matches;
  const l = looks.find((x) => x.id === look) ?? looks[0];
  return dark ? l.dark : l.light;
}

/** Appearance after switching to `look`: that look's remembered settings, or its preset the first time. */
export function switchLook(current: Appearance, look: Look): Appearance {
  const saved: Record<string, unknown> = (() => {
    try { return JSON.parse(localStorage.getItem(LOOKS_KEY) || "{}"); } catch { return {}; }
  })();
  saved[current.look] = current;
  try { localStorage.setItem(LOOKS_KEY, JSON.stringify(saved)); } catch { /* not remembered */ }
  const target = looks.find((x) => x.id === look) ?? looks[0];
  const prev = saved[look];
  return prev ? { ...parseAppearance(prev), look } : { ...current, ...target.preset, reduceMotion: current.reduceMotion, detailView: current.detailView, look };
}

/** Fetches a Google font once, only when it is selected. Geist and system stacks are free. */
function ensureFont(id: string) {
  const f = fontById(id);
  if (!("google" in f) || document.querySelector(`link[data-strata-font="${f.id}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=${f.google}&display=swap`;
  link.dataset.strataFont = f.id;
  document.head.appendChild(link);
}

/** Writes appearance to the DOM. Exported so non-React apps can reuse it. */
export function applyAppearance(a: Appearance, root: HTMLElement = document.documentElement) {
  const theme = resolveTheme(a.theme, a.look);
  const dark = isDarkTheme(theme);
  root.classList.toggle("dark", dark);
  root.dataset.theme = theme;
  root.dataset.look = a.look;
  void loadLookStyles(a.look);
  root.dataset.density = a.density;
  root.dataset.borders = a.borders;
  root.dataset.sidebarBorders = a.sidebarBorders;
  root.dataset.motion = a.reduceMotion ? "reduce" : "full";
  root.dataset.sidebar = a.sidebarVariant;
  root.dataset.sidebarBg = a.sidebarBackground;
  root.style.setProperty("--sidebar-width", `${a.sidebarWidth}px`);
  root.style.setProperty("--radius", `${a.radius / 16}rem`);
  root.style.setProperty("--font-scale", String(a.fontSize / 14));
  ensureFont(a.bodyFont);
  ensureFont(a.headingFont);
  root.style.setProperty("--font-family-sans", fontById(a.bodyFont).stack);
  root.style.setProperty("--font-family-heading", fontById(a.headingFont).stack);
  const accent = accentPresets[a.accent] ?? accentPresets[0];
  const brand = dark ? accent.dark : accent.light;
  const isInk = accent.name === "Ink";
  root.style.setProperty("--brand", brand);
  root.style.setProperty("--ring", brand);
  root.style.setProperty("--chart-1", brand);
  // Solid buttons and selected states use `primary`. Ink keeps the theme's own; any other accent takes over, so buttons follow the accent.
  // Text on these fills is not set here: `--brand-foreground` and `--primary-foreground` are derived from the fill in CSS (strata.css).
  if (isInk) root.style.removeProperty("--primary"); else root.style.setProperty("--primary", brand);
}

/** Text on an accent fill: white, or near-black on a light fill. See lib/contrast.ts. */
export const onAccent = onFill;

interface Ctx {
  appearance: Appearance;
  /** The concrete theme after resolving "system". */
  resolved: ConcreteTheme;
  set: (patch: Partial<Appearance>) => void;
  /** Replace the whole appearance (import). */
  replace: (next: Appearance) => void;
  reset: () => void;
  /** Switch the whole look; each look remembers its own settings. */
  setLook: (look: Look) => void;
  customizerOpen: boolean;
  setCustomizerOpen: (open: boolean) => void;
}

const AppearanceContext = React.createContext<Ctx | null>(null);

export function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const [appearance, setAppearance] = React.useState<Appearance>(defaultAppearance);
  const [resolved, setResolved] = React.useState<ConcreteTheme>("paper");
  const [ready, setReady] = React.useState(false);
  const [customizerOpen, setCustomizerOpen] = React.useState(false);

  // Read persisted settings after mount so server and client markup match.
  React.useEffect(() => {
    setAppearance(load());
    setReady(true);
  }, []);

  React.useEffect(() => {
    if (!ready) return;
    applyAppearance(appearance);
    setResolved(resolveTheme(appearance.theme, appearance.look));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appearance));
    } catch {
      /* ignore */
    }
    if (appearance.theme !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      applyAppearance(appearance);
      setResolved(resolveTheme("system", appearance.look));
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [appearance, ready]);

  const value = React.useMemo<Ctx>(
    () => ({
      appearance,
      resolved,
      set: (patch) => setAppearance((p) => ({ ...p, ...patch })),
      replace: setAppearance,
      reset: () => setAppearance((p) => ({ ...defaultAppearance, ...looks.find((l) => l.id === p.look)!.preset, look: p.look })),
      // Fetch the look's stylesheet first, so the switch happens in one step instead of flashing unstyled.
      setLook: (look) => { void loadLookStyles(look).then(() => setAppearance((p) => (p.look === look ? p : switchLook(p, look)))); },
      customizerOpen,
      setCustomizerOpen,
    }),
    [appearance, resolved, customizerOpen],
  );

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export function useAppearance() {
  const ctx = React.useContext(AppearanceContext);
  if (!ctx) throw new Error("useAppearance must be used inside <AppearanceProvider>");
  return ctx;
}
