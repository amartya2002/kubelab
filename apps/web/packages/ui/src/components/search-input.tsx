import { Eye, EyeOff, Search, X } from "lucide-react"
import * as React from "react"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@ui/ui/input-group"

export interface SearchInputProps extends Omit<React.ComponentProps<"input">, "value" | "onChange" | "type"> {
  value: string
  onValueChange: (value: string) => void
}

/** Search field with a clear button (shadcn InputGroup). Controlled. */
export function SearchInput({ value, onValueChange, placeholder = "Search", className, ...props }: SearchInputProps) {
  return (
    <InputGroup className={className}>
      <InputGroupAddon>
        <Search />
      </InputGroupAddon>
      <InputGroupInput type="search" role="searchbox" aria-label={props["aria-label"] ?? placeholder} placeholder={placeholder} value={value} onChange={(e) => onValueChange(e.target.value)} className="[&::-webkit-search-cancel-button]:hidden" {...props} />
      {value && (
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="icon-xs" aria-label="Clear search" onClick={() => onValueChange("")}>
            <X />
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
  )
}

/** Password field with a show/hide button (shadcn InputGroup). */
export function PasswordInput({ className, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  const [shown, setShown] = React.useState(false)
  return (
    <InputGroup className={className}>
      <InputGroupInput {...props} type={shown ? "text" : "password"} />
      <InputGroupAddon align="inline-end">
        <InputGroupButton size="icon-xs" aria-label={shown ? "Hide password" : "Show password"} aria-pressed={shown} onClick={() => setShown((s) => !s)}>
          {shown ? <EyeOff /> : <Eye />}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  )
}
