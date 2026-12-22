import { noteStep } from "@/shared/lib/observability";
/** Error in Relay's envelope: `{ error: { code, message, requestId, details } }`. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
    readonly requestId?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** Field-level validation messages, keyed by path. */
  get fieldErrors(): Record<string, string> {
    const issues = (this.details as { issues?: { path: string; message: string }[] } | undefined)?.issues ?? [];
    return Object.fromEntries(issues.map((issue) => [issue.path, issue.message]));
  }
}

export type Fetch = typeof fetch;

/** Who wants to know that the server stopped recognising this session (signed out elsewhere, revoked, expired). */
const unauthorizedListeners = new Set<() => void>();
export function onUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => { unauthorizedListeners.delete(listener); };
}
/** Who wants to know that something was written (the query cache marks what it kept as stale). Fires after the write settles, success or not. */
const writeListeners = new Set<() => void>();
export function onWrite(listener: () => void): () => void {
  writeListeners.add(listener);
  return () => { writeListeners.delete(listener); };
}
const emitWrite = () => writeListeners.forEach((listener) => listener());

/**
 * The per-session CSRF token. It lives in memory only (never localStorage): the server hands it out with the session
 * (`/api/auth/me`, login, setup) and every state-changing request sends it back in `X-CSRF-Token`.
 */
let csrfToken = "";
export function setCsrfToken(token: string): void { csrfToken = token; }

/** Sign-in answers 401 as part of normal use; only the signed-in app's own calls mean "your session ended". */
const sessionPaths = /^\/api\/(w\/|workspaces|settings|system|storage|demo|auth\/(sessions|password|profile))/;
const unsafe = (method: string) => method !== "GET" && method !== "HEAD";

/** A save that gets no answer ends with a message instead of spinning forever. */
const WRITE_TIMEOUT_MS = 30_000;

export class Http {
  /** Answers to reads that rarely change (team, tags, boards), kept briefly so opening posts one after another does not ask again. */
  private readonly memo = new Map<string, { at: number; value: Promise<unknown> }>();

  /** Reads already on their way, so two parts of a page asking for the same thing at once share one request. */
  private readonly inflight = new Map<string, Promise<unknown>>();

  constructor(private readonly doFetch: Fetch = (...args) => fetch(...args)) {}

  /** Like `get`, but reuses an answer younger than `ttlMs`. Any write (and any failed read) forgets what was kept. */
  getCached<T>(path: string, ttlMs = 20_000): Promise<T> {
    const hit = this.memo.get(path);
    if (hit && Date.now() - hit.at < ttlMs) return hit.value as Promise<T>;
    const value = this.request<T>("GET", path);
    this.memo.set(path, { at: Date.now(), value });
    value.catch(() => this.memo.delete(path));
    return value;
  }

  request<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}, send?: () => Promise<Response>, signal?: AbortSignal): Promise<T> {
    // Changing anything may change what those reads return, for this person or the whole workspace, so start over.
    if (method !== "GET") {
      this.memo.clear();
      this.inflight.clear();
    } else if (!send && !signal) {
      // A cancellable read is its own request: cancelling it must not cancel somebody else's.
      const running = this.inflight.get(path);
      if (running) return running as Promise<T>;
      const read = this.send<T>(method, path, body, headers, send, signal);
      this.inflight.set(path, read);
      const done = () => { if (this.inflight.get(path) === read) this.inflight.delete(path); };
      read.then(done, done);
      return read;
    }
    const write = this.send<T>(method, path, body, headers, send, signal);
    if (method !== "GET") write.then(emitWrite, emitWrite);
    return write;
  }

  private async send<T>(method: string, path: string, body: unknown, headers: Record<string, string>, send?: () => Promise<Response>, signal?: AbortSignal): Promise<T> {
    let response: Response;
    try {
      response = await (send ? send() : this.doFetch(path, {
        method,
        credentials: "same-origin",
        headers: { accept: "application/json", ...(body === undefined ? {} : { "content-type": "application/json" }), ...(unsafe(method) && csrfToken ? { "x-csrf-token": csrfToken } : {}), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: signal ?? (method === "GET" ? undefined : AbortSignal.timeout(WRITE_TIMEOUT_MS)),
      }));
    } catch (error) {
      if (signal?.aborted) throw error;
      if (error instanceof DOMException && error.name === "TimeoutError") throw new ApiError(0, "UNAVAILABLE", "The server took too long to answer. Your changes are still here; try saving again.");
      throw new ApiError(0, "UNAVAILABLE", "Cannot reach the server. Check your connection and try again.");
    }
    const text = await response.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      throw new ApiError(response.status, "UNAVAILABLE", "The server returned an unexpected response.");
    }
    if (response.ok) return parsed as T;
    const envelope = (parsed as { error?: { code?: string; message?: string; details?: unknown; requestId?: string } } | null)?.error;
    if (response.status === 401 && sessionPaths.test(path)) {
      this.memo.clear();
      this.inflight.clear();
      unauthorizedListeners.forEach((listener) => listener());
    }
    // A refusal is normal use; a fault is what the next error report needs to show.
    if (response.status >= 500) noteStep("request failed", { method, path: path.split("?")[0]!, status: response.status, ...(envelope?.requestId ? { requestId: envelope.requestId } : {}) });
    throw new ApiError(response.status, envelope?.code ?? "INTERNAL", envelope?.message ?? "Something went wrong.", envelope?.details, envelope?.requestId);
  }

  get = <T>(path: string, signal?: AbortSignal) => this.request<T>("GET", path, undefined, {}, undefined, signal);
  post = <T>(path: string, body: unknown = {}, headers?: Record<string, string>, signal?: AbortSignal) => this.request<T>("POST", path, body, headers, undefined, signal);
  patch = <T>(path: string, body: unknown) => this.request<T>("PATCH", path, body);
  put = <T>(path: string, body: unknown = {}) => this.request<T>("PUT", path, body);
  delete = <T>(path: string) => this.request<T>("DELETE", path);
}

export const http = new Http();

/** Builds `?a=1&b=2` from defined values only. */
export function query(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  const text = search.toString();
  return text ? `?${text}` : "";
}

/** Human message for toasts and inline errors. */
export function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const fields = Object.values(error.fieldErrors);
    return fields.length > 0 ? `${error.message} ${fields.join(" ")}` : error.message;
  }
  return "Something went wrong.";
}
