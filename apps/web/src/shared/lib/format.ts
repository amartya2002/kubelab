/** Display helpers. All of them take what the API returns; none invent data. */

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export function relativeTime(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "";
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 45) return "just now";
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), "minute");
  if (abs < 86_400) return rtf.format(Math.round(seconds / 3600), "hour");
  if (abs < 86_400 * 30) return rtf.format(Math.round(seconds / 86_400), "day");
  return shortDate(iso);
}

export const shortDate = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
export const timeOfDay = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/** Simulated cost: stored as millionths of a dollar. */
export const costFromMicros = (micros: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: micros < 10_000 ? 4 : 2 }).format(micros / 1_000_000);
export const tokens = (n: number) => new Intl.NumberFormat("en-US", { notation: n >= 10_000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(n);
export const money = (cents: number, currency = "USD") => new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(cents / 100);
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("") || "?";
export const label = (value: string) => value.replace(/[_-]/g, " ").replace(/^./, (c) => c.toUpperCase());

/** `YYYY-MM-DD` of an input[type=date] or "" when unset. */
export const isOverdue = (due: string, status: string) => !!due && due < new Date().toISOString().slice(0, 10) && status !== "done" && status !== "cancelled";

const EFFORT_NAMES: Record<string, string> = { xhigh: "Extra high", max: "Maximum", ultra: "Ultra", minimal: "Minimal" };
export const effortLabel = (e: string) => EFFORT_NAMES[e] ?? label(e);

/** Effort levels the chosen model accepts; falls back to the provider's list. */
export function effortsFor(provider: { efforts: string[]; models: { id: string; efforts?: string[] }[] } | undefined, modelId: string): string[] {
  const m = provider?.models.find((x) => x.id === modelId);
  return m?.efforts?.length ? m.efforts : (provider?.efforts ?? ["low", "medium", "high"]);
}

/** What people see for an employee's state. The API says "blocked" when someone is waiting for an answer. */
export const EMPLOYEE_STATUS: Record<string, { label: string; tone: "success" | "warning" | "neutral" | "destructive"; hint: string }> = {
  working: { label: "Working", tone: "success", hint: "Busy with a task right now" },
  idle: { label: "Idle", tone: "neutral", hint: "Available for new work" },
  blocked: { label: "Waiting", tone: "warning", hint: "Waiting for your answer" },
  offline: { label: "Offline", tone: "neutral", hint: "Set to unavailable" },
  failed: { label: "Failed", tone: "destructive", hint: "Their last task did not finish" },
};
export const employeeStatus = (status: string) => EMPLOYEE_STATUS[status] ?? EMPLOYEE_STATUS.idle!;
