import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@ui/ui/sheet";
import { Download } from "lucide-react";
import { useState } from "react";

import { AppearanceSettings } from "@ui/ui/appearance-settings";
import { Button } from "@ui/ui/button";
import { parseAppearance, useAppearance } from "@ui/lib/appearance";

export function ImportExport() {
  const { appearance, replace } = useAppearance();
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");

  const exported = JSON.stringify(appearance, null, 2);
  return (
    <div className="py-3.5">
      <div className="text-[13px] font-medium">Share or back up</div>
      <div className="mt-0.5 text-xs text-muted-foreground">
        Settings live in this browser only. Export them as JSON to move between devices.
      </div>
      <textarea
        aria-label="Appearance JSON"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setMsg("");
        }}
        placeholder="Paste exported JSON here to import…"
        className="mt-3 h-24 w-full resize-y rounded-md border-hair bg-sunken p-2 font-mono text-xs outline-none focus-visible:border-brand"
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(exported);
              setMsg("Copied to clipboard.");
            } catch {
              setText(exported);
              setMsg("Clipboard blocked; JSON placed in the box.");
            }
          }}
        >
          Copy current
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            try {
              replace(parseAppearance(JSON.parse(text)));
              setMsg("Imported.");
            } catch {
              setMsg("That isn't valid appearance JSON.");
            }
          }}
          disabled={!text.trim()}
        >
          Import
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            const url = URL.createObjectURL(new Blob([exported], { type: "application/json" }));
            const a = document.createElement("a");
            a.href = url;
            a.download = "strata-appearance.json";
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          <Download /> Download
        </Button>
        <span role="status" className="text-xs text-muted-foreground">
          {msg}
        </span>
      </div>
    </div>
  );
}

/** Right-hand drawer with every runtime setting. Opened from the theme switcher or ⌘K. */
export function Customizer() {
  const { customizerOpen, setCustomizerOpen } = useAppearance();
  return (
    <Sheet open={customizerOpen} onOpenChange={setCustomizerOpen} modal={false}>
      <SheetContent side="right" aria-describedby={undefined} className="gap-0 p-0 data-[side=right]:w-[min(400px,100vw)] data-[side=right]:sm:max-w-none">
        <SheetHeader className="h-12 justify-center border-b px-4 py-0 pr-12">
          <SheetTitle>Customize</SheetTitle>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-4 pb-6 scrollbar-thin">
          <AppearanceSettings />
          <div className="border-hair-t">
            <ImportExport />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
