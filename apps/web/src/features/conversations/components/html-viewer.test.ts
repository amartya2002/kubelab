import { describe, expect, it } from "vitest";
import { extractHtml } from "./html-viewer";

describe("extractHtml", () => {
  it("extracts a complete HTML fence", () => {
    expect(extractHtml("Here is the page:\n\n```html\n<!doctype html>\n<html></html>\n```"))
      .toBe("<!doctype html>\n<html></html>");
  });

  it("ignores non-HTML code fences and incomplete fences", () => {
    expect(extractHtml("```tsx\nexport default 1\n```")) .toBeNull();
    expect(extractHtml("```html\n<div>unfinished")) .toBeNull();
  });
});
