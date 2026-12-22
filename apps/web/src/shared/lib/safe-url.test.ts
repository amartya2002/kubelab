import { describe, expect, it } from "vitest";
import { httpUrl, isSafeLinkHref, safeHref } from "./safe-url";

describe("isSafeLinkHref", () => {
  it("allows relative links and web, mail and phone schemes", () => {
    for (const href of ["/w/1/inbox", "#top", "?a=1", "https://x.test", "HTTP://x.test", "mailto:a@b.test", "tel:+1555"]) expect(isSafeLinkHref(href)).toBe(true);
  });

  it("refuses script-capable schemes, including ones hidden by whitespace or case", () => {
    for (const href of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "  javascript:alert(1)", "java\tscript:alert(1)", "java\nscript:alert(1)", "data:text/html,<b>", "vbscript:x", "file:///etc/passwd"]) expect(isSafeLinkHref(href)).toBe(false);
  });
});

describe("safeHref", () => {
  it("returns the href or nothing", () => {
    expect(safeHref("https://x.test")).toBe("https://x.test");
    expect(safeHref("javascript:alert(1)")).toBeUndefined();
    expect(safeHref(null)).toBeUndefined();
  });
});

describe("httpUrl", () => {
  it("accepts absolute web addresses only", () => {
    expect(httpUrl(" https://x.test/a ")).toBe("https://x.test/a");
    expect(httpUrl("javascript:alert(1)")).toBeNull();
    expect(httpUrl("/relative")).toBeNull();
    expect(httpUrl("")).toBeNull();
  });
});
