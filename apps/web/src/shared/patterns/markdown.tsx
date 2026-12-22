import * as React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@ui/lib/utils";
import { isSafeLinkHref } from "@/shared/lib/safe-url";

const safeUrl = (url: string) => (isSafeLinkHref(url) ? url : "");

/**
 * Renders user-written markdown (GFM). Raw HTML is never parsed, only http(s), mailto and
 * relative links survive, and links open in a new tab, so posts and comments are safe to show.
 */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn("md", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        urlTransform={safeUrl}
        components={{
          a: ({ node: _n, ...props }) => <a {...props} target="_blank" rel="noreferrer noopener nofollow" />,
          img: ({ node: _n, alt, src }) => (src ? <a href={src} target="_blank" rel="noreferrer noopener nofollow"><img src={src} alt={alt ?? ""} loading="lazy" className="max-h-96 max-w-full rounded-md object-contain" /></a> : null),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

/** Markdown reduced to one line of plain text, for table cells, cards and clamped previews. */
export function plainText(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/(\*\*|__|\*|_|~~|`)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Clamped plain preview of markdown for lists. */
export function MarkdownPreview({ children, className }: { children: string; className?: string }) {
  return <p className={className}>{React.useMemo(() => plainText(children), [children])}</p>;
}
