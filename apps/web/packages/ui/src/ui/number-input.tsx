import * as React from "react"
import { ChevronDown, ChevronUp } from "lucide-react"
import { cn } from "@ui/lib/utils"
import { Input } from "@ui/ui/input"

/**
 * A number field with our own steppers instead of the browser's spinner, which every browser draws differently.
 * Same props as `Input`: `value`, `onChange`, `min`, `max`, `step` behave as on a native number input, and the
 * steppers fire the same `onChange` a keystroke would.
 */
function NumberInput({ className, inputClassName, disabled, readOnly, ...props }: Omit<React.ComponentProps<"input">, "type"> & { /** Classes for the field itself; `className` styles the wrapper (width, margin). */ inputClassName?: string }) {
  const ref = React.useRef<HTMLInputElement>(null)
  const nudge = (direction: "up" | "down") => {
    const input = ref.current
    if (!input || disabled || readOnly) return
    // Same path as typing: React's onChange listens for the input event.
    if (direction === "up") input.stepUp()
    else input.stepDown()
    input.dispatchEvent(new Event("input", { bubbles: true }))
    input.focus({ preventScroll: true })
  }
  const step = "absolute right-px flex h-1/2 w-5 items-center justify-center text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:text-foreground disabled:pointer-events-none disabled:opacity-40"
  return (
    <div data-slot="number-input" className={cn("group/number relative w-full min-w-0", className)}>
      <Input
        ref={ref}
        type="number"
        inputMode="decimal"
        disabled={disabled}
        readOnly={readOnly}
        className={cn("pr-6 [appearance:textfield] [&::-webkit-inner-spin-button]:m-0 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:m-0 [&::-webkit-outer-spin-button]:appearance-none", inputClassName)}
        {...props}
      />
      <button type="button" tabIndex={-1} aria-label="Increase" disabled={disabled || readOnly} onMouseDown={(e) => e.preventDefault()} onClick={() => nudge("up")} className={cn(step, "top-px rounded-tr-md")}><ChevronUp className="size-3" /></button>
      <button type="button" tabIndex={-1} aria-label="Decrease" disabled={disabled || readOnly} onMouseDown={(e) => e.preventDefault()} onClick={() => nudge("down")} className={cn(step, "bottom-px rounded-br-md")}><ChevronDown className="size-3" /></button>
    </div>
  )
}

export { NumberInput }
