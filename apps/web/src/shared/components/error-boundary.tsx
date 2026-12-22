import * as React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@ui/ui/button";
import { useLocation } from "@ui/lib/router";
import { captureException } from "@/shared/lib/observability";
import { canReloadForStaleChunk, isModuleLoadError, reloadForStaleChunk } from "@/shared/lib/module-load-error";

interface State {
  error: Error | null;
  info: React.ErrorInfo | null;
  /** Last `resetKey` seen, so a change clears the error without a remount. */
  seenResetKey?: string;
}

interface BoundaryProps {
  children: React.ReactNode;
  onReset?: () => void;
  /** Change this to drop a caught error and re-render the children. */
  resetKey?: string;
}

/**
 * Without a boundary one render error unmounts the whole tree and leaves a white page. This one shows the error
 * where the page was, offers a retry, and reloads once when a deploy removed the chunk this tab asked for.
 */
export class ErrorBoundary extends React.Component<BoundaryProps, State> {
  state: State = { error: null, info: null };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  // Clearing here instead of remounting lets a healthy page keep its state across a URL change.
  static getDerivedStateFromProps(props: BoundaryProps, state: State): Partial<State> | null {
    if (state.seenResetKey === props.resetKey) return null;
    return { seenResetKey: props.resetKey, error: null, info: null };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    if (reloadForStaleChunk(error)) return;
    this.setState({ info });
    captureException(error, { source: "boundary", componentStack: info.componentStack ?? undefined });
  }

  reset = () => {
    this.setState({ error: null, info: null });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.error) return this.props.children;
    if (isModuleLoadError(this.state.error) && canReloadForStaleChunk()) return null;
    return <BoundaryFallback error={this.state.error} info={this.state.info} reset={this.reset} />;
  }
}

export function BoundaryFallback({ error, info, reset }: { error: Error; info: Pick<React.ErrorInfo, "componentStack"> | null; reset: () => void }) {
  const reload = isModuleLoadError(error);
  return (
    <div role="alert" className="flex min-h-full flex-col bg-background">
      <div className="flex flex-wrap items-center gap-3 border-b px-5 py-2">
        <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-destructive">Page error</span>
        <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{reload ? "A new version is available." : error.message || "Something broke while showing this page."}</span>
        <div className="ml-auto flex items-center gap-1.5">
          <Button variant="outline" size="sm" onClick={() => window.history.back()}>Back</Button>
          <Button size="sm" onClick={() => (reload ? window.location.reload() : reset())}><RefreshCw />{reload ? "Reload" : "Retry"}</Button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-5 py-6">
        <div className="max-w-3xl">
          <div className="mb-3 flex items-center gap-2"><AlertTriangle className="size-4 shrink-0 text-destructive" /><span className="text-sm font-semibold">{error.name || "Error"}</span></div>
          <p className="mb-4 text-sm leading-relaxed text-muted-foreground">{error.message || "No message provided."}</p>
          {(error.stack || info?.componentStack) && (
            <details className="overflow-hidden rounded-md border bg-muted/40">
              <summary className="cursor-pointer px-3 py-2 text-xs font-medium hover:bg-muted">Details</summary>
              <pre className="overflow-x-auto whitespace-pre-wrap border-t px-3 py-3 font-mono text-[11px] leading-relaxed">{error.stack}{info?.componentStack ? `\n\nComponent stack:${info.componentStack}` : ""}</pre>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}

/** Resets on pathname change, so leaving a broken page recovers by itself. `resetKey`, not `key`: a key would remount the routed page on every URL change and drop its scroll position. */
export function RouteBoundary({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>;
}
