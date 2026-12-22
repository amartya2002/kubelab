import { Activity, ChevronRight, Menu, PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import * as React from "react";
import { CommandPalette, type CommandItem } from "../ui/command-palette";
import type { NavGroup } from "../ui/app-sidebar";
import { Kbd } from "../ui/kbd";
import { AnimatedSelectionList } from "@ui/lib/animated-selection";

/**
 * Top bar (brand, command palette, theme, account) over a sidebar and the page. The sidebar carries the hooks
 * Entropy's customizer styles (`sb-aside`, `sb-panel`, `sb-item`, `data-status`), so Sidebar style, Background,
 * Borders and Width apply here exactly as in Entropy.
 */
export function AdminShell({ brand = { name: "Pulse", href: "/" }, collapseKey = "pulse.sidebar.collapsed", paletteHint = "Jump to a page…", sidebarHeader, groups, activeId, onNavigate, onPrefetch, sidebarFooter, commands, onPaletteQuery, right, crumbs, panel, children }: { brand?: { name: string; href?: string; mark?: React.ReactNode }; collapseKey?: string; paletteHint?: string; sidebarHeader: React.ReactNode; groups: NavGroup[]; activeId: string; onNavigate: (id: string) => void; /** Called when an entry is hovered or focused, so the page behind it can start loading before the click. */ onPrefetch?: (id: string) => void; sidebarFooter: React.ReactNode; commands: CommandItem[]; /** Called as the person types in the palette, so results can be searched on the server. */ onPaletteQuery?: (query: string) => void; right: React.ReactNode; /** Where you are, shown after the brand in the Sky look. */ crumbs?: string[]; /** A docked panel on the right of the page, such as a chat that stays open while you navigate. */ panel?: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const [palette, setPalette] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(() => {
    try { return window.localStorage.getItem(collapseKey) === "1"; } catch { return false; }
  });
  const toggle = () => setCollapsed((c) => {
    try { window.localStorage.setItem(collapseKey, c ? "0" : "1"); } catch { /* not remembered */ }
    return !c;
  });
  const brandAfter = (brand as { after?: React.ReactNode }).after;
  const renderSidebar = (thin: boolean) => (
    <div className="sb-panel flex h-full flex-col overflow-hidden">
      {!thin && <div className="sb-head px-3 py-3">{sidebarHeader}</div>}
      <nav className={`flex-1 overflow-auto pb-2 scrollbar-thin ${thin ? "px-1.5 pt-2" : "px-2"}`} aria-label="Main">
        {groups.map((g, i) => (
          <div key={i} className={thin ? "mb-2 border-b border-border/60 pb-2 last:border-0" : "mb-3"}>
            {g.label && !thin && <div className="label-caps px-2 pb-1 pt-2">{g.label}</div>}
            <AnimatedSelectionList active={activeId} className="text-[13px]">
              <ul className="flex flex-col gap-px">
              {g.items.map((it) => (
                <li key={it.id}>
                  <button type="button" onClick={() => { onNavigate(it.id); setOpen(false); }} onPointerEnter={() => onPrefetch?.(it.id)} onFocus={() => onPrefetch?.(it.id)} data-status={activeId === it.id ? "active" : undefined} data-selection-item="" data-active={activeId === it.id ? "true" : "false"} aria-current={activeId === it.id ? "page" : undefined} title={thin ? it.label : undefined} aria-label={it.label} data-tour={it.id} data-thin={thin ? "" : undefined} className={`sb-item relative w-full text-left [&_svg]:size-3.5 ${thin ? "justify-center" : "justify-start"}`}>
                    {it.icon}
                    {!thin && <span className="flex-1 truncate">{it.label}</span>}
                    {thin ? it.badge && <span className="absolute right-1 top-1 size-1.5 rounded-full bg-brand" /> : it.badge}
                  </button>
                </li>
              ))}
              </ul>
            </AnimatedSelectionList>
          </div>
        ))}
      </nav>
      <div className={`border-hair-t p-2 ${thin ? "flex justify-center" : "flex items-center gap-1"}`}>
        {!thin && <div className="min-w-0 flex-1">{sidebarFooter}</div>}
        <button type="button" onClick={toggle} title={thin ? "Expand sidebar" : "Collapse sidebar"} aria-label={thin ? "Expand sidebar" : "Collapse sidebar"} className="hidden size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground md:grid">{thin ? <PanelLeftOpen className="size-3.5" /> : <PanelLeftClose className="size-3.5" />}</button>
      </div>
    </div>
  );
  const sidebar = renderSidebar(false);
  return (
    <div className="shell-root flex h-full min-h-[480px] w-full flex-col overflow-hidden bg-background">
      <header className="shell-header flex h-12 shrink-0 items-center gap-3 border-hair-b bg-background px-4">
        <button type="button" aria-label="Open navigation" onClick={() => setOpen(true)} className="-ml-1 grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-accent md:hidden"><Menu className="size-4" /></button>
        <a href={brand.href ?? "/"} className="flex items-center gap-2 text-sm font-semibold tracking-tight"><span className="grid size-6 place-items-center rounded-[6px] bg-[#ed572b] text-[#ffffff]">{brand.mark ?? <Activity className="size-3.5" />}</span>{brand.name}</a>{brandAfter}
        {crumbs && crumbs.length > 0 && <nav aria-label="Breadcrumb" className="sky-only-flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground max-sm:hidden">{crumbs.map((c, i) => <React.Fragment key={`${c}-${i}`}><ChevronRight className="size-3.5 shrink-0 opacity-50" /><span className={i === crumbs.length - 1 ? "truncate font-medium text-foreground" : "truncate"}>{c}</span></React.Fragment>)}</nav>}
        <div className="flex-1" />
        <button type="button" data-tour="search" onClick={() => setPalette(true)} aria-label="Search and commands" className="flex h-8 w-56 items-center gap-2 rounded-md border-hair bg-sunken px-2.5 text-[13px] text-muted-foreground hover:text-foreground max-sm:hidden"><Search className="size-3.5" /><span className="flex-1 text-left">Search…</span><Kbd>⌘K</Kbd></button>
        <button type="button" onClick={() => setPalette(true)} aria-label="Search and commands" className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-accent sm:hidden"><Search className="size-4" /></button>
        <div className="flex items-center gap-1">{right}</div>
      </header>
      <CommandPalette items={commands} open={palette} onOpenChange={(o) => { setPalette(o); if (!o) onPaletteQuery?.(""); }} placeholder={paletteHint} onQueryChange={onPaletteQuery} />
      <div className="flex min-h-0 flex-1">
        <aside data-tour-nav className="sb-aside relative hidden shrink-0 border-hair-r md:block" style={{ width: collapsed ? 52 : "var(--sidebar-width, 232px)", transition: "width 150ms ease" }}>{collapsed ? renderSidebar(true) : sidebar}</aside>
        {open && (
          <div className="fixed inset-0 z-50 md:hidden">
            <button type="button" aria-label="Close navigation" className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
            <aside className="sb-aside absolute inset-y-0 left-0 w-64 border-hair-r bg-background">{sidebar}</aside>
          </div>
        )}
        <main className="shell-panel min-h-0 min-w-0 flex-1 overflow-y-auto">{children}</main>
        {panel}
      </div>
    </div>
  );
}
