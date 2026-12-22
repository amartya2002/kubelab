import * as React from "react";
import { describeError } from "@/shared/api/client";
import { Banner } from "@ui/ui/banner";
import { SkeletonBoard, SkeletonCards, SkeletonDetail, SkeletonForm, SkeletonPage, SkeletonRows, SkeletonShell } from "@ui/components/skeleton-kit";
import { Spinner } from "@ui/ui/spinner";
import { toast } from "sonner";
import { useDelayedFlag } from "@/shared/hooks/use-delayed-flag";


type LoadingShape = "rows" | "cards" | "form" | "detail" | "board" | "shell" | "spinner";

/**
 * The loading state for any panel or page. Shows a skeleton shaped like what is coming (rows by default),
 * or a lone spinner for small inline waits. The label is read aloud, never printed.
 */
export function Loading({ label = "Loading", shape = "rows", page = false }: { label?: string; shape?: LoadingShape; /** A whole page is loading: draw the page frame and title too. */ page?: boolean }) {
  // A lone spinner for a wait of a few milliseconds is a flicker, so it appears only after 200 ms. Skeletons draw at once: they hold the layout.
  const showSpinner = useDelayedFlag(shape === "spinner");
  const body = shape === "rows" ? <SkeletonRows /> : shape === "cards" ? <SkeletonCards /> : shape === "form" ? <SkeletonForm /> : shape === "detail" ? <SkeletonDetail /> : shape === "board" ? <SkeletonBoard /> : shape === "shell" ? <SkeletonShell /> : <div className="flex min-h-20 justify-center p-8">{showSpinner && <Spinner className="size-5" aria-label={label} />}</div>;
  const framed = page && (shape === "rows" || shape === "cards" || shape === "form");
  // No entrance animation: loaders are swapped for one another as data arrives, and a fade on each swap reads as a flicker.
  return (
    <div role="status" aria-busy="true" aria-label={label}>
      <span className="sr-only">{label}</span>
      {framed ? <SkeletonPage>{body}</SkeletonPage> : body}
    </div>
  );
}

export function ErrorNotice({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="p-4">
      <Banner tone="danger" title="Something went wrong" description={describeError(error)} action={onRetry ? <button className="text-xs underline" onClick={onRetry}>Retry</button> : undefined} />
    </div>
  );
}

const ANY = "";

/**
 * Runs async actions and reports failures as a toast. Every action can be given a key, and pending state is tracked per key:
 * `isBusy("create")` is true only while *that* action runs, so unrelated buttons never borrow its spinner.
 * Runs with the same key never overlap (a second click while the first is in flight is ignored), and overlapping runs
 * under different keys cannot reset each other's state. `busy` means "anything is running" and is for guarding writes
 * to the same record, not for drawing a spinner on one button.
 */
export function useAction() {
  const counts = React.useRef(new Map<string, number>());
  const mounted = React.useRef(true);
  const [pending, setPending] = React.useState<ReadonlySet<string>>(() => new Set());
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const sync = () => { if (mounted.current) setPending(new Set([...counts.current].filter(([, n]) => n > 0).map(([k]) => k))); };
  const run = React.useCallback(async (action: () => Promise<unknown>, success?: string, key: string = ANY): Promise<boolean> => {
    if (key !== ANY && (counts.current.get(key) ?? 0) > 0) return false;
    counts.current.set(key, (counts.current.get(key) ?? 0) + 1);
    sync();
    try {
      await action();
      if (success) toast.success(success);
      return true;
    } catch (error) {
      toast.error(describeError(error));
      return false;
    } finally {
      counts.current.set(key, (counts.current.get(key) ?? 1) - 1);
      sync();
    }
  }, []);
  const isBusy = React.useCallback((key: string = ANY) => pending.has(key), [pending]);
  return { busy: pending.size > 0, isBusy, run };
}

// Writes still in flight per group, and the re-read each one asked for (the latest wins: they all re-read the same thing).
const inFlight = new Map<string, number>();
const deferredSettle = new Map<string, () => void>();

/**
 * Shows the result of a change at once, then confirms it with the server. `apply` changes the loaded data and returns
 * its undo; if `work` throws, the change is undone and the error goes on to `useAction` (toast). `settle` re-reads so the
 * screen ends on the server's truth either way.
 *
 * `group` names what the writes have in common (a list, a board). While several writes in one group overlap, the
 * re-read waits for the last one: an early re-read would bring back the server's state from before the later writes
 * landed and flicker or undo them on screen.
 */
export async function optimistic(apply: () => () => void, work: () => Promise<unknown>, settle?: () => void, group?: string) {
  if (group) inFlight.set(group, (inFlight.get(group) ?? 0) + 1);
  const undo = apply();
  try {
    await work();
  } catch (error) {
    undo();
    throw error;
  } finally {
    if (!group) settle?.();
    else {
      if (settle) deferredSettle.set(group, settle);
      const left = (inFlight.get(group) ?? 1) - 1;
      if (left > 0) inFlight.set(group, left);
      else {
        inFlight.delete(group);
        const run = deferredSettle.get(group);
        deferredSettle.delete(group);
        run?.();
      }
    }
  }
}

export const money = (amount: number, currency = "USD") => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount / 100);
export const when = (iso: string) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
export const limitText = (limit: number | null | undefined) => (limit === null ? "Unlimited" : String(limit ?? 0));

/** `value`, but only after it has stopped changing for `delayMs`. */
export function useDebounced<T>(value: T, delayMs: number): T {
  const [settled, setSettled] = React.useState(value);
  React.useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}
