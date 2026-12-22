// @vitest-environment jsdom
import { act, cleanup, renderHook, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Button } from "@ui/ui/button";
import { useAsync } from "@ui/lib/use-async";
import { useAction } from "./ui";

afterEach(cleanup);

/** A promise the test settles by hand, to hold actions in flight. */
function gate<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

describe("useAction loading state", () => {
  it("tracks every key on its own, so one action never shows another's loader", async () => {
    const { result } = renderHook(() => useAction());
    const test = gate();
    const create = gate();
    let first!: Promise<boolean>;
    let second!: Promise<boolean>;
    act(() => { first = result.current.run(() => test.promise, undefined, "test:1"); });
    expect(result.current.isBusy("test:1")).toBe(true);
    expect(result.current.isBusy("create")).toBe(false);
    expect(result.current.isBusy("test:2")).toBe(false);
    act(() => { second = result.current.run(() => create.promise, undefined, "create"); });
    expect(result.current.isBusy("create")).toBe(true);
    await act(async () => { test.resolve(); await first; });
    // The first finishing must not clear the second.
    expect(result.current.isBusy("test:1")).toBe(false);
    expect(result.current.isBusy("create")).toBe(true);
    await act(async () => { create.resolve(); await second; });
    expect(result.current.busy).toBe(false);
  });

  it("ignores a second run of the same key while the first is in flight", async () => {
    const { result } = renderHook(() => useAction());
    const slow = gate();
    let calls = 0;
    let first!: Promise<boolean>;
    act(() => { first = result.current.run(() => { calls += 1; return slow.promise; }, undefined, "save"); });
    let duplicate!: boolean;
    await act(async () => { duplicate = await result.current.run(() => { calls += 1; return Promise.resolve(); }, undefined, "save"); });
    expect(duplicate).toBe(false);
    expect(calls).toBe(1);
    await act(async () => { slow.resolve(); await first; });
    await act(async () => { await result.current.run(() => { calls += 1; return Promise.resolve(); }, undefined, "save"); });
    expect(calls).toBe(2);
  });

  it("clears the state when an action fails, and reports false", async () => {
    const { result } = renderHook(() => useAction());
    let ok = true;
    await act(async () => { ok = await result.current.run(() => Promise.reject(new Error("nope")), undefined, "save"); });
    expect(ok).toBe(false);
    expect(result.current.isBusy("save")).toBe(false);
    expect(result.current.busy).toBe(false);
  });

  it("keeps a key busy until its last overlapping run ends", async () => {
    const { result } = renderHook(() => useAction());
    const a = gate();
    const b = gate();
    let pa!: Promise<boolean>;
    let pb!: Promise<boolean>;
    // Unkeyed runs may overlap; the shared flag only clears when both are done.
    act(() => { pa = result.current.run(() => a.promise); pb = result.current.run(() => b.promise); });
    await act(async () => { a.resolve(); await pa; });
    expect(result.current.busy).toBe(true);
    await act(async () => { b.resolve(); await pb; });
    expect(result.current.busy).toBe(false);
  });
});

describe("Button loading", () => {
  it("spins only the button whose click returned the pending promise", async () => {
    const hold = gate();
    function Two() {
      const { run, isBusy } = useAction();
      return (
        <>
          <Button onClick={() => run(() => hold.promise, undefined, "test")}>Send test</Button>
          <Button loading={isBusy("create")}>Add endpoint</Button>
        </>
      );
    }
    render(<Two />);
    fireEvent.click(screen.getByRole("button", { name: "Send test" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Send test" }).getAttribute("aria-busy")).toBe("true"));
    expect(screen.getByRole("button", { name: "Add endpoint" }).getAttribute("aria-busy")).toBeNull();
    expect((screen.getByRole("button", { name: "Add endpoint" }) as HTMLButtonElement).disabled).toBe(false);
    await act(async () => { hold.resolve(); await hold.promise; });
    await waitFor(() => expect(screen.getByRole("button", { name: "Send test" }).getAttribute("aria-busy")).toBeNull());
  });
});

describe("useAsync.mutate", () => {
  it("changes loaded data at once and hands back an undo", async () => {
    const { result } = renderHook(() => useAsync(() => Promise.resolve({ on: false }), []));
    await waitFor(() => expect(result.current.data).toEqual({ on: false }));
    let undo!: () => void;
    act(() => { undo = result.current.mutate((d) => ({ ...d, on: true })); });
    expect(result.current.data).toEqual({ on: true });
    act(() => undo());
    expect(result.current.data).toEqual({ on: false });
  });
});

describe("session ending elsewhere", () => {
  it("tells listeners when a signed-in call is refused, but not for the sign-in call itself", async () => {
    const { Http, onUnauthorized } = await import("@/shared/api/client");
    const refuse = async () => new Response(JSON.stringify({ error: { code: "UNAUTHENTICATED", message: "no" } }), { status: 401 });
    const http = new Http(refuse as unknown as typeof fetch);
    let calls = 0;
    const off = onUnauthorized(() => { calls += 1; });
    await http.get("/api/w/t1/posts").catch(() => undefined);
    await http.post("/api/auth/login", {}).catch(() => undefined);
    await http.get("/api/auth/me").catch(() => undefined);
    off();
    expect(calls).toBe(1);
  });
});
