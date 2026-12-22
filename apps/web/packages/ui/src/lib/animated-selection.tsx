import * as React from "react";
import { cn } from "@ui/lib/utils";
import { indicatorMotion, useIndicator, type IndicatorBox } from "@ui/lib/use-indicator";

export function AnimatedSelectionIndicator({ box, ready, visible = true, className }: { box: IndicatorBox | null; ready: boolean; visible?: boolean; className?: string }) {
  if (!box) return null;
  return <span aria-hidden className={cn("selection-indicator pointer-events-none absolute z-0 rounded-md bg-active", indicatorMotion, className)} style={{ width: box.w, height: box.h, transform: `translate3d(${box.x}px, ${box.y}px, 0)`, opacity: ready && visible ? 1 : 0 }} />;
}

export function useHoverIndicator<T extends HTMLElement>(rootRef: React.RefObject<T | null>) {
  const [hovered, setHovered] = React.useState<HTMLElement | null>(null);
  const hoveredRef = React.useRef<HTMLElement | null>(null);
  const hover = useIndicator<T>("[data-selection-item][data-hovered='true']", hovered, rootRef, true);
  const onPointerOver = React.useCallback((event: React.PointerEvent<T>) => {
    const item = (event.target as HTMLElement).closest<HTMLElement>("[data-selection-item]");
    if (!item || !rootRef.current?.contains(item) || item === hoveredRef.current) return;
    hoveredRef.current?.removeAttribute("data-hovered");
    item.setAttribute("data-hovered", "true");
    hoveredRef.current = item;
    setHovered(item);
  }, [rootRef]);
  const onPointerLeave = React.useCallback(() => {
    hoveredRef.current?.removeAttribute("data-hovered");
    hoveredRef.current = null;
    setHovered(null);
  }, []);
  return { ...hover, onPointerOver, onPointerLeave, hovered: hovered !== null };
}

/** A semantic list with one shared highlight that travels between active descendants. */
export function AnimatedSelectionList({ active, selector = "[data-selection-item][data-active='true']", className, children, ...props }: { active: unknown; selector?: string; className?: string; children: React.ReactNode } & React.ComponentPropsWithoutRef<"div">) {
  const rootRef = React.useRef<HTMLDivElement>(null);
  const hover = useHoverIndicator(rootRef);
  return <div ref={rootRef} onPointerOver={hover.onPointerOver} onPointerLeave={hover.onPointerLeave} data-active-selection={active == null ? undefined : ""} className={cn("relative [&_[data-selection-item][data-active=true]]:bg-active", className)} {...props}><AnimatedSelectionIndicator box={hover.box} ready={hover.ready} visible={hover.hovered} className="bg-accent/75" /><div className="relative z-10">{children}</div></div>;
}
