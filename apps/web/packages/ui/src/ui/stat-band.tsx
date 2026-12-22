import { cn } from "@ui/lib/utils";

/** Large numbers in a ruled row: social proof and scale. */
export function StatBand({ stats, className }: { stats: { value: string; label: string }[]; className?: string }) {
  return (
    <div className={cn("@container border-hair-b", className)}>
    <dl className="grid grid-cols-2 @3xl:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="border-hair-r px-8 py-8 last:border-r-0 @3xl:px-14"><dd className="tabular text-[40px] font-medium leading-none tracking-[-0.04em]">{s.value}</dd><dt className="mt-2 text-xs text-muted-foreground">{s.label}</dt></div>
      ))}
    </dl>
    </div>
  );
}
