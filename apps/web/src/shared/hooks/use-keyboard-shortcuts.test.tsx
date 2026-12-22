// @vitest-environment jsdom
import { fireEvent, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { isReservedModCombo, useKeyboardShortcuts } from "./use-keyboard-shortcuts";

const press = (key: string, init: KeyboardEventInit = {}, target: Element | Window = window) => fireEvent.keyDown(target, { key, ...init });

describe("useKeyboardShortcuts", () => {
  it("runs a two-key sequence", () => {
    const go = vi.fn();
    renderHook(() => useKeyboardShortcuts({ "g i": go }));
    press("g"); press("i");
    expect(go).toHaveBeenCalledOnce();
  });
  it("ignores the second key when the first never came", () => {
    const go = vi.fn();
    renderHook(() => useKeyboardShortcuts({ "g i": go }));
    press("i");
    expect(go).not.toHaveBeenCalled();
  });
  it("ignores single keys typed in a field", () => {
    const go = vi.fn();
    renderHook(() => useKeyboardShortcuts({ "?": go }));
    const input = document.body.appendChild(document.createElement("input"));
    press("?", {}, input);
    expect(go).not.toHaveBeenCalled();
    press("?");
    expect(go).toHaveBeenCalledOnce();
    input.remove();
  });
  it("lets a sequence lapse after a second", () => {
    vi.useFakeTimers();
    const go = vi.fn();
    renderHook(() => useKeyboardShortcuts({ "g i": go }));
    press("g"); vi.advanceTimersByTime(1100); press("i");
    expect(go).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
  it("runs safe mod combos even while typing", () => {
    const toggle = vi.fn();
    renderHook(() => useKeyboardShortcuts({ "mod+.": toggle }));
    const input = document.body.appendChild(document.createElement("input"));
    press(".", { metaKey: true }, input);
    expect(toggle).toHaveBeenCalledOnce();
    input.remove();
  });
  it("never claims browser-reserved mod combos", () => {
    expect(isReservedModCombo("m")).toBe(true);
    const minimize = vi.fn();
    renderHook(() => useKeyboardShortcuts({ "mod+m": minimize }));
    const prevented = fireEvent.keyDown(window, { key: "m", metaKey: true, cancelable: true });
    expect(minimize).not.toHaveBeenCalled();
    expect(prevented).toBe(true); // not prevented, so Chrome keeps it
  });
  it("runs Escape from inside a field", () => {
    const close = vi.fn();
    renderHook(() => useKeyboardShortcuts({ Escape: close }));
    const input = document.body.appendChild(document.createElement("input"));
    press("Escape", {}, input);
    expect(close).toHaveBeenCalledOnce();
    input.remove();
  });
});
