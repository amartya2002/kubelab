// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearDrafts, useDraft } from "./use-draft";

beforeEach(() => { vi.useFakeTimers(); window.localStorage.clear(); });
afterEach(() => vi.useRealTimers());

describe("useDraft", () => {
  it("saves after the delay and restores for the same key", () => {
    const first = renderHook(() => useDraft("a"));
    act(() => first.result.current[1]("hello"));
    expect(window.localStorage.getItem("pulse.draft.a")).toBeNull();
    act(() => { vi.advanceTimersByTime(600); });
    expect(window.localStorage.getItem("pulse.draft.a")).toBe("hello");
    first.unmount();
    expect(renderHook(() => useDraft("a")).result.current[0]).toBe("hello");
  });
  it("keeps the last words when unmounted inside the delay", () => {
    const view = renderHook(() => useDraft("b"));
    act(() => view.result.current[1]("quick"));
    view.unmount();
    expect(window.localStorage.getItem("pulse.draft.b")).toBe("quick");
  });
  it("discard removes it", () => {
    window.localStorage.setItem("pulse.draft.c", "old");
    const view = renderHook(() => useDraft("c"));
    expect(view.result.current[0]).toBe("old");
    act(() => view.result.current[2]());
    expect(view.result.current[0]).toBe("");
    expect(window.localStorage.getItem("pulse.draft.c")).toBeNull();
  });
  it("switches text when the key changes", () => {
    window.localStorage.setItem("pulse.draft.x", "for x");
    window.localStorage.setItem("pulse.draft.y", "for y");
    const view = renderHook(({ k }) => useDraft(k), { initialProps: { k: "x" } });
    expect(view.result.current[0]).toBe("for x");
    view.rerender({ k: "y" });
    expect(view.result.current[0]).toBe("for y");
  });
  it("clearDrafts leaves other keys alone", () => {
    window.localStorage.setItem("pulse.draft.z", "1");
    window.localStorage.setItem("other", "2");
    clearDrafts();
    expect(window.localStorage.getItem("pulse.draft.z")).toBeNull();
    expect(window.localStorage.getItem("other")).toBe("2");
  });
});
