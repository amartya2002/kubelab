// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { captureException, initErrorReporting, noteStep, registerReporter, reportsErrors, setErrorUser, type ErrorReporter } from "./observability";

const removers: (() => void)[] = [];
const add = (reporter: ErrorReporter) => { const remove = registerReporter(reporter); removers.push(remove); return reporter; };
afterEach(() => { while (removers.length) removers.pop()!(); setErrorUser(null); });

describe("observability", () => {
  it("records nothing, prints nothing and says so when no reporter is registered", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(reportsErrors()).toBe(false);
    expect(() => captureException(new Error("x"))).not.toThrow();
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it("gives every reporter the error with its steps, user and source, once per error", () => {
    const a = add({ name: "a", captureException: vi.fn() });
    const b = add({ name: "b", captureException: vi.fn() });
    setErrorUser({ userId: "u1", email: "a@b.c" });
    noteStep("route", { path: "/w/:id/inbox" });
    const error = new Error("bad");
    captureException(error, { source: "boundary", componentStack: "\n at Page" });
    captureException(error);
    for (const reporter of [a, b]) {
      expect(reporter.captureException).toHaveBeenCalledTimes(1);
      const [, context] = (reporter.captureException as ReturnType<typeof vi.fn>).mock.calls[0]!;
      expect(context).toMatchObject({ source: "boundary", componentStack: "\n at Page", user: { userId: "u1" } });
      expect(context.steps.at(-1)).toMatchObject({ message: "route", properties: { path: "/w/:id/inbox" } });
    }
  });

  it("tells a reporter who is signed in, including one registered afterwards", () => {
    setErrorUser({ userId: "u2" });
    const setUser = vi.fn();
    add({ name: "late", captureException: vi.fn(), setUser });
    expect(setUser).toHaveBeenLastCalledWith({ userId: "u2" });
    setErrorUser(null);
    expect(setUser).toHaveBeenLastCalledWith(null);
  });

  it("streams steps to reporters that keep their own trail", () => {
    const addStep = vi.fn();
    add({ name: "trail", captureException: vi.fn(), addStep });
    noteStep("request failed", { status: 500 });
    expect(addStep).toHaveBeenCalledWith(expect.objectContaining({ message: "request failed", properties: { status: 500 } }));
  });

  it("a reporter registered under the same name replaces the old one, and removing works", () => {
    const first = add({ name: "x", captureException: vi.fn() });
    const second = add({ name: "x", captureException: vi.fn() });
    captureException(new Error("one"));
    expect(first.captureException).not.toHaveBeenCalled();
    expect(second.captureException).toHaveBeenCalledTimes(1);
    removers.pop()!();
    expect(reportsErrors()).toBe(false);
  });

  it("a failing reporter never breaks the caller or the other reporters", () => {
    add({ name: "broken", captureException: () => { throw new Error("down"); }, setUser: () => { throw new Error("down"); }, addStep: () => { throw new Error("down"); } });
    const ok = add({ name: "ok", captureException: vi.fn() });
    expect(() => { setErrorUser({ userId: "u" }); noteStep("s"); captureException(new Error("y")); }).not.toThrow();
    expect(ok.captureException).toHaveBeenCalledTimes(1);
  });

  it("catches unhandled window errors until removed", () => {
    const reporter = add({ name: "w", captureException: vi.fn() });
    const remove = initErrorReporting();
    window.dispatchEvent(new ErrorEvent("error", { error: new Error("late") }));
    expect(reporter.captureException).toHaveBeenCalledTimes(1);
    expect((reporter.captureException as ReturnType<typeof vi.fn>).mock.calls[0]![1].source).toBe("window");
    const removed = vi.spyOn(window, "removeEventListener");
    remove();
    expect(removed.mock.calls.map((call) => call[0])).toEqual(expect.arrayContaining(["error", "unhandledrejection"]));
    removed.mockRestore();
  });
});
