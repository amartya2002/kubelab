import { Code2, SendHorizontal } from "lucide-react";
import * as React from "react";
import { Button } from "@ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@ui/ui/dialog";
import { Input } from "@ui/ui/input";

/** Extract a complete HTML code fence from an assistant response. */
export function extractHtml(text: string): string | null {
  const match = /```(?:html?|xhtml)\s*\n([\s\S]*?)```/i.exec(text);
  if (match?.[1]?.trim()) return match[1].trim();
  return null;
}

/** Near-full-screen HTML preview with a small follow-up composer. */
export function HtmlViewer({ html, onSend }: { html: string; onSend: (text: string) => Promise<void> }) {
  const [open, setOpen] = React.useState(false);
  const [followUp, setFollowUp] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const send = async () => {
    const value = followUp.trim();
    if (!value || busy) return;
    setBusy(true);
    try {
      await onSend(value);
      setFollowUp("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => setOpen(true)} data-testid="open-html-viewer">
        <Code2 /> Open HTML
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-none flex-col gap-0 overflow-hidden p-0" data-testid="html-viewer">
          <DialogHeader className="shrink-0 border-b border-border px-5 py-3 pr-14">
            <DialogTitle>HTML preview</DialogTitle>
            <DialogDescription>Preview generated HTML. Follow up below to request changes.</DialogDescription>
          </DialogHeader>
          <iframe title="Generated HTML preview" srcDoc={html} sandbox="allow-forms allow-modals allow-popups allow-scripts" className="min-h-0 flex-1 border-0 bg-white" />
          <form className="flex shrink-0 gap-2 border-t border-border bg-background p-3" onSubmit={(event) => { event.preventDefault(); void send(); }}>
            <Input value={followUp} onChange={(event) => setFollowUp(event.target.value)} placeholder="Ask for a change to this HTML…" aria-label="HTML follow-up" disabled={busy} />
            <Button type="submit" loading={busy} disabled={!followUp.trim()} aria-label="Send HTML follow-up"><SendHorizontal /></Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
