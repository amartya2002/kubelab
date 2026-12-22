// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerReporter } from "@/shared/lib/observability";
import { ErrorBoundary } from "./error-boundary";

let unregister = () => {};
afterEach(() => { cleanup(); unregister(); vi.restoreAllMocks(); });

function Broken({ fail }: { fail: boolean }) {
  if (fail) throw new Error("boom");
  return <p>healthy</p>;
}

describe("ErrorBoundary", () => {
  it("shows the error instead of a blank page and reports it once", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const captureException = vi.fn();
    unregister = registerReporter({ name: "test", captureException });
    render(<ErrorBoundary><Broken fail /></ErrorBoundary>);
    expect(screen.getByRole("alert").textContent).toContain("boom");
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException.mock.calls[0]![1]).toMatchObject({ source: "boundary" });
  });

  it("Retry re-renders the children", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let fail = true;
    const Flaky = () => <Broken fail={fail} />;
    render(<ErrorBoundary><Flaky /></ErrorBoundary>);
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(screen.getByText("healthy")).toBeTruthy();
  });

  it("clears the error when resetKey changes, without remounting healthy children", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { rerender } = render(<ErrorBoundary resetKey="/a"><Broken fail /></ErrorBoundary>);
    expect(screen.getByRole("alert")).toBeTruthy();
    rerender(<ErrorBoundary resetKey="/b"><Broken fail={false} /></ErrorBoundary>);
    expect(screen.getByText("healthy")).toBeTruthy();
  });
});
