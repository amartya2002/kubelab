import * as React from "react";

export interface AsyncState<T> {
  data: T | undefined;
  error: unknown;
  loading: boolean;
  reload: () => void;
  /** Changes the loaded data in place (optimistic updates). Returns a function that puts back what was there. */
  mutate: (update: (current: T) => T) => () => void;
}

export interface AsyncOptions {
  /**
   * Quietly fetches again when the tab comes back into view after this many milliseconds (background revalidation):
   * the old data stays on screen, no spinner shows, and a failed refresh changes nothing.
   */
  revalidateAfterMs?: number;
}

/**
 * Runs `load` on mount and whenever `deps` change; stale responses never overwrite newer ones. `load` receives a signal
 * that is aborted when its result is no longer wanted (new deps, or the component left), so a request can be cancelled.
 */
export function useAsync<T>(load: (signal: AbortSignal) => Promise<T>, deps: React.DependencyList, options: AsyncOptions = {}): AsyncState<T> {
  const [state, setState] = React.useState<{ data: T | undefined; error: unknown; loading: boolean }>({ data: undefined, error: undefined, loading: true });
  const [version, setVersion] = React.useState(0);
  const reload = React.useCallback(() => setVersion((value) => value + 1), []);
  const loadRef = React.useRef(load);
  loadRef.current = load;
  const loadedAt = React.useRef(Date.now());
  const { revalidateAfterMs } = options;

  React.useEffect(() => {
    let current = true;
    const controller = new AbortController();
    setState((previous) => ({ ...previous, loading: true, error: undefined }));
    load(controller.signal).then(
      (data) => {
        if (!current) return;
        loadedAt.current = Date.now();
        setState({ data, error: undefined, loading: false });
      },
      (error: unknown) => current && setState((previous) => ({ ...previous, error, loading: false })),
    );
    return () => {
      current = false;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);

  React.useEffect(() => {
    if (!revalidateAfterMs) return;
    let controller: AbortController | undefined;
    const onVisible = () => {
      if (document.visibilityState !== "visible" || Date.now() - loadedAt.current < revalidateAfterMs) return;
      controller?.abort();
      controller = new AbortController();
      const mine = controller;
      loadedAt.current = Date.now();
      loadRef.current(mine.signal).then((data) => { if (!mine.signal.aborted) setState((previous) => (previous.loading ? previous : { data, error: undefined, loading: false })); }, () => {});
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      controller?.abort();
    };
  }, [revalidateAfterMs, ...deps, version]);

  const mutate = React.useCallback((update: (current: T) => T) => {
    let before: T | undefined;
    setState((previous) => {
      before = previous.data;
      return previous.data === undefined ? previous : { ...previous, data: update(previous.data) };
    });
    return () => setState((previous) => ({ ...previous, data: before }));
  }, []);

  return { ...state, reload, mutate };
}
