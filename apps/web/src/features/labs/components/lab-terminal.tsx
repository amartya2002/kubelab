import * as React from "react";
import { Terminal as XTerm } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { Button } from "@ui/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui/ui/select";
import { labTerminalURL, type KubeLabResource } from "@/shared/api/relay";

type PodTarget = { name: string; containers: string[]; phase: string };

function podTargets(resources: KubeLabResource[]): PodTarget[] {
  return resources.filter((resource) => resource.kind === "Pod").map((resource) => {
    const spec = resource.spec && typeof resource.spec === "object" ? resource.spec as { containers?: { name?: string }[] } : {};
    const status = resource.status && typeof resource.status === "object" ? resource.status as { phase?: string } : {};
    return { name: resource.metadata.name, containers: (spec.containers ?? []).flatMap((container) => container.name ? [container.name] : []), phase: status.phase ?? "Unknown" };
  });
}

export function LabTerminal({ workspaceId, labId, resources }: { workspaceId: string; labId: string; resources: KubeLabResource[] }) {
  const targets = React.useMemo(() => podTargets(resources), [resources]);
  const running = targets.filter((pod) => pod.phase === "Running");
  const [podName, setPodName] = React.useState("");
  const [containerName, setContainerName] = React.useState("");
  const [connected, setConnected] = React.useState(false);
  const [connecting, setConnecting] = React.useState(false);
  const [message, setMessage] = React.useState("Choose a running pod and connect to its shell.");
  const host = React.useRef<HTMLDivElement>(null);
  const socket = React.useRef<WebSocket | null>(null);

  React.useEffect(() => {
    if (!running.some((pod) => pod.name === podName)) {
      const first = running[0];
      setPodName(first?.name ?? "");
      setContainerName(first?.containers[0] ?? "");
    } else {
      const pod = running.find((item) => item.name === podName)!;
      if (!pod.containers.includes(containerName)) setContainerName(pod.containers[0] ?? "");
    }
  }, [running, podName, containerName]);

  React.useEffect(() => () => {
    socket.current?.close(1000, "terminal closed");
    socket.current = null;
  }, []);

  const connect = () => {
    if (!host.current || !podName || connecting || connected) return;
    setConnecting(true);
    setMessage("Connecting to the lab container…");
    const terminal = new XTerm({ cursorBlink: true, convertEol: true, fontSize: 13, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", theme: { background: "#101318", foreground: "#e6edf3", cursor: "#8bc5ff" } });
    const fit = new FitAddon();
    terminal.loadAddon(fit);
    terminal.open(host.current);
    fit.fit();
    const ws = new WebSocket(labTerminalURL(workspaceId, labId, podName, containerName, { cols: terminal.cols, rows: terminal.rows }));
    ws.binaryType = "arraybuffer";
    socket.current = ws;
    ws.onopen = () => {
      setConnecting(false);
      setConnected(true);
      setMessage(`Connected to ${podName}${containerName ? ` · ${containerName}` : ""}`);
      ws.send(JSON.stringify({ type: "resize", cols: terminal.cols, rows: terminal.rows }));
      terminal.focus();
    };
    ws.onmessage = (event: MessageEvent<string | ArrayBuffer | Blob>) => {
      if (typeof event.data === "string") {
        try {
          const info = JSON.parse(event.data) as { type?: string };
          if (info.type !== "connected") terminal.writeln(event.data);
        } catch { terminal.writeln(event.data); }
      } else if (event.data instanceof ArrayBuffer) terminal.write(new Uint8Array(event.data));
      else void event.data.arrayBuffer().then((bytes) => terminal.write(new Uint8Array(bytes)));
    };
    ws.onerror = () => setMessage("Terminal connection failed. Check that the pod is running and has /bin/sh.");
    ws.onclose = (event) => {
      setConnected(false);
      setConnecting(false);
      socket.current = null;
      setMessage(event.code === 1000 ? "Terminal disconnected." : "Terminal ended. Inspect the pod and try again.");
    };
    const dataSubscription = terminal.onData((data) => { if (ws.readyState === WebSocket.OPEN) ws.send(new TextEncoder().encode(data)); });
    const binarySubscription = terminal.onBinary((data) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(Uint8Array.from(data, (char) => char.charCodeAt(0)));
    });
    const observer = new ResizeObserver(() => {
      fit.fit();
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "resize", cols: terminal.cols, rows: terminal.rows }));
    });
    observer.observe(host.current);
    const cleanup = () => { observer.disconnect(); dataSubscription.dispose(); binarySubscription.dispose(); terminal.dispose(); };
    ws.addEventListener("close", cleanup, { once: true });
    ws.addEventListener("error", cleanup, { once: true });
  };

  const disconnect = () => socket.current?.close(1000, "user disconnected");
  if (!targets.length) return <p className="text-sm text-muted-foreground">No pods found yet. Initialize the question or inspect again after its workloads start.</p>;
  if (!running.length) return <p className="text-sm text-muted-foreground">No running pod is available for a terminal. Current pod states: {targets.map((pod) => `${pod.name} (${pod.phase})`).join(", ")}.</p>;

  const selected = running.find((pod) => pod.name === podName) ?? running[0];
  return <section aria-label="Lab terminal" className="space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-medium">Interactive terminal</span>
      <Select items={running.map((pod) => ({ value: pod.name, label: pod.name }))} value={selected.name} disabled={connected || connecting} onValueChange={(value) => setPodName(value ?? "")}>
        <SelectTrigger aria-label="Terminal pod" className="h-8 w-48"><SelectValue /></SelectTrigger>
        <SelectContent>{(pod, index) => <SelectItem key={`${pod.value}-${index}`} value={pod.value}>{pod.label}</SelectItem>}</SelectContent>
      </Select>
      {selected.containers.length > 1 && <Select items={selected.containers.map((name) => ({ value: name, label: name }))} value={containerName || selected.containers[0]} disabled={connected || connecting} onValueChange={(value) => setContainerName(value ?? "")}>
        <SelectTrigger aria-label="Terminal container" className="h-8 w-44"><SelectValue /></SelectTrigger>
        <SelectContent>{(container, index) => <SelectItem key={`${container.value}-${index}`} value={container.value}>{container.label}</SelectItem>}</SelectContent>
      </Select>}
      {connected || connecting ? <Button size="sm" variant="outline" onClick={disconnect}>Disconnect</Button> : <Button size="sm" onClick={connect}>Connect</Button>}
      <span role="status" className="text-xs text-muted-foreground">{message}</span>
    </div>
    <div ref={host} className="h-80 overflow-hidden rounded-md border border-border bg-[#101318] p-2" onClick={() => { if (connected) host.current?.querySelector("textarea")?.focus(); }} />
    <p className="text-xs text-muted-foreground">Shell runs inside this pod in the lab namespace. Clean up the lab session to remove its namespace.</p>
  </section>;
}
