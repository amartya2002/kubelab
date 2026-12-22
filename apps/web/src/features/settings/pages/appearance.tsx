import { RotateCcw } from "lucide-react";
import * as React from "react";
import {
  accentPresets,
  type Borders,
  type DetailView,
  type Density,
  fonts,
  isDarkTheme,
  looks,
  resolveTheme,
  sidebarBackgrounds,
  sidebarVariants,
  themes,
  useAppearance,
} from "@ui/lib/appearance";
import { cn } from "@ui/lib/utils";
import { ImportExport } from "@ui/components/customizer";
import { FontGroups, Slider } from "@ui/ui/appearance-settings";
import { Button } from "@ui/ui/button";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui/ui/select";
import { Switch } from "@ui/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@ui/ui/tabs";

/**
 * Settings → Appearance. Controls on the left, a mock workspace on the right that redraws as you change them.
 * The mock sits in its own `.theme-preview` scope with the chosen theme, accent, fonts and radius set on it, so it
 * shows exactly the colour pairs (fills and their text) the real app will use.
 */
export function AppearancePage() {
  const { appearance: a, set, setLook, reset } = useAppearance();
  const resolved = resolveTheme(a.theme, a.look);
  const dark = isDarkTheme(resolved);
  const groups = Array.from(new Set(themes.map((t) => t.group)));

  return (
    <PageContainer className="max-w-[1480px]">
      <PageHeader
        eyebrow="Personalization"
        title="Customize appearance"
        description="Make your workspace feel like yours. Changes are saved automatically on this device."
        actions={<Button variant="outline" onClick={reset}><RotateCcw /> Reset</Button>}
      />
      <div className="@container">
      <div className="grid items-start gap-6 @[60rem]:grid-cols-[minmax(0,1fr)_22rem] @[60rem]:gap-10">
        <div className="order-2 flex min-w-0 flex-col gap-8 @[60rem]:order-1">
          <Block title="Interface style" hint="Choose your look">
            <div role="radiogroup" aria-label="Interface style" className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2">
              {looks.map((l) => (
                <Choice key={l.id} checked={a.look === l.id} onClick={() => setLook(l.id)} label={l.label} title={l.hint} className="p-1.5">
                  <LookThumb look={l.id} />
                </Choice>
              ))}
            </div>
          </Block>

          <Block title="Color theme" hint={`${themes.length} palettes`}>
            <div role="radiogroup" aria-label="Color theme" className="flex flex-col gap-4">
              {groups.map((group) => (
                <div key={group}>
                  <div className="label-caps mb-2">{group}</div>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-1.5">
                    {themes.filter((t) => t.group === group).map((t) => (
                      <Choice key={t.id} checked={a.theme === t.id} onClick={() => set({ theme: t.id })} label={t.label} className="px-1 py-1.5">
                        <span aria-hidden className="size-6 rounded-full border" style={{ background: t.bg, borderColor: t.line, boxShadow: `inset 0 0 0 3px ${t.bg}, inset 0 0 0 6px ${t.fg}1f` }} />
                      </Choice>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Block>

          <Block title="Accent & typography" hint="Fine-tune details">
            <Field label="Accent color" hint="Buttons, selection and active states.">
              <div role="radiogroup" aria-label="Accent color" className="flex max-w-[15rem] flex-wrap justify-end gap-2">
                {accentPresets.map((p, i) => {
                  const color = dark ? p.dark : p.light;
                  return (
                    <button
                      key={p.name}
                      type="button"
                      role="radio"
                      aria-checked={a.accent === i}
                      aria-label={p.name}
                      title={p.name}
                      onClick={() => set({ accent: i })}
                      className={cn("size-7 rounded-full border-2 border-transparent outline-offset-2 transition-shadow focus-visible:outline-2", a.accent === i && "ring-2 ring-offset-2 ring-offset-background")}
                      style={{ background: color, ["--tw-ring-color" as string]: color }}
                    />
                  );
                })}
              </div>
            </Field>
            <Field label="Heading font" hint="Titles and section headings.">
              <Select items={fonts.map((f) => ({ value: f.id, label: f.label }))} value={a.headingFont} onValueChange={(v) => set({ headingFont: v! })}>
                <SelectTrigger aria-label="Heading font" className="w-full sm:w-48"><SelectValue /></SelectTrigger>
                <SelectContent><FontGroups /></SelectContent>
              </Select>
            </Field>
            <Field label="Body font" hint="Interface labels and content.">
              <Select items={fonts.map((f) => ({ value: f.id, label: f.label }))} value={a.bodyFont} onValueChange={(v) => set({ bodyFont: v! })}>
                <SelectTrigger aria-label="Body font" className="w-full sm:w-48"><SelectValue /></SelectTrigger>
                <SelectContent><FontGroups /></SelectContent>
              </Select>
            </Field>
            <Field label="Text size" hint="Scale interface text to your comfort.">
              <Slider label="Text size" value={a.fontSize} min={12} max={16} onChange={(fontSize) => set({ fontSize })} />
            </Field>
          </Block>

          <Block title="Layout preferences" hint="Spacing & shape">
            <Field label="Density" hint="How much space content uses.">
              <Tabs value={a.density} onValueChange={(density: Density) => set({ density })}>
                <TabsList aria-label="Density"><TabsTrigger value="compact">Compact</TabsTrigger><TabsTrigger value="default">Default</TabsTrigger><TabsTrigger value="comfortable">Comfy</TabsTrigger></TabsList>
              </Tabs>
            </Field>
            <Field label="Corner radius" hint="Roundness of panels and controls.">
              <Slider label="Corner radius" value={a.radius} min={0} max={16} onChange={(radius) => set({ radius })} />
            </Field>
            <Field label="Borders" hint="Lines across the app, apart from the sidebar.">
              <Tabs value={a.borders} onValueChange={(borders: Borders) => set({ borders })}>
                <TabsList aria-label="Borders"><TabsTrigger value="hairline">Hairline</TabsTrigger><TabsTrigger value="strong">Strong</TabsTrigger><TabsTrigger value="none">None</TabsTrigger></TabsList>
              </Tabs>
            </Field>
            <Field label="Open records in" hint="Posts, tasks and roadmap items.">
              <Tabs value={a.detailView} onValueChange={(detailView: DetailView) => set({ detailView })}>
                <TabsList aria-label="Open records in"><TabsTrigger value="modal">Modal</TabsTrigger><TabsTrigger value="drawer">Side panel</TabsTrigger></TabsList>
              </Tabs>
            </Field>
            <Field label="Reduce motion" hint="Disable transitions and animated indicators.">
              <Switch aria-label="Reduce motion" checked={a.reduceMotion} onCheckedChange={(reduceMotion) => set({ reduceMotion })} />
            </Field>
          </Block>

          <Block title="Sidebar" hint="Navigation column">
            <Field label="Style" hint={sidebarVariants.find((v) => v.id === a.sidebarVariant)?.hint}>
              <Select items={sidebarVariants.map((v) => ({ value: v.id, label: v.label }))} value={a.sidebarVariant} onValueChange={(v) => set({ sidebarVariant: v! as typeof a.sidebarVariant })}>
                <SelectTrigger aria-label="Sidebar style" className="w-full sm:w-48"><SelectValue /></SelectTrigger>
                <SelectContent>{sidebarVariants.map((v) => <SelectItem key={v.id} value={v.id}>{v.label}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Background" hint="Tone behind the navigation.">
              <Select items={sidebarBackgrounds.map((b) => ({ value: b.id, label: b.label }))} value={a.sidebarBackground} onValueChange={(v) => set({ sidebarBackground: v! as typeof a.sidebarBackground })}>
                <SelectTrigger aria-label="Sidebar background" className="w-full sm:w-48"><SelectValue /></SelectTrigger>
                <SelectContent>{sidebarBackgrounds.map((b) => <SelectItem key={b.id} value={b.id}>{b.label}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Borders" hint="Lines around the sidebar only.">
              <Tabs value={a.sidebarBorders} onValueChange={(sidebarBorders: Borders) => set({ sidebarBorders })}>
                <TabsList aria-label="Sidebar borders"><TabsTrigger value="hairline">Hairline</TabsTrigger><TabsTrigger value="strong">Strong</TabsTrigger><TabsTrigger value="none">None</TabsTrigger></TabsList>
              </Tabs>
            </Field>
            <Field label="Width" hint="Navigation column.">
              <Slider label="Sidebar width" value={a.sidebarWidth} min={200} max={320} onChange={(sidebarWidth) => set({ sidebarWidth })} />
            </Field>
          </Block>

          <Block title="Share or back up" hint="Import & export">
            <ImportExport />
          </Block>
        </div>

        <aside aria-label="Live preview" className="order-1 min-w-0 @[60rem]:sticky @[60rem]:top-6 @[60rem]:order-2">
          <div className="label-caps">Instant feedback</div>
          <h2 className="mb-2 text-sm font-semibold">Live preview</h2>
          <div className="@container mx-auto w-full max-w-[26rem] @[60rem]:max-w-none"><Preview /></div>
          <p className="mt-2 hidden text-center text-xs text-muted-foreground @[60rem]:block">Try a different style or theme to see your workspace change.</p>
        </aside>
      </div>
      </div>
    </PageContainer>
  );
}

/** A label and hint with its control: side by side from `sm`, stacked on a phone so nothing overflows. */
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <div className="text-[13px] font-medium">{label}</div>
        {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
      </div>
      <div className="min-w-0 sm:shrink-0 [&_[data-slot=select-trigger]]:w-full sm:[&_[data-slot=select-trigger]]:w-48">{children}</div>
    </div>
  );
}

function Block({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-border pt-6 first:border-t-0 first:pt-0">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </div>
      <div className="divide-y divide-border [&>*]:py-3.5 first:[&>*]:pt-0">{children}</div>
    </section>
  );
}

/** A selectable card: a picture (or swatch) over a label, ringed in the accent when chosen. */
function Choice({ checked, onClick, label, title, className, children }: { checked: boolean; onClick: () => void; label: string; title?: string; className?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      title={title}
      onClick={onClick}
      className={cn("flex flex-col items-center gap-1 rounded-lg border bg-card text-[11px] transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2", checked ? "border-brand ring-2 ring-brand/30" : "border-border", className)}
    >
      {children}
      <span className={cn("max-w-full truncate px-1", checked ? "font-semibold text-foreground" : "text-muted-foreground")}>{label}</span>
    </button>
  );
}

/** A tiny drawing of each look's structure: where the sidebar, header and work surface sit. */
function LookThumb({ look }: { look: string }) {
  const s = {
    classic: { frame: "#f6f4ee", side: "#e3e0d6", card: "#ffffff", radius: 3, shadow: "none", bar: "#d4d1c6" },
    sky: { frame: "#eaf1fb", side: "#d3e1f5", card: "#ffffff", radius: 8, shadow: "0 1px 3px rgb(15 23 42 / .12)", bar: "#b9cdea" },
    harbor: { frame: "#eef1f5", side: "#dfe4ec", card: "#ffffff", radius: 5, shadow: "0 1px 2px rgb(26 31 54 / .18)", bar: "#c7cfdc" },
    noir: { frame: "#161616", side: "#232323", card: "#1d1d1d", radius: 6, shadow: "none", bar: "#363636" },
  }[look] ?? { frame: "#f6f4ee", side: "#e3e0d6", card: "#fff", radius: 3, shadow: "none", bar: "#d4d1c6" };
  return (
    <span aria-hidden className="flex h-11 w-full gap-1 rounded-md p-1" style={{ background: s.frame }}>
      <span className="w-1/5 rounded-sm" style={{ background: s.side }} />
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="h-1.5 w-1/2 rounded-full" style={{ background: s.bar }} />
        <span className="flex-1" style={{ background: s.card, borderRadius: s.radius, boxShadow: s.shadow }} />
      </span>
    </span>
  );
}

/** The mock workspace. Everything inside uses the design tokens, so it reflects the choices exactly. */
function Preview() {
  const { appearance: a } = useAppearance();
  const theme = resolveTheme(a.theme, a.look);
  const dark = isDarkTheme(theme);
  const accent = accentPresets[a.accent] ?? accentPresets[0];
  const brand = dark ? accent.dark : accent.light;
  const font = (id: string) => (fonts.find((f) => f.id === id) ?? fonts[0]).stack;
  const pad = a.density === "compact" ? "p-2" : a.density === "comfortable" ? "p-3.5" : "p-2.5";
  const gap = a.density === "compact" ? "gap-1.5" : a.density === "comfortable" ? "gap-3" : "gap-2";
  const line = a.borders === "none" ? "transparent" : a.borders === "strong" ? "var(--line-strong)" : "var(--border)";
  const sideLine = a.sidebarBorders === "none" ? "transparent" : a.sidebarBorders === "strong" ? "var(--line-strong)" : "var(--border)";
  const contrast = a.sidebarBackground === "contrast";
  const floating = a.sidebarVariant === "floating";
  const style = {
    ["--brand" as string]: brand,
    ["--ring" as string]: brand,
    ...(accent.name === "Ink" ? {} : { ["--primary" as string]: brand }),
    ["--radius" as string]: `${a.radius / 16}rem`,
    ["--font-family-sans" as string]: font(a.bodyFont),
    ["--font-family-heading" as string]: font(a.headingFont),
    ["--pv-line" as string]: line,
    fontFamily: font(a.bodyFont),
    fontSize: `${Math.max(10, a.fontSize - 3)}px`,
  } as React.CSSProperties;
  const nav = ["Overview", "Analytics", "Projects", "Activity", "Settings"];
  const bars = [38, 62, 46, 80, 54, 96];
  const heading = { fontFamily: font(a.headingFont) };

  /** One sidebar row in the chosen style. */
  const item = (label: string, active: boolean) => {
    const base = "px-2 py-1 text-[1em] transition-colors";
    const tone = contrast ? "text-primary-foreground/75" : "text-muted-foreground";
    switch (a.sidebarVariant) {
      case "rail":
        return <div key={label} className={cn(base, "relative rounded-[var(--radius)]", active ? "font-medium" : tone)} style={active ? { color: contrast ? undefined : brand, background: "color-mix(in oklab, var(--brand) 10%, transparent)", boxShadow: `inset 2px 0 0 ${brand}` } : undefined}>{label}</div>;
      case "pills":
        return <div key={label} className={cn(base, "rounded-full px-3", active ? "bg-brand font-medium text-brand-foreground" : tone)}>{label}</div>;
      case "cards":
        return <div key={label} className={cn(base, "rounded-[var(--radius)] border", active ? "bg-card font-medium text-foreground" : cn("border-transparent", tone))} style={active ? { borderColor: "var(--pv-line)" } : undefined}>{label}</div>;
      case "minimal":
        return <div key={label} className={cn(base, "px-1", active ? "font-semibold" : tone)} style={active ? { color: contrast ? undefined : brand } : undefined}>{label}</div>;
      default:
        return <div key={label} className={cn(base, "rounded-[var(--radius)]", active ? "font-medium" : tone)} style={active ? { color: contrast ? undefined : brand, background: contrast ? "color-mix(in oklab, currentColor 14%, transparent)" : "color-mix(in oklab, var(--brand) 14%, transparent)" } : undefined}>{label}</div>;
    }
  };

  return (
    <div data-theme={theme} style={style} className={cn("theme-preview overflow-hidden rounded-[calc(var(--radius)+6px)] border bg-background text-foreground shadow-lg", dark && "dark")} aria-label={`Preview in ${theme}`}>
      <div className="flex min-h-[15rem]" style={{ borderColor: "var(--pv-line)" }}>
        <div
          className={cn("hidden shrink-0 flex-col gap-0.5 p-2 @[20rem]:flex", floating ? "m-1.5 rounded-[var(--radius)] border bg-card shadow-md" : "border-r", !floating && (contrast ? "bg-primary text-primary-foreground" : a.sidebarBackground === "soft" ? "bg-sunken" : "bg-background"))}
          style={{ width: `${Math.round(a.sidebarWidth * 0.42)}px`, borderColor: sideLine }}
        >
          <div className="px-1.5 pb-2 pt-0.5 text-[1.1em] font-bold tracking-tight" style={heading}>north<span style={{ color: contrast ? undefined : brand }}>star.</span></div>
          {nav.map((label, i) => item(label, i === 0))}
        </div>
        <div className={cn("flex min-w-0 flex-1 flex-col", pad, gap)}>
          <div>
            <div className="text-[1.45em] font-semibold leading-tight tracking-tight" style={heading}>Overview</div>
            <div className="text-[0.85em] text-muted-foreground">Here's what's happening today.</div>
          </div>
          <div className={cn("grid grid-cols-2", gap)}>
            {[["Revenue", "$24.8k", "↗ 12.8%"], ["Active users", "1,284", "↗ 8.2%"]].map(([label, value, delta]) => (
              <div key={label} className="rounded-[var(--radius)] border bg-card p-2" style={{ borderColor: "var(--pv-line)" }}>
                <div className="text-[0.85em] text-muted-foreground">{label}</div>
                <div className="text-[1.3em] font-semibold leading-tight tabular-nums" style={heading}>{value}</div>
                <div className="text-[0.85em] text-success">{delta}</div>
              </div>
            ))}
          </div>
          <div className="rounded-[var(--radius)] border bg-card p-2" style={{ borderColor: "var(--pv-line)" }}>
            <div className="font-semibold">Performance</div>
            <div className="mt-1.5 flex h-12 items-end gap-1.5">
              {bars.map((h, i) => <div key={i} className="flex-1 rounded-t-[calc(var(--radius)/2)]" style={{ height: `${h}%`, background: i % 2 === 1 || i === 5 ? brand : "color-mix(in oklab, var(--brand) 28%, var(--muted))" }} />)}
            </div>
          </div>
          <div className="rounded-[var(--radius)] border bg-card p-2" style={{ borderColor: "var(--pv-line)" }}>
            {[["Website redesign", "Planned", "bg-warning text-warning-foreground"], ["Marketing campaign", "Under review", "bg-info text-info-foreground"], ["Mobile app", "Shipped", "bg-success text-success-foreground"]].map(([title, status, tone]) => (
              <div key={title} className="flex items-center justify-between gap-2 border-t py-1 first:border-t-0 first:pt-0" style={{ borderColor: "var(--pv-line)" }}>
                <span className="truncate">{title}</span>
                <span className={cn("shrink-0 rounded-full px-1.5 py-px text-[0.85em] font-medium", tone)}>{status}</span>
              </div>
            ))}
            <div className="mt-1.5 flex flex-wrap gap-1.5 border-t pt-2" style={{ borderColor: "var(--pv-line)" }}>
              <span className="rounded-[var(--radius)] bg-brand px-2 py-0.5 font-medium text-brand-foreground">Accent</span>
              <span className="rounded-[var(--radius)] bg-primary px-2 py-0.5 font-medium text-primary-foreground">Primary</span>
              <span className="rounded-[var(--radius)] border bg-background px-2 py-0.5" style={{ borderColor: "var(--pv-line)" }}>Secondary</span>
              <span className="rounded-[var(--radius)] bg-destructive px-2 py-0.5 font-medium text-destructive-foreground">Delete</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
