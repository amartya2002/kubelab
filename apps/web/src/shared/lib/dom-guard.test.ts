// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { installDomMutationGuard } from "./dom-guard";

describe("installDomMutationGuard", () => {
  it("skips a removeChild or insertBefore whose node moved, and leaves normal calls alone", () => {
    installDomMutationGuard();
    installDomMutationGuard();
    const parent = document.createElement("div");
    const other = document.createElement("div");
    const child = document.createElement("span");
    const stranger = document.createElement("i");
    other.appendChild(stranger);

    parent.appendChild(child);
    expect(() => parent.removeChild(stranger)).not.toThrow();
    expect(stranger.parentNode).toBe(other);
    expect(() => parent.insertBefore(document.createElement("b"), stranger)).not.toThrow();
    expect(parent.childNodes).toHaveLength(1);

    parent.insertBefore(document.createElement("b"), child);
    expect(parent.childNodes).toHaveLength(2);
    parent.removeChild(child);
    expect(parent.childNodes).toHaveLength(1);
  });
});
