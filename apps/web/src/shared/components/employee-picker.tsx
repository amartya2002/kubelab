import * as React from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@ui/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@ui/ui/popover";
import { cn } from "@ui/lib/utils";
import type { Employee } from "@/shared/api/types";

/** A searchable dropdown that picks one employee by name or role. */
export function EmployeePicker({ employees, value, onChange, placeholder = "Select an employee", className, "aria-label": ariaLabel }: {
  employees: Employee[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const selected = employees.find((e) => e.id === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger aria-label={ariaLabel} className={cn("flex h-9 w-full items-center justify-between gap-2 rounded-md border-hair bg-background px-3 text-left text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}>
        <span className={cn("truncate", !selected && "text-muted-foreground")}>{selected ? `${selected.name} · ${selected.role}` : placeholder}</span>
        <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--anchor-width)] min-w-56 p-0">
        <Command>
          <CommandInput placeholder="Search employees" />
          <CommandList>
            <CommandEmpty>No employee found.</CommandEmpty>
            {employees.map((e) => (
              <CommandItem key={e.id} value={`${e.name} ${e.role} ${e.id}`} onSelect={() => { onChange(e.id); setOpen(false); }}>
                <span className="flex-1 truncate">{e.name} · {e.role}</span>
                {e.id === value && <Check className="size-3.5 text-muted-foreground" />}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
