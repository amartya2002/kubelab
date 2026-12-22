/**
 * Error reporting, behind one interface. Pulse sends errors nowhere by itself and prints none to the console: it hands
 * each one to the reporters registered with `registerReporter`. A reporter wraps whatever the deployment uses (Sentry,
 * Grafana Faro, a log pipeline, an in-house endpoint); with none registered an error is simply not recorded, and the
 * error boundary still shows it on screen.
 *
 * Everything the app does goes through the functions below, so adding or swapping a backend never touches a page:
 *
 *   registerReporter({ name: "sentry", captureException: (e, ctx) => Sentry.captureException(e), setUser: (u) => Sentry.setUser(u && { id: u.userId }) });
 */
export type StepProperties = Record<string, string | number | boolean>;

/** One thing that happened shortly before an error: a route change, a failed request with its request id. */
export interface Step { at: number; message: string; properties?: StepProperties }

/** Who is signed in and where, so "the Roadmap page breaks for this customer" is a search. */
export interface ErrorUser { userId: string; email?: string | null; name?: string | null; workspaceId?: string | null }

export interface ErrorContext {
  /** The most recent steps, oldest first. */
  steps: readonly Step[];
  user: ErrorUser | null;
  /** Where it was caught: the error boundary, or the window for what nothing else caught. */
  source: "boundary" | "window" | "app";
  /** React's component stack, when a boundary caught it. */
  componentStack?: string;
}

export interface ErrorReporter {
  /** For diagnostics and for replacing a reporter registered under the same name. */
  name: string;
  captureException(error: unknown, context: ErrorContext): void;
  /** Called with the user when they sign in or change workspace, `null` on sign-out. Optional. */
  setUser?(user: ErrorUser | null): void;
  /** Called for each step as it happens, for backends with their own breadcrumb trail. Optional. */
  addStep?(step: Step): void;
}

const STEP_LIMIT = 30;
const reporters = new Map<string, ErrorReporter>();
const steps: Step[] = [];
let user: ErrorUser | null = null;
let removeHandlers: (() => void) | null = null;
// The same error caught by a boundary and by the window handler is one report.
const reported = new WeakSet<object>();

/** True when at least one reporter is registered. */
export function reportsErrors(): boolean {
  return reporters.size > 0;
}

/** Adds a reporter (a second one with the same name replaces the first). It learns the current user at once. Returns a function that removes it. */
export function registerReporter(reporter: ErrorReporter): () => void {
  reporters.set(reporter.name, reporter);
  safely(() => reporter.setUser?.(user));
  return () => { if (reporters.get(reporter.name) === reporter) reporters.delete(reporter.name); };
}

/** Names the signed-in user for later reports; `null` on sign-out. */
export function setErrorUser(next: ErrorUser | null): void {
  user = next;
  for (const reporter of reporters.values()) safely(() => reporter.setUser?.(next));
}

/** Adds one step to the trail the next report carries. Keep the message short and the properties flat. */
export function noteStep(message: string, properties?: StepProperties): void {
  const step: Step = { at: Date.now(), message, properties };
  steps.push(step);
  if (steps.length > STEP_LIMIT) steps.shift();
  for (const reporter of reporters.values()) safely(() => reporter.addStep?.(step));
}

/** Reports an error the app caught itself. Never throws and never prints. */
export function captureException(error: unknown, extra: Partial<Pick<ErrorContext, "source" | "componentStack">> = {}): void {
  if (typeof error === "object" && error) {
    if (reported.has(error)) return;
    reported.add(error);
  }
  const context: ErrorContext = { steps: [...steps], user, source: extra.source ?? "app", componentStack: extra.componentStack };
  for (const reporter of reporters.values()) safely(() => reporter.captureException(error, context));
}

/** Called once, before the app renders: reports errors nothing else caught. Returns a function that removes the handlers. */
export function initErrorReporting(): () => void {
  if (removeHandlers || typeof window === "undefined") return removeHandlers ?? (() => {});
  const onError = (event: ErrorEvent) => captureException(event.error ?? event.message, { source: "window" });
  const onRejection = (event: PromiseRejectionEvent) => captureException(event.reason, { source: "window" });
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  removeHandlers = () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
    removeHandlers = null;
  };
  return removeHandlers;
}

// A broken reporter must never break the page that is already failing.
function safely(call: () => void): void {
  try { call(); } catch { /* reporting failed; there is nowhere left to report that */ }
}
