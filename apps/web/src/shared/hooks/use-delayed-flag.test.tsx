// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useDelayedFlag } from "./use-delayed-flag";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

test("stays false for a wait shorter than the delay", () => {
  const { result, rerender } = renderHook(({ on }) => useDelayedFlag(on, 200), { initialProps: { on: true } });
  act(() => { vi.advanceTimersByTime(150); });
  expect(result.current).toBe(false);
  rerender({ on: false });
  act(() => { vi.advanceTimersByTime(500); });
  expect(result.current).toBe(false);
});

test("turns true after the delay and false again at once", () => {
  const { result, rerender } = renderHook(({ on }) => useDelayedFlag(on, 200), { initialProps: { on: true } });
  act(() => { vi.advanceTimersByTime(200); });
  expect(result.current).toBe(true);
  rerender({ on: false });
  expect(result.current).toBe(false);
});
