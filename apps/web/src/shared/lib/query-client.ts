import { QueryClient } from "@tanstack/react-query";
import { ApiError, onWrite } from "@/shared/api/client";

/** A refusal (4xx) will not change on a second try; only a dropped connection or a server fault is worth one more go. */
export function shouldRetry(failures: number, error: unknown): boolean {
  if (failures >= 1) return false;
  if (error instanceof DOMException && error.name === "AbortError") return false;
  return !(error instanceof ApiError && error.status >= 400 && error.status < 500);
}

export interface QueryClientOptions { /** Tests turn retries off so a refused read fails at once. */ retry?: boolean }

/**
 * One cache per app mount. Reads stay fresh for 30s (opening a page again is instant, then quietly re-checked), and
 * coming back to the tab re-reads what went stale. Pulse has no push channel, so focus is the freshness signal.
 */
export function createQueryClient({ retry = true }: QueryClientOptions = {}): QueryClient {
  const client = new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, gcTime: 5 * 60_000, refetchOnWindowFocus: true, refetchOnReconnect: "always", retry: retry ? shouldRetry : false },
      mutations: { retry: 0 },
    },
  });
  // Any write may change what a page not on screen would show, so everything kept is stale. Pages on screen are not
  // re-read here (they refresh themselves after their own change); that would double every request.
  onWrite(() => { void client.invalidateQueries({ refetchType: "none" }); });
  return client;
}
