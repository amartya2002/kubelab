// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { navigate } from "@ui/lib/router";
import { UnsavedNavigationGuard, hasUnsavedChanges, useUnsavedGuard } from "./use-unsaved-guard";

afterEach(() => { cleanup(); window.history.replaceState(null, "", "/"); });
const Page = ({ dirty }: { dirty: boolean }) => { useUnsavedGuard(dirty); return null; };
const leave = () => { const event = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; };

describe("useUnsavedGuard", () => {
  it("asks before the tab closes only while there are unsaved changes", () => {
    const { rerender, unmount } = render(<Page dirty={false} />);
    expect(leave()).toBe(false);
    rerender(<Page dirty />);
    expect(leave()).toBe(true);
    expect(hasUnsavedChanges()).toBe(true);
    rerender(<Page dirty={false} />);
    expect(leave()).toBe(false);
    rerender(<Page dirty />);
    unmount();
    expect(leave()).toBe(false);
    expect(hasUnsavedChanges()).toBe(false);
  });
});

describe("UnsavedNavigationGuard", () => {
  const setup = (dirty: boolean) => render(<><Page dirty={dirty} /><UnsavedNavigationGuard /></>);

  it("lets a clean page navigate straight away", () => {
    setup(false);
    act(() => navigate("/w/1/billing"));
    expect(window.location.pathname).toBe("/w/1/billing");
  });

  it("holds a move away from a dirty page, and Leave carries it out", async () => {
    setup(true);
    act(() => navigate("/w/1/billing"));
    expect(window.location.pathname).toBe("/");
    await screen.findByText("Leave without saving?");
    fireEvent.click(screen.getByRole("button", { name: "Leave page" }));
    await act(async () => {});
    expect(window.location.pathname).toBe("/w/1/billing");
  });

  it("Stay (cancel) keeps the person where they are", async () => {
    setup(true);
    act(() => navigate("/w/1/billing"));
    await screen.findByText("Leave without saving?");
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    await act(async () => {});
    expect(window.location.pathname).toBe("/");
  });

  it("holds the back button too: the page comes back, and Leave then goes where back was heading", async () => {
    const view = setup(false);
    act(() => navigate("/w/1/current")); // clean, so it goes; the router now knows where the page is
    view.rerender(<><Page dirty /><UnsavedNavigationGuard /></>);
    // The browser has already moved the address bar when popstate fires.
    window.history.replaceState(null, "", "/w/1/previous");
    act(() => window.dispatchEvent(new PopStateEvent("popstate")));
    await screen.findByText("Leave without saving?");
    expect(window.location.pathname).toBe("/w/1/current"); // held: the page is put back
    fireEvent.click(screen.getByRole("button", { name: "Leave page" }));
    await act(async () => {});
    expect(window.location.pathname).toBe("/w/1/previous");
  });

  it("does not stop a change of query string on the same page, or a redirect", () => {
    setup(true);
    act(() => navigate("/?tab=a"));
    expect(window.location.search).toBe("?tab=a");
    act(() => navigate("/elsewhere", { replace: true }));
    expect(window.location.pathname).toBe("/elsewhere");
  });
});
