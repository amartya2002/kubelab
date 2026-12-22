import type { Event } from "@/shared/api/types";

/** One frame of the server's WebSocket protocol. */
type Frame =
  | { type: "hello"; lastSeq: number }
  | { type: "event"; event: Event & { ephemeral?: boolean } }
  | { type: "resync" }
  | { type: "ping" };

export type ConnectionState = "connecting" | "open" | "reconnecting";
export type RealtimeEvent = Event & { ephemeral?: boolean };

const HEARTBEAT_TIMEOUT_MS = 50_000; // the server pings every 20s; silence this long means the socket is dead.
const BACKOFF = [500, 1000, 2000, 4000, 8000, 15_000];

/**
 * A reconnecting WebSocket for one workspace.
 *
 * - Durable events carry a global `seq`. The client remembers the highest one it applied and reconnects with
 *   `?since=` so the server replays what was missed; events at or below it are dropped (de-duplication).
 * - Ephemeral events (streaming deltas, progress) have no seq and are never replayed; their payloads carry offsets
 *   so applying one twice is harmless.
 * - `resync` (too much missed) tells listeners to reload everything they show.
 */
export class RealtimeClient {
  private socket: WebSocket | null = null;
  private lastSeq = 0;
  private attempt = 0;
  private closed = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private watchdog: ReturnType<typeof setTimeout> | null = null;
  private readonly seen = new Set<string>();
  private readonly watched = new Set<string>();
  private readonly listeners = new Set<(event: RealtimeEvent) => void>();
  private readonly resyncListeners = new Set<() => void>();
  private readonly stateListeners = new Set<(state: ConnectionState) => void>();
  state: ConnectionState = "connecting";

  constructor(private readonly workspaceId: string, private readonly makeSocket: (url: string) => WebSocket = (url) => new WebSocket(url)) {}

  start(): void {
    this.closed = false;
    this.open();
  }

  /** Closes for good (sign-out, switching workspace, leaving the app). */
  close(): void {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    if (this.watchdog) clearTimeout(this.watchdog);
    this.socket?.close(1000, "bye");
    this.socket = null;
  }

  onEvent(listener: (event: RealtimeEvent) => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  onResync(listener: () => void): () => void { this.resyncListeners.add(listener); return () => { this.resyncListeners.delete(listener); }; }
  onState(listener: (state: ConnectionState) => void): () => void { this.stateListeners.add(listener); return () => { this.stateListeners.delete(listener); }; }

  /** Asks for the live (ephemeral) events of one conversation. Remembered across reconnects. */
  watch(conversationId: string): void {
    this.watched.add(conversationId);
    this.send({ type: "watch", conversationId });
  }
  unwatch(conversationId: string): void {
    this.watched.delete(conversationId);
    this.send({ type: "unwatch", conversationId });
  }

  private setState(state: ConnectionState) {
    if (this.state === state) return;
    this.state = state;
    this.stateListeners.forEach((l) => l(state));
  }

  private send(message: object) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private url(): string {
    const scheme = window.location.protocol === "https:" ? "wss" : "ws";
    const since = this.lastSeq > 0 ? `&since=${this.lastSeq}` : "";
    return `${scheme}://${window.location.host}/api/ws?workspaceId=${encodeURIComponent(this.workspaceId)}${since}`;
  }

  private open() {
    if (this.closed) return;
    this.setState(this.attempt === 0 ? "connecting" : "reconnecting");
    const socket = this.makeSocket(this.url());
    this.socket = socket;
    socket.onopen = () => {
      this.attempt = 0;
      this.setState("open");
      this.arm();
      this.watched.forEach((id) => this.send({ type: "watch", conversationId: id }));
    };
    socket.onmessage = (message) => {
      this.arm();
      let frame: Frame;
      try { frame = JSON.parse(String(message.data)) as Frame; } catch { return; }
      this.handle(frame);
    };
    socket.onclose = () => { if (this.socket === socket) this.retry(); };
    socket.onerror = () => { /* onclose follows */ };
  }

  private handle(frame: Frame) {
    switch (frame.type) {
      case "hello":
        // First connection: start from "now"; the pages loaded their data over HTTP just before.
        if (this.lastSeq === 0) this.lastSeq = frame.lastSeq;
        return;
      case "ping":
        this.send({ type: "pong" });
        return;
      case "resync":
        this.resyncListeners.forEach((l) => l());
        return;
      case "event": {
        const event = frame.event;
        if (!event.ephemeral && event.seq > 0) {
          if (event.seq <= this.lastSeq || this.seen.has(event.id)) return;
          this.lastSeq = event.seq;
          this.seen.add(event.id);
          if (this.seen.size > 2000) this.seen.delete(this.seen.values().next().value as string);
        }
        this.listeners.forEach((l) => l(event));
      }
    }
  }

  /** (Re)starts the dead-socket timer: any frame proves the connection is alive. */
  private arm() {
    if (this.watchdog) clearTimeout(this.watchdog);
    this.watchdog = setTimeout(() => this.socket?.close(4000, "heartbeat lost"), HEARTBEAT_TIMEOUT_MS);
  }

  private retry() {
    if (this.closed) return;
    if (this.watchdog) clearTimeout(this.watchdog);
    this.setState("reconnecting");
    const delay = BACKOFF[Math.min(this.attempt, BACKOFF.length - 1)]! + Math.random() * 250;
    this.attempt += 1;
    this.timer = setTimeout(() => this.open(), delay);
  }
}
