import { useEffect } from "react";

const BRAND = "KubeLab";

/** "Posts · Acme | Relay": the parts that exist, joined, then the brand. No parts leaves the plain brand. */
export function documentTitle(...parts: (string | null | undefined | false)[]): string {
  const head = parts.filter(Boolean).join(" · ");
  return head ? `${head} | ${BRAND}` : BRAND;
}

/** Sets the tab title exactly as given (a customer's portal carries the customer's name, not ours). Restores the previous title on unmount. */
export function useExactTitle(title: string): void {
  useEffect(() => {
    const previous = document.title;
    document.title = title;
    return () => { document.title = previous; };
  }, [title]);
}

/** Titles the browser tab "Part · Part | Relay" so history, tab strips and screen readers can tell pages apart. */
export function useDocumentTitle(...parts: (string | null | undefined | false)[]): void {
  useExactTitle(documentTitle(...parts));
}
