import { createRoot } from "react-dom/client";

const COLORS = ["#f43f5e", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#ec4899", "#14b8a6"];

/** Full-screen confetti burst with a message. Self-removes; respects reduced motion. */
export function celebrate({ title, subtitle }: { title: string; subtitle?: string }) {
  if (typeof document === "undefined") return;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const close = () => { root.unmount(); host.remove(); };
  const pieces = reduced ? [] : Array.from({ length: 90 }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 0.4, dur: 1.6 + Math.random() * 1.4,
    color: COLORS[i % COLORS.length], rot: Math.random() * 360, size: 6 + Math.random() * 6,
  }));
  root.render(
    <div className="fixed inset-0 z-[100] grid place-items-center bg-background/40 backdrop-blur-[2px]" onClick={close} role="dialog" aria-label={title}>
      <style>{`@keyframes kl-fall{0%{transform:translateY(-10vh) rotate(0)}100%{transform:translateY(110vh) rotate(720deg)}}@keyframes kl-pop{0%{transform:scale(.6);opacity:0}60%{transform:scale(1.06);opacity:1}100%{transform:scale(1)}}`}</style>
      {pieces.map((p, i) => <span key={i} className="pointer-events-none absolute top-0 rounded-sm" style={{ left: `${p.left}%`, width: p.size, height: p.size * 0.5, background: p.color, transform: `rotate(${p.rot}deg)`, animation: `kl-fall ${p.dur}s ${p.delay}s ease-in forwards` }} />)}
      <div className="rounded-2xl border border-border bg-card px-10 py-8 text-center shadow-2xl" style={{ animation: reduced ? undefined : "kl-pop .45s ease-out" }}>
        <div className="text-5xl">🎉</div>
        <h2 className="mt-3 text-2xl font-bold">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
        <button type="button" className="mt-5 rounded-md bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground" onClick={close}>Continue</button>
      </div>
    </div>,
  );
  window.setTimeout(close, 4500);
}
