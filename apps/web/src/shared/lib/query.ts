import { keepPreviousData, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import * as React from "react";

/** Same shape as `useAsync`, so a page moves over by changing one line. */
export interface Read<T> {
  data: T | undefined;
  error: unknown;
  /** True until the first answer for this key, and while the answer for a changed key is on its way (the old data stays on screen meanwhile). */
  loading: boolean;
  reload: () => void;
  /** Changes the cached data in place (optimistic updates), for every screen reading this key. Returns the undo. */
  mutate: (update: (current: T) => T) => () => void;
}

export interface ReadOptions {
  /** False keeps the read from running (a dialog that is closed, an id not known yet). */
  enabled?: boolean;
  /** Re-reads quietly, in the background, this often while the tab is visible. */
  refetchEveryMs?: number;
  /** How long an answer counts as fresh. Default 30s. */
  staleTimeMs?: number;
}

/**
 * A read kept in the shared cache under `key`: two parts of the app asking for the same key share one request and
 * one answer; reopening a page shows the cached answer at once and re-checks it quietly when it has gone stale.
 */
export function useRead<T>(key: QueryKey, load: (signal: AbortSignal) => Promise<T>, options: ReadOptions = {}): Read<T> {
  const client = useQueryClient();
  const query = useQuery<T>({
    queryKey: key,
    queryFn: ({ signal }) => load(signal),
    enabled: options.enabled ?? true,
    // Only when given: an explicit `undefined` would replace the client's defaults (staleTime back to 0).
    ...(options.refetchEveryMs !== undefined && { refetchInterval: options.refetchEveryMs }),
    ...(options.staleTimeMs !== undefined && { staleTime: options.staleTimeMs }),
    placeholderData: keepPreviousData,
  });
  const keyRef = React.useRef(key);
  keyRef.current = key;
  const { refetch } = query;
  const reload = React.useCallback(() => { void refetch(); }, [refetch]);
  const mutate = React.useCallback((update: (current: T) => T) => patch<T>(client, keyRef.current, update), [client]);
  return { data: query.data, error: query.error, loading: (query.isPending && query.fetchStatus !== "idle") || query.isPlaceholderData, reload, mutate };
}

type Client = ReturnType<typeof useQueryClient>;

/** Writes `update(current)` into the cache and returns the undo: it restores the old value only if nothing newer replaced it, otherwise re-reads. */
export function patch<T>(client: Client, key: QueryKey, update: (current: T) => T): () => void {
  const before = client.getQueryData<T>(key);
  if (before === undefined) return () => {};
  // A read already in flight would land afterwards and wipe the change.
  void client.cancelQueries({ queryKey: key, exact: true });
  const next = update(before);
  client.setQueryData<T>(key, next);
  return () => {
    if (client.getQueryData<T>(key) === next) client.setQueryData<T>(key, before);
    else void client.invalidateQueries({ queryKey: key, exact: true });
  };
}
