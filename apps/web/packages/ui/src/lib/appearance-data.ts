/** Plain data shared by the React provider and the pre-paint theme script (which vite.config.ts imports, so no JSX here). */

/**
 * Adding a theme: append an entry to `themes` and a `[data-theme="<id>"]` block in
 * styles/strata.css. `dark` decides whether the `.dark` class (and dark accent) applies.
 */
export const themes = [
  { id: "system", label: "System", group: "Adaptive", dark: false, bg: "#fbfaf7", fg: "#1f2119", faint: "#8d9084", line: "#e8e5dc" },
  { id: "white", label: "White", group: "Light", dark: false, bg: "#ffffff", fg: "#111111", faint: "#8a8a8a", line: "#e5e5e5" },
  { id: "paper", label: "Paper", group: "Light", dark: false, bg: "#fbfaf7", fg: "#1f2119", faint: "#8d9084", line: "#e8e5dc" },
  { id: "forest", label: "Forest", group: "Light", dark: false, bg: "#f7f9f5", fg: "#1b211a", faint: "#839080", line: "#dde3d6" },
  { id: "macos-light", label: "macOS Light", group: "Light", dark: false, bg: "#f5f5f7", fg: "#1d1d1f", faint: "#8e8e93", line: "#d2d2d7" },
  { id: "solarized-light", label: "Solarized Light", group: "Light", dark: false, bg: "#fdf6e3", fg: "#073642", faint: "#93a1a1", line: "#eee8d5" },
  { id: "sky", label: "Sky", group: "Light", dark: false, bg: "#ffffff", fg: "#0f172a", faint: "#94a3b8", line: "#e2e8f0" },
  { id: "harbor", label: "Harbor", group: "Light", dark: false, bg: "#f6f8fa", fg: "#1a1f36", faint: "#8792a2", line: "#e3e8ee" },
  { id: "noir-light", label: "Noir Light", group: "Light", dark: false, bg: "#ffffff", fg: "#0a0a0a", faint: "#a1a1a1", line: "#e9e9e7" },
  { id: "graphite", label: "Graphite", group: "Dark", dark: true, bg: "#0e0e0c", fg: "#ecebe5", faint: "#76776e", line: "#252521" },
  { id: "sky-dark", label: "Sky Dark", group: "Dark", dark: true, bg: "#111214", fg: "#f7f8f8", faint: "#6b7078", line: "#26272b" },
  { id: "harbor-dark", label: "Harbor Dark", group: "Dark", dark: true, bg: "#0e1117", fg: "#e6e8ee", faint: "#6e7687", line: "#262b36" },
  { id: "noir", label: "Noir", group: "Dark", dark: true, bg: "#151515", fg: "#fafafa", faint: "#737373", line: "#262626" },
  { id: "midnight", label: "Midnight", group: "Dark", dark: true, bg: "#0b0e14", fg: "#e6e9f0", faint: "#6b7487", line: "#1d2230" },
  { id: "macos-dark", label: "macOS Dark", group: "Dark", dark: true, bg: "#000000", fg: "#f5f5f7", faint: "#6e6e73", line: "#38383a" },
  { id: "darcula", label: "Darcula", group: "Dark", dark: true, bg: "#2b2b2b", fg: "#a9b7c6", faint: "#6b6b6b", line: "#4b4b4b" },
  { id: "nord", label: "Nord", group: "Dark", dark: true, bg: "#2e3440", fg: "#eceff4", faint: "#7b88a1", line: "#434c5e" },
  { id: "dracula", label: "Dracula", group: "Dark", dark: true, bg: "#282a36", fg: "#f8f8f2", faint: "#6272a4", line: "#44475a" },
  { id: "tokyo-night", label: "Tokyo Night", group: "Dark", dark: true, bg: "#1a1b26", fg: "#c0caf5", faint: "#565f89", line: "#2f334d" },
  { id: "gruvbox", label: "Gruvbox Dark", group: "Dark", dark: true, bg: "#282828", fg: "#ebdbb2", faint: "#7c6f64", line: "#504945" },
  { id: "terminal", label: "Terminal", group: "Dark", dark: true, bg: "#303033", fg: "#d4d4d8", faint: "#a1a1aa", line: "#4a4a52" },
] as const;

export const darkThemeIds: string[] = themes.filter((t) => t.dark).map((t) => t.id);

export const accentPresets = [
  { name: "Ember", light: "#ed572b", dark: "#ff6a3d" },
  { name: "Cobalt", light: "#3b6cf0", dark: "#6a93ff" },
  { name: "Jade", light: "#17a673", dark: "#3dbb83" },
  { name: "Violet", light: "#8b5cf6", dark: "#a78bfa" },
  { name: "Rose", light: "#e11d6a", dark: "#fb5c97" },
  { name: "Amber", light: "#c98a12", dark: "#e0a42b" },
  { name: "Ink", light: "#1f2119", dark: "#ecebe5" },
  { name: "Sky", light: "#0284c7", dark: "#38bdf8" },
  { name: "Iris", light: "#4f46e5", dark: "#6366f1" },
  { name: "Blurple", light: "#635bff", dark: "#8a84ff" },
] as const;

