import { LoaderCircleIcon } from "lucide-react";

import { cn } from "@oneview/ui/lib/utils";

function Spinner({ className, ...props }: React.ComponentProps<typeof LoaderCircleIcon>) {
  return (
    <LoaderCircleIcon
      role="status"
      aria-label="Loading"
      data-slot="spinner"
      className={cn("animate-spin", className)}
      {...props}
    />
  );
}

export { Spinner };
