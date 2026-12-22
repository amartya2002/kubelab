import { describe, expect, it, vi } from "vitest";
import { optimistic } from "./ui";

const later = () => { let done: () => void = () => {}; const promise = new Promise<void>((resolve) => { done = resolve; }); return { promise, done }; };

describe("optimistic", () => {
  it("applies at once, then re-reads after the write", async () => {
    const apply = vi.fn(() => () => {});
    const settle = vi.fn();
    await optimistic(apply, async () => {}, settle);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(settle).toHaveBeenCalledTimes(1);
  });

  it("undoes the change, still re-reads, and passes the error on when the write fails", async () => {
    const undo = vi.fn();
    const settle = vi.fn();
    await expect(optimistic(() => undo, async () => { throw new Error("no"); }, settle)).rejects.toThrow("no");
    expect(undo).toHaveBeenCalledTimes(1);
    expect(settle).toHaveBeenCalledTimes(1);
  });

  it("overlapping writes in one group re-read once, after the last one lands", async () => {
    const first = later();
    const second = later();
    const settle = vi.fn();
    const a = optimistic(() => () => {}, () => first.promise, settle, "board");
    const b = optimistic(() => () => {}, () => second.promise, settle, "board");
    first.done();
    await a;
    expect(settle).not.toHaveBeenCalled(); // the second write is still on its way
    second.done();
    await b;
    expect(settle).toHaveBeenCalledTimes(1);
  });

  it("different groups do not wait for each other", async () => {
    const slow = later();
    const settle = vi.fn();
    const pending = optimistic(() => () => {}, () => slow.promise, () => {}, "a");
    await optimistic(() => () => {}, async () => {}, settle, "b");
    expect(settle).toHaveBeenCalledTimes(1);
    slow.done();
    await pending;
  });

  it("a failed write in a group rolls back its own change and the group still re-reads at the end", async () => {
    const undo = vi.fn();
    const settle = vi.fn();
    const ok = later();
    const good = optimistic(() => () => {}, () => ok.promise, settle, "g");
    await expect(optimistic(() => undo, async () => { throw new Error("x"); }, settle, "g")).rejects.toThrow("x");
    expect(undo).toHaveBeenCalledTimes(1);
    expect(settle).not.toHaveBeenCalled();
    ok.done();
    await good;
    expect(settle).toHaveBeenCalledTimes(1);
  });
});
