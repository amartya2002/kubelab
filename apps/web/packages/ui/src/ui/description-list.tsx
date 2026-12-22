import type * as React from "react";
import { cn } from "@ui/lib/utils";

export function DescriptionList({
  columns = 2,
  className,
  ...props
}: React.ComponentProps<"dl"> & { columns?: 1 | 2 | 3 | 4 }) {
  const cols = {
    1: "",
    2: "sm:grid-cols-2",
    3: "sm:grid-cols-3",
    4: "sm:grid-cols-2 lg:grid-cols-4",
  }[columns];
  return <dl className={cn("grid grid-cols-1 gap-x-6 gap-y-3.5", cols, className)} {...props} />;
}

export function DescriptionItem({
  label,
  mono,
  children,
  className,
}: {
  label: string;
  mono?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-xs text-faint">{label}</dt>
      <dd className={cn("mt-0.5 truncate text-[13px]", mono && "font-mono text-xs")}>{children}</dd>
    </div>
  );
}