/**
 * Interface fonts. Code always uses the single monospace stack in `--font-mono`.
 * `google` is the Google Fonts family spec, fetched only when someone picks the font.
 */
export const fonts = [
  { id: "geist", label: "Geist", kind: "sans", stack: '"Geist", ui-sans-serif, system-ui, sans-serif' },
  { id: "inter", label: "Inter", kind: "sans", stack: '"Inter", ui-sans-serif, system-ui, sans-serif', google: "Inter:wght@400;500;600;700" },
  { id: "plex-sans", label: "IBM Plex Sans", kind: "sans", stack: '"IBM Plex Sans", ui-sans-serif, system-ui, sans-serif', google: "IBM+Plex+Sans:wght@400;500;600" },
  { id: "dm-sans", label: "DM Sans", kind: "sans", stack: '"DM Sans", ui-sans-serif, system-ui, sans-serif', google: "DM+Sans:wght@400;500;600;700" },
  { id: "manrope", label: "Manrope", kind: "sans", stack: '"Manrope", ui-sans-serif, system-ui, sans-serif', google: "Manrope:wght@400;500;600;700" },
  { id: "source-sans", label: "Source Sans 3", kind: "sans", stack: '"Source Sans 3", ui-sans-serif, system-ui, sans-serif', google: "Source+Sans+3:wght@400;500;600;700" },
  { id: "system", label: "System UI", kind: "sans", stack: 'ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif' },
  { id: "newsreader", label: "Newsreader", kind: "serif", stack: '"Newsreader", ui-serif, Georgia, serif', google: "Newsreader:opsz,wght@6..72,400;6..72,500;6..72,600" },
  { id: "source-serif", label: "Source Serif 4", kind: "serif", stack: '"Source Serif 4", ui-serif, Georgia, serif', google: "Source+Serif+4:opsz,wght@8..60,400;8..60,500;8..60,600" },
  { id: "fraunces", label: "Fraunces", kind: "serif", stack: '"Fraunces", ui-serif, Georgia, serif', google: "Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600" },
  { id: "lora", label: "Lora", kind: "serif", stack: '"Lora", ui-serif, Georgia, serif', google: "Lora:wght@400;500;600;700" },
  { id: "playfair", label: "Playfair Display", kind: "serif", stack: '"Playfair Display", ui-serif, Georgia, serif', google: "Playfair+Display:wght@400;500;600;700" },
  { id: "instrument-serif", label: "Instrument Serif", kind: "serif", stack: '"Instrument Serif", ui-serif, Georgia, serif', google: "Instrument+Serif:ital@0;1" },
  { id: "plex-serif", label: "IBM Plex Serif", kind: "serif", stack: '"IBM Plex Serif", ui-serif, Georgia, serif', google: "IBM+Plex+Serif:wght@400;500;600" },
] as const;

/**
 * Looks. A look is a whole feel: structure (the shell's `data-look` hooks in strata.css) plus a starting set of
 * appearance values. Switching looks keeps each look's own tweaks, so going back restores them. The light and dark
 * themes are what "system" resolves to while that look is active.
 */
export const looks = [
  {
    id: "classic",
    label: "Classic",
    hint: "Flat, paper-toned, hairline frame",
    light: "paper",
    dark: "graphite",
    preset: { theme: "system", accent: 0, radius: 6, density: "default", headingFont: "geist", bodyFont: "geist", fontSize: 14, borders: "hairline", sidebarBorders: "hairline", sidebarVariant: "clean", sidebarBackground: "default", sidebarWidth: 232 },
  },
  {
    id: "sky",
    label: "Sky",
    hint: "Soft tinted frame, one rounded white work surface",
    light: "sky",
    dark: "sky-dark",
    preset: { theme: "system", accent: 7, radius: 6, density: "comfortable", headingFont: "inter", bodyFont: "inter", fontSize: 14, borders: "hairline", sidebarBorders: "none", sidebarVariant: "clean", sidebarBackground: "default", sidebarWidth: 240 },
  },
  {
    id: "harbor",
    label: "Harbor",
    hint: "Clean business dashboard: white cards, clear labels",
    light: "harbor",
    dark: "harbor-dark",
    preset: { theme: "system", accent: 9, radius: 8, density: "comfortable", headingFont: "inter", bodyFont: "inter", fontSize: 14, borders: "hairline", sidebarBorders: "hairline", sidebarVariant: "clean", sidebarBackground: "default", sidebarWidth: 248 },
  },
  {
    id: "noir",
    label: "Noir",
    hint: "Near-black, pill buttons, quiet list rows",
    light: "noir-light",
    dark: "noir",
    preset: { theme: "noir", accent: 6, radius: 8, density: "comfortable", headingFont: "inter", bodyFont: "inter", fontSize: 14, borders: "hairline", sidebarBorders: "hairline", sidebarVariant: "clean", sidebarBackground: "default", sidebarWidth: 260 },
  },
] as const;
