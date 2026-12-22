import { cn } from "@ui/lib/utils";

export interface SettingsNavItem {
  id: string;
  label: string;
}

/** Horizontal section nav for a settings area (Workspace, Appearance, Account, API, Team). */
export function SettingsNav({ items, activeId, onNavigate, className }: { items: SettingsNavItem[]; activeId: string; onNavigate: (id: string) => void; className?: string }) {
  return (
    <nav data-slot="settings-nav" aria-label="Settings sections" className={cn("flex gap-5 overflow-x-auto border-hair-b", className)}>
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            aria-current={active ? "page" : undefined}
            onClick={() => onNavigate(item.id)}
            className={cn("-mb-px h-10 shrink-0 border-b-2 text-[13px] transition-colors", active ? "border-foreground font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}
          >
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}

/** A titled block of settings. Rows go inside. */
export function SettingsSection({ title, description, actions, className, children }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section data-slot="settings-section" className={cn("flex flex-col gap-3", className)}>
      <div data-slot="settings-section-head" className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        {actions}
      </div>
      <div data-slot="settings-section-body" className="divide-hair overflow-hidden rounded-lg border-hair bg-transparent">{children}</div>
    </section>
  );
}

/** One setting: label and help on the left, control on the right. */
export function SettingsRow({ label, description, htmlFor, children, className }: { label: React.ReactNode; description?: React.ReactNode; htmlFor?: string; children: React.ReactNode; className?: string }) {
  return (
    <div data-slot="settings-row" className={cn("flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3", className)}>
      <div className="min-w-0 max-w-md">
        <label htmlFor={htmlFor} className="text-[13px] font-medium">{label}</label>
        {description && <div className="mt-0.5 text-xs text-muted-foreground">{description}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}

/** Irreversible actions, set apart in destructive color. */
export function DangerZone({ title = "Danger zone", children, className }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section data-slot="danger-zone" className={cn("flex flex-col gap-3", className)}>
      <h2 className="text-sm font-semibold text-destructive">{title}</h2>
      <div className="[&>*+*]:border-hair-t [&>*+*]:border-destructive/20 overflow-hidden rounded-lg border border-destructive/30 bg-destructive/[0.03]">{children}</div>
    </section>
  );
}
