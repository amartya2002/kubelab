// @vitest-environment jsdom
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Composer, resolveMentions } from "./composer";
import type { Employee } from "@/shared/api/types";

const emp = (id: string, name: string): Employee => ({ id, name }) as Employee;

afterEach(() => cleanup());

describe("resolveMentions", () => {
  it("matches @Sam without matching @Samson", () => {
    const roster = [emp("1", "Sam"), emp("2", "Samson")];
    expect(resolveMentions("hi @Samson", roster)).toEqual(["2"]);
    expect(resolveMentions("hi @Sam,", roster)).toEqual(["1"]);
  });

  it("returns empty when no mention", () => {
    expect(resolveMentions("hello", [emp("1", "Sam")])).toEqual([]);
  });
});

describe("Composer popovers", () => {
  const sam = emp("1", "Sam");

  it("opens slash listbox with keyboard selection", async () => {
    const onSlash = vi.fn();
    render(<Composer participants={[sam]} onSend={async () => {}} text="/" onText={() => {}} onSlashCommand={onSlash} />);
    expect(screen.getByRole("listbox", { name: "Slash commands" })).toBeTruthy();
    const box = screen.getByRole("combobox", { name: "Message" });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onSlash).toHaveBeenCalledWith("/help");
  });

  it("completes commands that take arguments instead of running them", async () => {
    const onSlash = vi.fn();
    let text = "/new";
    const onText = vi.fn((next: string | ((t: string) => string)) => {
      text = typeof next === "function" ? next(text) : next;
    });
    render(<Composer participants={[sam]} onSend={async () => {}} text={text} onText={onText} onSlashCommand={onSlash} />);
    const box = screen.getByRole("combobox", { name: "Message" });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onSlash).not.toHaveBeenCalled();
    expect(onText).toHaveBeenCalledWith("/new ");
  });

  it("opens mention listbox and picks with Enter", () => {
    let text = "@Sa";
    const onText = vi.fn((next: string | ((t: string) => string)) => {
      text = typeof next === "function" ? next(text) : next;
    });
    render(<Composer participants={[sam]} onSend={async () => {}} text={text} onText={onText} />);
    expect(screen.getByRole("listbox", { name: "Mention someone" })).toBeTruthy();
    const box = screen.getByRole("combobox", { name: "Message" });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onText).toHaveBeenCalled();
  });
});
