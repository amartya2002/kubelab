// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { documentTitle, useDocumentTitle, useExactTitle } from "./use-document-title";

afterEach(cleanup);

const Title = ({ parts }: { parts: string[] }) => { useDocumentTitle(...parts); return null; };
const Exact = ({ title }: { title: string }) => { useExactTitle(title); return null; };

describe("document title", () => {
  it("joins the parts and ends with the brand", () => {
    expect(documentTitle("Posts", "Acme")).toBe("Posts · Acme | KubeLab");
    expect(documentTitle(undefined, false, "Posts")).toBe("Posts | KubeLab");
    expect(documentTitle()).toBe("KubeLab");
  });

  it("sets the title while mounted and puts the old one back after", () => {
    document.title = "before";
    const { rerender, unmount } = render(<Title parts={["Roadmap"]} />);
    expect(document.title).toBe("Roadmap | KubeLab");
    rerender(<Title parts={["Changelog"]} />);
    expect(document.title).toBe("Changelog | KubeLab");
    unmount();
    expect(document.title).toBe("before");
  });

  it("an exact title carries no brand", () => {
    render(<Exact title="Feedback · Acme" />);
    expect(document.title).toBe("Feedback · Acme");
  });
});
