// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Markdown, plainText } from "./markdown";

describe("Markdown", () => {
  it("renders GFM and never raw HTML or unsafe links", () => {
    const { container } = render(<Markdown>{"**hi** <script>alert(1)</script> [x](javascript:alert(1)) [ok](https://a.dev)\n\n- [x] done"}</Markdown>);
    expect(container.querySelector("strong")?.textContent).toBe("hi");
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector('a[href^="javascript"]')).toBeNull();
    expect(container.querySelector('a[href="https://a.dev"]')?.getAttribute("target")).toBe("_blank");
    expect(container.querySelector('input[type="checkbox"]')).not.toBeNull();
  });
  it("flattens markdown for previews", () => {
    expect(plainText("# Title\n**bold** and [link](http://x) `code`")).toBe("Title bold and link code");
  });
});
