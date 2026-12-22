// @vitest-environment jsdom
import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, Http } from "@/shared/api/client";
import { createQueryClient, shouldRetry } from "./query-client";
import { useRead, type Read } from "./query";

afterEach(cleanup);

function Probe<T>({ name, k, load, onRead }: { name: string; k: string[]; load: () => Promise<T>; onRead?: (read: Read<T>) => void }) {
  const read = useRead(k, load);
  onRead?.(read);
  return <p data-testid={name}>{read.loading ? "loading" : JSON.stringify(read.data ?? null)}</p>;
}
const setup = (ui: React.ReactNode) => {
  const client = createQueryClient({ retry: false });
  render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
  return client;
};

describe("useRead", () => {
  it("two readers of one key share a single request and one answer", async () => {
    const load = vi.fn(async () => ({ n: 1 }));
    setup(<><Probe name="a" k={["x"]} load={load} /><Probe name="b" k={["x"]} load={load} /></>);
    await waitFor(() => expect(screen.getByTestId("a").textContent).toBe('{"n":1}'));
    expect(screen.getByTestId("b").textContent).toBe('{"n":1}');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("keeps the old answer on screen, marked loading, while a changed key loads", async () => {
    let release: (v: string) => void = () => {};
    const { rerender } = render(<QueryClientProvider client={createQueryClient({ retry: false })}><Probe name="p" k={["a"]} load={async () => "first"} /></QueryClientProvider>);
    await waitFor(() => expect(screen.getByTestId("p").textContent).toBe('"first"'));
    const client = createQueryClient({ retry: false });
    rerender(<QueryClientProvider client={client}><Probe name="p" k={["b"]} load={() => new Promise<string>((resolve) => { release = resolve; })} /></QueryClientProvider>);
    expect(screen.getByTestId("p").textContent).toBe("loading");
    await act(async () => release("second"));
    await waitFor(() => expect(screen.getByTestId("p").textContent).toBe('"second"'));
  });

  it("mutate changes every reader at once and the undo puts the old data back", async () => {
    let read!: Read<{ n: number }>;
    setup(<><Probe name="a" k={["m"]} load={async () => ({ n: 1 })} onRead={(r) => { read = r; }} /><Probe name="b" k={["m"]} load={async () => ({ n: 1 })} /></>);
    await waitFor(() => expect(screen.getByTestId("b").textContent).toBe('{"n":1}'));
    let undo!: () => void;
    await act(async () => { undo = read.mutate((c) => ({ n: c.n + 1 })); });
    await waitFor(() => expect(screen.getByTestId("a").textContent).toBe('{"n":2}'));
    expect(screen.getByTestId("b").textContent).toBe('{"n":2}');
    await act(async () => undo());
    await waitFor(() => expect(screen.getByTestId("b").textContent).toBe('{"n":1}'));
  });

  it("surfaces a failed read as an error and reload tries again", async () => {
    let calls = 0;
    let read!: Read<string>;
    setup(<Probe name="e" k={["err"]} load={async () => { if (++calls === 1) throw new ApiError(500, "X", "down"); return "ok"; }} onRead={(r) => { read = r; }} />);
    await waitFor(() => expect(read.error).toBeInstanceOf(ApiError));
    act(() => read.reload());
    await waitFor(() => expect(screen.getByTestId("e").textContent).toBe('"ok"'));
  });
});

describe("query client", () => {
  it("retries a dropped connection once and never a refusal", () => {
    expect(shouldRetry(0, new ApiError(0, "UNAVAILABLE", "offline"))).toBe(true);
    expect(shouldRetry(0, new ApiError(503, "X", "busy"))).toBe(true);
    expect(shouldRetry(1, new ApiError(503, "X", "busy"))).toBe(false);
    expect(shouldRetry(0, new ApiError(403, "FORBIDDEN", "no"))).toBe(false);
    expect(shouldRetry(0, new DOMException("x", "AbortError"))).toBe(false);
  });

  it("any write marks everything kept as stale without re-reading what is on screen", async () => {
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
    const client = createQueryClient({ retry: false });
    client.setQueryData(["w", "t", "team"], { members: [] });
    const stale = () => client.getQueryState(["w", "t", "team"])?.isInvalidated;
    expect(stale()).toBe(false);
    await new Http(fetcher as unknown as typeof fetch).post("/api/x", {});
    expect(stale()).toBe(true);
  });
});
