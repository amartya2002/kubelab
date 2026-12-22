import { Bell, Check, ChevronsUpDown, Menu } from "lucide-react";
import type * as React from "react";
import { cn } from "@ui/lib/utils";
import { UserAvatar } from "@ui/components/user-avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@ui/ui/dropdown-menu";

/** An entry in the account or workspace menu. */
export type MenuItem =
  | { type: "separator" }
  | { type: "label"; label: string }
  | { type?: "item"; id: string; label: React.ReactNode; icon?: React.ReactNode; destructive?: boolean; disabled?: boolean; onSelect: () => void };

function MenuEntries({ items }: { items: MenuItem[] }) {
  return items.map((item, i) =>
    item.type === "separator" ? <DropdownMenuSeparator key={`s${i}`} />
    : item.type === "label" ? <DropdownMenuGroup key={`l${i}`}><DropdownMenuLabel>{item.label}</DropdownMenuLabel></DropdownMenuGroup>
    : <DropdownMenuItem key={item.id} disabled={item.disabled} variant={item.destructive ? "destructive" : "default"} onClick={item.onSelect}>{item.icon}{item.label}</DropdownMenuItem>);
}

/** Application top bar: menu button, left slot (breadcrumb or search), right slot (actions, user). */
export function Topbar({ onMenuClick, left, right, className }: { onMenuClick?: () => void; left?: React.ReactNode; right?: React.ReactNode; className?: string }) {
  return (
    <header className={cn("flex h-[calc(3rem+env(safe-area-inset-top))] shrink-0 items-center gap-3 border-hair-b bg-background px-4 pt-[env(safe-area-inset-top)]", className)}>
      {onMenuClick && (
        <button type="button" aria-label="Open navigation" onClick={onMenuClick} className="-ml-2 grid size-10 place-items-center rounded-md text-muted-foreground hover:bg-accent md:hidden">
          <Menu className="size-4" />
        </button>
      )}
      <div className="min-w-0 flex-1">{left}</div>
      <div className="flex items-center gap-1">{right}</div>
    </header>
  );
}

/** Avatar button opening an account menu. */
export function UserMenu({ name, email, items }: { name: string; email?: string; items: MenuItem[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button type="button" aria-label="Account menu" className="rounded-full focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/25">
            <UserAvatar name={name} size="lg" />
          </button>
        }
      />
      <DropdownMenuContent align="end" className="min-w-44">
        <MenuEntries items={[{ type: "label", label: email ?? name }, ...items]} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export interface Workspace {
  id: string;
  name: string;
  plan?: string;
}

/** Tenant switcher shown at the top of the sidebar. */
export function WorkspaceSwitcher({ workspaces, activeId, onSwitch, footerItems = [] }: { workspaces: Workspace[]; activeId: string; onSwitch: (id: string) => void; footerItems?: MenuItem[] }) {
  const active = workspaces.find((w) => w.id === activeId) ?? workspaces[0];
  const items: MenuItem[] = [
    { type: "label", label: "Workspaces" },
    ...workspaces.map<MenuItem>((w) => ({ id: w.id, label: w.name, icon: w.id === activeId ? <Check /> : <span className="size-3.5" />, onSelect: () => onSwitch(w.id) })),
    ...(footerItems.length ? [{ type: "separator" } as MenuItem, ...footerItems] : []),
  ];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button type="button" className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-accent">
            <UserAvatar name={active.name} size="lg" className="rounded-[7px] after:rounded-[7px] *:rounded-[7px]" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium">{active.name}</span>
              {active.plan && <span className="block truncate text-xs text-faint">{active.plan}</span>}
            </span>
            <ChevronsUpDown className="size-3.5 text-muted-foreground" />
          </button>
        }
      />
      <DropdownMenuContent align="start" className="min-w-56">
        <MenuEntries items={items} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Bell button with an unread dot. Pair with NotificationCenter in a Popover. */
export function BellButton({ unread = 0, ...props }: React.ComponentProps<"button"> & { unread?: number }) {
  return (
    <button type="button" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} className="relative grid size-[30px] place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground" {...props}>
      <Bell className="size-[15px]" />
      {unread > 0 && <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-brand" />}
    </button>
  );
}
