import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// `border-hair*` are width utilities (see strata.css). Without this, tailwind-merge reads them
// as border colors and drops them when a color such as `border-input` follows.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "border-w": [{ border: ["hair"] }],
      "border-w-b": [{ border: ["hair-b"] }],
      "border-w-t": [{ border: ["hair-t"] }],
      "border-w-r": [{ border: ["hair-r"] }],
      "border-w-l": [{ border: ["hair-l"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
