import type * as React from "react";
import { ThemeToggle } from "@ui/components/theme-toggle";
import { cn } from "@ui/lib/utils";

export interface AuthPoint { icon: React.ComponentType<{ className?: string }>; title: string; text: string }

/** Sign in / sign up / onboarding frame: a story panel beside the form (the form alone on small screens). Every product's auth pages use it, so they feel like one platform. */
export function AuthFrame({ name, mark, headline, tagline, points, children, footer, wide, className }: {
  /** The product's name and its logo icon. */
  name: string;
  mark: React.ComponentType<{ className?: string }>;
  headline: string;
  tagline: string;
  points: AuthPoint[];
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
  className?: string;
}) {
  const Mark = mark;
  return (
    <div className={cn("auth-root grid min-h-dvh w-full lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]", className)}>
      <aside className="auth-aside relative hidden flex-col justify-center overflow-hidden border-r border-border bg-sunken p-10 text-foreground lg:flex">
        <div className="absolute left-10 top-10 flex items-center gap-2 text-sm font-semibold tracking-tight"><span className="grid size-7 place-items-center rounded-md bg-brand text-brand-foreground"><Mark className="size-4" /></span> {name}</div>
        <div className="auth-copy max-w-md">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">{headline}</h2>
          <p className="mt-3 text-sm text-muted-foreground">{tagline}</p>
          <ul className="auth-points mt-8 flex flex-col gap-5">
            {points.map((point) => (
              <li key={point.title} className="flex gap-3">
                <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md bg-brand/10 text-brand"><point.icon className="size-4" /></span>
                <span className="text-sm"><span className="block font-medium">{point.title}</span><span className="text-muted-foreground">{point.text}</span></span>
              </li>
            ))}
          </ul>
        </div>
        <div aria-hidden className="auth-glow pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-brand/20 blur-3xl" />
      </aside>
      <main className="relative flex flex-col items-center justify-center gap-6 bg-background px-5 py-10">
        <div className="absolute right-4 top-4"><ThemeToggle /></div>
        <div className="flex items-center gap-2 text-sm font-semibold tracking-tight lg:hidden"><span className="grid size-6 place-items-center rounded-md bg-brand text-brand-foreground"><Mark className="size-3.5" /></span> {name}</div>
        <div className={cn("w-full", wide ? "max-w-xl" : "max-w-sm")}>{children}</div>
        {footer && <div className="text-xs text-muted-foreground">{footer}</div>}
      </main>
    </div>
  );
}
