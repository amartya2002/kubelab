import * as React from "react";

/** A deliberately tiny History-API router: patterns like `/w/:tenantId/inbox`, no dependencies. */
export interface Location { pathname: string; search: URLSearchParams }

const listeners = new Set<() => void>();
const read = (): string => window.location.pathname + window.location.search;
let snapshot = typeof window === "undefined" ? "/" : read();

function emit() {
  snapshot = read();
  for (const listener of listeners) listener();
}

/**
 * A guard that can hold a navigation back (unsaved changes). It receives where the person is going, `proceed`, which
 * carries the navigation out later, and where they are leaving from (on the back button the address bar has already
 * changed, so it cannot be read from `window.location`). Return true to take over (the navigation waits for `proceed`),
 * false to let it through.
 */
export type NavigationGuard = (to: string, proceed: () => void, from: string) => boolean;
let guard: NavigationGuard | null = null;

/** Installs the guard (one at a time); returns a function that removes it. */
export function setNavigationGuard(next: NavigationGuard): () => void {
  guard = next;
  return () => { if (guard === next) guard = null; };
}

// Where the page is, as the guard last saw it; the back button needs it to undo a move the guard held.
let current = typeof window === "undefined" ? "/" : read();

if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    const to = read();
    if (to !== current && guard) {
      const back = current;
      // The URL already changed; put it back, then let the guard decide.
      if (guard(to, () => { window.history.pushState(null, "", to); current = to; emit(); }, back)) {
        window.history.pushState(null, "", back);
        return;
      }
    }
    current = to;
    emit();
  });
}

export function navigate(to: string, options: { replace?: boolean } = {}) {
  if (to === read()) return;
  const go = () => {
    if (options.replace) window.history.replaceState(null, "", to);
    else window.history.pushState(null, "", to);
    current = read();
    emit();
  };
  // A redirect (replace) is the app moving the person, not the person leaving; only their own moves are held.
  if (!options.replace && guard?.(to, go, read())) return;
  go();
}

export function useLocation(): Location {
  const current = React.useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => snapshot,
    () => "/",
  );
  return React.useMemo(() => {
    const url = new URL(current, "http://local");
    return { pathname: url.pathname, search: url.searchParams };
  }, [current]);
}

/** Matches `/a/:id/b` against a pathname; returns params or null. */
export function matchPath(pattern: string, pathname: string): Record<string, string> | null {
  const want = pattern.split("/").filter(Boolean);
  const have = pathname.split("/").filter(Boolean);
  if (want.length !== have.length) return null;
  const params: Record<string, string> = {};
  for (const [index, part] of want.entries()) {
    if (part.startsWith(":")) params[part.slice(1)] = decodeURIComponent(have[index]!);
    else if (part !== have[index]) return null;
  }
  return params;
}

export interface Route {
  path: string;
  render: (params: Record<string, string>, location: Location) => React.ReactNode;
}

export function Router({ routes, fallback }: { routes: Route[]; fallback: React.ReactNode }) {
  const location = useLocation();
  for (const route of routes) {
    const params = matchPath(route.path, location.pathname);
    if (params) return <>{route.render(params, location)}</>;
  }
  return <>{fallback}</>;
}

/** Anchor that navigates without a page load (modified clicks keep their browser behaviour). */
export function Link({ to, children, className, ...rest }: { to: string; children: React.ReactNode; className?: string } & Omit<React.ComponentProps<"a">, "href">) {
  return (
    <a
      {...rest}
      href={to}
      className={className}
      onClick={(event) => {
        rest.onClick?.(event);
        if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}
