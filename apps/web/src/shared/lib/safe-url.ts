/** URL checks for links that carry text another person wrote. A link that fails is not drawn as a link. */

const LINK_SCHEMES = new Set(["http", "https", "mailto", "tel"]);
const SCHEME = /^([a-z][a-z0-9+.-]*):/i;

/** True when an href is relative or uses a scheme a link may open. Browsers ignore control characters and spaces when reading the scheme, so this does too. */
export function isSafeLinkHref(href: string): boolean {
  // eslint-disable-next-line no-control-regex
  const cleaned = href.replace(/[\u0000- \u007f]/g, "");
  const match = SCHEME.exec(cleaned);
  return !match || LINK_SCHEMES.has(match[1]!.toLowerCase()) || /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(cleaned);
}

/** The href when it is safe to open, otherwise undefined (an `<a>` with no href is inert). */
export function safeHref(href: string | null | undefined): string | undefined {
  return href && isSafeLinkHref(href) ? href : undefined;
}

/** The URL when it is an absolute http(s) address, otherwise null. */
export function httpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim());
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}
