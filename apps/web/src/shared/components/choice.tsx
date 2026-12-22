import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, type SelectOption } from "@ui/ui/select";

/**
 * A single-choice dropdown over `options`. `value` is the option's value ("" means nothing chosen).
 * Wraps the Base UI Select so pages do not repeat its trigger/content/item wiring.
 */
export function Choice({ value, onChange, options, placeholder = "Select…", size, disabled, className, "aria-label": ariaLabel, id }: { value: string; onChange: (value: string) => void; options: SelectOption[]; placeholder?: string; size?: "sm" | "default"; disabled?: boolean; className?: string; "aria-label"?: string; id?: string }) {
  return (
    <Select items={options} value={value === "" ? null : value} onValueChange={(v: string | null) => onChange(v ?? "")} disabled={disabled}>
      <SelectTrigger id={id} size={size} className={className ?? "w-full"} aria-label={ariaLabel}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>{(item: SelectOption) => <SelectItem key={item.value} value={item.value} disabled={item.disabled}>{item.label}</SelectItem>}</SelectContent>
    </Select>
  );
}
