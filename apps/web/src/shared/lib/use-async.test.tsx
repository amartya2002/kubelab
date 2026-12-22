// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAsync } from "@ui/lib/use-async";

afterEach(cleanup);

function Probe({ load, after }: { load: () => Promise<number>; after?: number }) {
  const state = useAsync(load, [], { revalidateAfterMs: after });
  return <p data-testid="v">{state.data ?? "…"}</p>;
}
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const show = (state: "visible" | "hidden") => {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
};

describe("useAsync background revalidation", () => {
  it("refreshes quietly when the tab returns after the interval, and not before", async () => {
    vi.useFakeTimers();
    let n = 0;
    const load = vi.fn(async () => ++n);
    const { getByTestId } = render(<Probe load={load} after={1000} />);
    await flush();
    expect(getByTestId("v").textContent).toBe("1");
    vi.advanceTimersByTime(500);
    show("visible");
    await flush();
    expect(load).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    show("visible");
    await flush();
    expect(getByTestId("v").textContent).toBe("2");
    vi.useRealTimers();
  });

  it("keeps the old data when a refresh fails, and leaves no listener behind", async () => {
    const add = vi.spyOn(document, "addEventListener");
    const remove = vi.spyOn(document, "removeEventListener");
    vi.useFakeTimers();
    let first = true;
    const { getByTestId, unmount } = render(<Probe load={async () => { if (first) { first = false; return 7; } throw new Error("down"); }} after={10} />);
    await flush();
    vi.advanceTimersByTime(50);
    show("visible");
    await flush();
    expect(getByTestId("v").textContent).toBe("7");
    unmount();
    const added = add.mock.calls.filter(([type]) => type === "visibilitychange").length;
    const removed = remove.mock.calls.filter(([type]) => type === "visibilitychange").length;
    expect(removed).toBe(added);
    vi.useRealTimers();
  });
});
