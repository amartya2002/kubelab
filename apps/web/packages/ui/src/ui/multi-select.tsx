import { Check, ChevronsUpDown } from "lucide-react";
import * as React from "react";
import { cn } from "@ui/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@ui/ui/popover";

export interface MultiSelectOption {
  value: string;
  label: string;
  group?: string;
  /** Small visual shown before the label, such as a colour dot. */
  adornment?: React.ReactNode;
}

/** A dropdown that lets several options be ticked at once. `min` keeps that many selected. */
export function MultiSelect({ options, value, onChange, placeholder = "Select", allLabel = "All selected", min = 0, disabled, className, "aria-label": ariaLabel }: {
  options: MultiSelectOption[];
  value: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
  allLabel?: string;
  min?: number;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  const groups = [...new Set(options.map((o) => o.group ?? ""))];
  const all = value.length === options.length;
  const toggle = (v: string) => {
    if (value.includes(v)) {
      if (value.length > min) onChange(value.filter((x) => x !== v));
    } else onChange(options.map((o) => o.value).filter((x) => x === v || value.includes(x)));
  };
  const summary = value.length === 0 ? placeholder : all ? allLabel : value.length <= 2 ? value.map((v) => options.find((o) => o.value === v)?.label).join(", ") : `${value.length} selected`;
  return (
    <Popover>
      <PopoverTrigger
        disabled={disabled}
        aria-label={ariaLabel}
        className={cn("flex h-9 w-full items-center justify-between gap-2 rounded-md border-hair bg-background px-3 text-left text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60", className)}
      >
        <span className={cn("truncate", value.length === 0 && "text-muted-foreground")}>{summary}</span>
        <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-80 w-[var(--anchor-width)] min-w-56 overflow-y-auto p-1">
        <div className="flex items-center justify-between px-2 py-1.5 text-xs text-muted-foreground">
          <span>{value.length} of {options.length}</span>
          <span className="flex gap-3">
            <button type="button" className="hover:text-foreground" onClick={() => onChange(options.map((o) => o.value))}>Select all</button>
            <button type="button" className="hover:text-foreground" onClick={() => onChange(value.slice(0, min))}>Clear</button>
          </span>
        </div>
        {groups.map((group) => (
          <div key={group} role="group" aria-label={group || undefined}>
            {group && <div className="px-2 pb-0.5 pt-2 text-[11px] font-medium uppercase tracking-wide text-faint">{group}</div>}
            {options.filter((o) => (o.group ?? "") === group).map((o) => {
              const on = value.includes(o.value);
              return (
                <button key={o.value} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(o.value)} className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-accent">
                  {o.adornment}
                  <span className="flex-1 truncate">{o.label}</span>
                  {on && <Check className="size-3.5 text-muted-foreground" />}
                </button>
              );
            })}
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}
