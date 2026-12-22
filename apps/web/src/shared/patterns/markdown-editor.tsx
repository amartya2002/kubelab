import { Bold, Code, Italic, Link2, List, ListOrdered, Quote } from "lucide-react";
import * as React from "react";
import { cn } from "@ui/lib/utils";
import { Markdown } from "./markdown";
import { Textarea } from "@ui/ui/textarea";

type Edit = { value: string; start: number; end: number };

/** Wrap the selection, or insert a placeholder when nothing is selected. */
const wrap = (before: string, after: string, ph: string) => (v: string, s: number, e: number): Edit => {
  const sel = v.slice(s, e) || ph;
  return { value: v.slice(0, s) + before + sel + after + v.slice(e), start: s + before.length, end: s + before.length + sel.length };
};
/** Prefix every selected line. */
const prefix = (mark: (i: number) => string) => (v: string, s: number, e: number): Edit => {
  const from = v.lastIndexOf("\n", s - 1) + 1;
  const lines = v.slice(from, e).split("\n").map((l, i) => mark(i) + l);
  const block = lines.join("\n");
  return { value: v.slice(0, from) + block + v.slice(e), start: from, end: from + block.length };
};
const link = (v: string, s: number, e: number): Edit => {
  const sel = v.slice(s, e) || "text";
  return { value: v.slice(0, s) + `[${sel}](url)` + v.slice(e), start: s + sel.length + 3, end: s + sel.length + 6 };
};

const tools = [
  { id: "bold", label: "Bold (⌘B)", icon: Bold, key: "b", run: wrap("**", "**", "bold") },
  { id: "italic", label: "Italic (⌘I)", icon: Italic, key: "i", run: wrap("_", "_", "italic") },
  { id: "code", label: "Code", icon: Code, run: wrap("`", "`", "code") },
  { id: "link", label: "Link (⌘K)", icon: Link2, key: "k", run: link },
  { id: "ul", label: "Bulleted list", icon: List, run: prefix(() => "- ") },
  { id: "ol", label: "Numbered list", icon: ListOrdered, run: prefix((i) => `${i + 1}. `) },
  { id: "quote", label: "Quote", icon: Quote, run: prefix(() => "> ") },
];

/**
 * Drop-in `Textarea` with a Write/Preview switch and a formatting toolbar. Same props and
 * `onChange(event)` contract as `Textarea`, so it swaps in without touching form state.
 */
export const MarkdownEditor = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(function MarkdownEditor({ className, value, rows = 4, ...props }, outer) {
  const ref = React.useRef<HTMLTextAreaElement | null>(null);
  const [preview, setPreview] = React.useState(false);
  const text = String(value ?? "");
  const setRefs = (el: HTMLTextAreaElement | null) => {
    ref.current = el;
    if (typeof outer === "function") outer(el);
    else if (outer) outer.current = el;
  };

  const apply = (run: (v: string, s: number, e: number) => Edit) => {
    const el = ref.current;
    if (!el) return;
    const r = run(el.value, el.selectionStart, el.selectionEnd);
    // Go through the native setter so React sees a genuine input event and fires onChange.
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(el, r.value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.focus();
    el.setSelectionRange(r.start, r.end);
  };

  return (
    <div className={cn("overflow-hidden rounded-md border-hair bg-background focus-within:border-brand", className)}>
      <div className="flex items-center gap-0.5 border-hair-b bg-sunken px-1.5 py-1">
        <div role="tablist" aria-label="Editor mode" className="mr-1 flex rounded-md bg-background/60 p-0.5 text-xs">
          {([["Write", false], ["Preview", true]] as const).map(([label, on]) => (
            <button key={label} type="button" role="tab" aria-selected={preview === on} onClick={() => setPreview(on)} className={cn("rounded px-2 py-0.5 transition-colors", preview === on ? "bg-card font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>{label}</button>
          ))}
        </div>
        {!preview && tools.map(({ id, label, icon: Icon, run }) => (
          <button key={id} type="button" title={label} aria-label={label} onMouseDown={(e) => e.preventDefault()} onClick={() => apply(run)} className="grid size-6 place-items-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"><Icon className="size-3.5" /></button>
        ))}
        <span className="ml-auto hidden pr-1 text-[11px] text-faint sm:inline">Markdown supported</span>
      </div>
      <Textarea
        {...props}
        ref={setRefs}
        value={value}
        rows={rows}
        onKeyDown={(e) => {
          props.onKeyDown?.(e);
          if (e.defaultPrevented || !(e.metaKey || e.ctrlKey)) return;
          const t = tools.find((x) => x.key === e.key.toLowerCase());
          if (t) { e.preventDefault(); apply(t.run); }
        }}
        className={cn("rounded-none border-0 bg-transparent focus-visible:ring-0", preview && "hidden")}
      />
      {preview && <div className="min-h-20 px-3 py-2 text-[13px]">{text.trim() ? <Markdown>{text}</Markdown> : <p className="text-faint">Nothing to preview.</p>}</div>}
    </div>
  );
});
