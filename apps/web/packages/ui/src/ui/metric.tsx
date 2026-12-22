import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type * as React from "react";
import { cn } from "@ui/lib/utils";
import { Sparkline } from "@ui/ui/sparkline";

export interface MetricProps {
  label: string;
  value: React.ReactNode;
  /** Percentage change vs previous period. */
  delta?: number;
  /** Whether an increase is good (default) or bad, e.g. error rate. */
  invertDelta?: boolean;
  hint?: string;
  icon?: React.ReactNode;
  onClick?: () => void;
  chart?: React.ReactNode;
  /** Recent values for a trend line. Shown in the Sky look only. */
  spark?: number[];
  className?: string;
}

export function Metric({ label, value, delta, invertDelta, hint, icon, onClick, chart, spark, className }: MetricProps) {
  const good = delta === undefined ? undefined : invertDelta ? delta <= 0 : delta >= 0;
  const Root = onClick ? "button" : "div";
  return (
    <Root data-slot="metric" data-zero={value === 0 || value === "0" ? "" : undefined} type={onClick ? "button" : undefined} onClick={onClick} className={cn("flex min-w-0 flex-col gap-1 px-4 py-3 text-left", onClick && "transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-inset", className)}>
      <span className="metric-label flex items-center gap-1.5 truncate text-xs text-muted-foreground">{icon && <span className="[&_svg]:size-3.5">{icon}</span>}{label}</span>
      <div className="flex items-baseline gap-2">
        <span className="metric-value text-[22px] font-medium leading-none tracking-tight tabular">{value}</span>
        {delta !== undefined && (
          <span
            className={cn(
              "inline-flex items-center text-xs font-medium tabular",
              good ? "text-success" : "text-destructive",
            )}
          >
            {delta >= 0 ? (
              <ArrowUpRight className="size-3" />
            ) : (
              <ArrowDownRight className="size-3" />
            )}
            {Math.abs(delta).toFixed(1)}%
          </span>
        )}
      </div>
      {spark && <div className="metric-spark mt-1.5 h-7 w-full"><Sparkline data={spark} /></div>}
      {chart && <div className="mt-1.5 h-6 w-full">{chart}</div>}
      {hint && <span className="metric-hint truncate text-xs text-muted-foreground/80">{hint}</span>}
    </Root>
  );
}

/** Metrics in one hairline-divided band instead of a grid of cards. */
export function MetricBand({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="metric-band"
      className={cn(
        "grid divide-x divide-border overflow-hidden rounded-lg border-hair bg-card surface-shadow",
        "[&>*]:min-w-0 grid-cols-2 md:grid-cols-4 [&>*:nth-child(n+3)]:max-md:border-t",
        className,
      )}
      style={{ ["--tw-divide-x-reverse" as string]: 0 }}
    >
      {children}
    </div>
  );
}
