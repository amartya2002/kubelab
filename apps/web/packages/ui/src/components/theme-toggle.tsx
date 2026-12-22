import { Check, Monitor, Moon, SlidersHorizontal, Sun } from "lucide-react";

import { Button } from "@ui/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger } from "@ui/ui/dropdown-menu";
import { isDarkTheme, useAppearance, type Theme } from "@ui/lib/appearance";

const quick: { id: Theme; label: string; icon: typeof Sun }[] = [
  { id: "white", label: "White", icon: Sun },
  { id: "graphite", label: "Graphite", icon: Moon },
  { id: "system", label: "Auto", icon: Monitor },
];

/**
 * Quick theme switch: White, Graphite or Auto, and a link to everything else. `onMore` opens the full Appearance page;
 * without it the link opens the customizer drawer.
 */
export function ThemeToggle({ onMore }: { onMore?: () => void }) {
  const { appearance, resolved, set, setCustomizerOpen } = useAppearance();
  const dark = isDarkTheme(resolved);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button data-tour="appearance" variant="ghost" size="icon-sm" aria-label="Theme and appearance" className="text-muted-foreground">
            <span suppressHydrationWarning>{dark ? <Moon /> : <Sun />}</span>
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-52">
        {quick.map(({ id, label, icon: Icon }) => (
          <DropdownMenuItem key={id} onClick={() => set({ theme: id })}>
            <Icon />
            {label}
            {appearance.theme === id && <DropdownMenuShortcut><Check className="size-3.5" /></DropdownMenuShortcut>}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => (onMore ? onMore() : setCustomizerOpen(true))}>
          <SlidersHorizontal />
          More customization…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
