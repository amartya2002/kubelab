import type * as React from "react";
import {
  accentPresets,
  type Borders,
  type DetailView,
  type Density,
  fonts,
  looks,
  sidebarBackgrounds,
  sidebarVariants,
  themes,
  useAppearance,
} from "@ui/lib/appearance";
import { cn } from "@ui/lib/utils";
import { Button } from "@ui/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@ui/ui/tabs";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue, type SelectOption } from "@ui/ui/select";
import { Switch } from "@ui/ui/switch";

/** Font choices for a Select, grouped by kind. */
export function FontGroups() {
  return (
    <>
      {(["sans", "serif"] as const).map((kind) => (
        <SelectGroup key={kind}>
          <SelectLabel>{kind === "sans" ? "Sans" : "Serif"}</SelectLabel>
          {fonts.filter((f) => f.kind === kind).map((f) => <SelectItem key={f.id} value={f.id}>{f.label}</SelectItem>)}
        </SelectGroup>
      ))}
    </>
  );
}

function Section({ title }: { title: string }) {
  return <div className="label-caps mt-4 border-border pb-1 pt-4 [&:not(:first-child)]:border-t first:mt-0 first:pt-0">{title}</div>;
}

export function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <div className="min-w-0">
        <div className="text-[13px] font-medium">{label}</div>
        {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function Slider({
  value,
  min,
  max,
  onChange,
  label,
  unit = "px",
}: {
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  label: string;
  unit?: string;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="w-9 text-right font-mono text-xs text-muted-foreground tabular">
        {value}
        {unit}
      </span>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-28 accent-[var(--brand)]"
      />
    </div>
  );
}

/** Settings panel. Every control writes to the runtime AppearanceProvider. */
export function AppearanceSettings({ className }: { className?: string }) {
  const { appearance: a, set, reset, setLook } = useAppearance();
  const groups = Array.from(new Set(themes.map((t) => t.group)));
  return (
    <div className={cn(className)}>
      <Section title="Look" />
      <div className="grid grid-cols-2 gap-2 pb-3 pt-1" role="radiogroup" aria-label="Look">
        {looks.map((l) => (
          <button key={l.id} type="button" role="radio" aria-checked={a.look === l.id} onClick={() => setLook(l.id)} className={cn("rounded-lg border p-3 text-left transition-colors hover:bg-accent", a.look === l.id ? "border-brand ring-1 ring-brand" : "border-border")}>
            <div className="text-[13px] font-medium">{l.label}</div>
            <div className="mt-0.5 text-xs text-muted-foreground">{l.hint}</div>
          </button>
        ))}
      </div>

      <Section title="Theme" />
      <Row label="Theme" hint="Surface and text palette.">
<Select items={themes.map((t) => ({ value: t.id, label: t.label }))} value={a.theme} onValueChange={(v) => set({ theme: v as typeof a.theme })}>
          <SelectTrigger aria-label="Theme" className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            {groups.map((g) => (
              <SelectGroup key={g}>
                <SelectLabel>{g}</SelectLabel>
                {themes.filter((t) => t.group === g).map((t) => <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>)}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </Row>
      <Row label="Accent" hint="Focus rings, selection, live indicators.">
        <Select items={accentPresets.map((p, i) => ({ value: String(i), label: p.name }))} value={String(a.accent)} onValueChange={(v) => set({ accent: Number(v!) })}><SelectTrigger aria-label="Accent" className="w-44"><SelectValue /></SelectTrigger><SelectContent>{(item: SelectOption) => <SelectItem key={item.value} value={item.value} disabled={item.disabled}>{item.label}</SelectItem>}</SelectContent></Select>
      </Row>

      <Section title="Typography" />
      <Row label="Heading font" hint="Titles and section headings.">
<Select items={fonts.map((f) => ({ value: f.id, label: f.label }))} value={a.headingFont} onValueChange={(v) => set({ headingFont: v! })}>
          <SelectTrigger aria-label="Heading font" className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent><FontGroups /></SelectContent>
        </Select>
      </Row>
      <Row label="Body font" hint="Interface and prose. Code stays monospace.">
<Select items={fonts.map((f) => ({ value: f.id, label: f.label }))} value={a.bodyFont} onValueChange={(v) => set({ bodyFont: v! })}>
          <SelectTrigger aria-label="Body font" className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent><FontGroups /></SelectContent>
        </Select>
      </Row>
      <Row label="Text size" hint="Base size for interface text.">
        <Slider label="Text size" value={a.fontSize} min={12} max={16} onChange={(fontSize) => set({ fontSize })} />
      </Row>

      <Section title="Layout" />
      <Row label="Density" hint="Row height and padding.">
        <Tabs value={a.density} onValueChange={(density: Density) => set({ density })}><TabsList aria-label="Density"><TabsTrigger value="compact">Compact</TabsTrigger><TabsTrigger value="default">Default</TabsTrigger><TabsTrigger value="comfortable">Comfy</TabsTrigger></TabsList></Tabs>
      </Row>
      <Row label="Corner radius" hint="Controls, panels and menus.">
        <Slider label="Corner radius" value={a.radius} min={0} max={16} onChange={(radius) => set({ radius })} />
      </Row>
      <Row label="Borders" hint="Lines across the app, apart from the sidebar.">
        <Tabs value={a.borders} onValueChange={(borders: Borders) => set({ borders })}><TabsList aria-label="Borders"><TabsTrigger value="hairline">Hairline</TabsTrigger><TabsTrigger value="strong">Strong</TabsTrigger><TabsTrigger value="none">None</TabsTrigger></TabsList></Tabs>
      </Row>

      <Section title="Sidebar" />
      <Row label="Style" hint={sidebarVariants.find((v) => v.id === a.sidebarVariant)?.hint}>
        <Select items={sidebarVariants.map((v) => ({ value: v.id, label: v.label }))} value={a.sidebarVariant} onValueChange={(v) => set({ sidebarVariant: v! as typeof a.sidebarVariant })}><SelectTrigger aria-label="Sidebar style" className="w-44"><SelectValue /></SelectTrigger><SelectContent>{(item: SelectOption) => <SelectItem key={item.value} value={item.value} disabled={item.disabled}>{item.label}</SelectItem>}</SelectContent></Select>
      </Row>
      <Row label="Background" hint="Tone behind the navigation.">
        <Select items={sidebarBackgrounds.map((b) => ({ value: b.id, label: b.label }))} value={a.sidebarBackground} onValueChange={(v) => set({ sidebarBackground: v! as typeof a.sidebarBackground })}><SelectTrigger aria-label="Sidebar background" className="w-44"><SelectValue /></SelectTrigger><SelectContent>{(item: SelectOption) => <SelectItem key={item.value} value={item.value} disabled={item.disabled}>{item.label}</SelectItem>}</SelectContent></Select>
      </Row>
      <Row label="Borders" hint="Lines around the sidebar only.">
        <Tabs value={a.sidebarBorders} onValueChange={(sidebarBorders: Borders) => set({ sidebarBorders })}><TabsList aria-label="Sidebar borders"><TabsTrigger value="hairline">Hairline</TabsTrigger><TabsTrigger value="strong">Strong</TabsTrigger><TabsTrigger value="none">None</TabsTrigger></TabsList></Tabs>
      </Row>
      <Row label="Width" hint="Navigation column.">
        <Slider label="Sidebar width" value={a.sidebarWidth} min={200} max={320} onChange={(sidebarWidth) => set({ sidebarWidth })} />
      </Row>

      <Section title="Details" />
      <Row label="Open records in" hint="Posts, tasks and roadmap items.">
        <Tabs value={a.detailView} onValueChange={(detailView: DetailView) => set({ detailView })}><TabsList aria-label="Open records in"><TabsTrigger value="modal">Modal</TabsTrigger><TabsTrigger value="drawer">Side panel</TabsTrigger></TabsList></Tabs>
      </Row>

      <Section title="Motion" />
      <Row label="Reduce motion" hint="Disable transitions and animated indicators.">
        <Switch aria-label="Reduce motion" checked={a.reduceMotion} onCheckedChange={(reduceMotion) => set({ reduceMotion })} />
      </Row>

      <div className="pt-3">
        <Button variant="ghost" size="sm" onClick={reset}>
          Reset to defaults
        </Button>
      </div>
    </div>
  );
}
