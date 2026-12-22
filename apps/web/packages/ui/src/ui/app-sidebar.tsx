import type * as React from "react";
import { cn } from "@ui/lib/utils";

export interface NavItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
}
export interface NavGroup {
  label?: string;
  items: NavItem[];
}

export function AppSidebar({
  header,
  groups,
  activeId,
  onNavigate,
  footer,
  className,
}: {
  header?: React.ReactNode;
  groups: NavGroup[];
  activeId: string;
  onNavigate: (id: string) => void;
  footer?: React.ReactNode;
  className?: string;
}) {
  return (
    <aside className={cn("flex h-full w-60 shrink-0 flex-col border-hair-r bg-sidebar", className)}>
      {header && <div className="px-3 py-3">{header}</div>}
      <nav className="flex-1 overflow-auto px-2 pb-2 scrollbar-thin" aria-label="Main">
        {groups.map((g, i) => (
          <div key={i} className="mb-3">
            {g.label && (
              <div className="label-caps px-2 pb-1 pt-2">
                {g.label}
              </div>
            )}
            <ul className="flex flex-col gap-px">
              {g.items.map((it) => (
                <li key={it.id}>
                  <button
                    onClick={() => onNavigate(it.id)}
                    aria-current={activeId === it.id ? "page" : undefined}
                    className={cn(
                      "flex h-[calc(1.75rem*var(--density))] w-full items-center gap-2 rounded-md px-2 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground [&_svg]:size-3.5",
                      activeId === it.id && "bg-active font-medium text-foreground hover:bg-active",
                    )}
                  >
                    {it.icon}
                    <span className="flex-1 truncate text-left">{it.label}</span>
                    {it.badge}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      {footer && <div className="border-hair-t p-2">{footer}</div>}
    </aside>
  );
}
