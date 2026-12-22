import type * as React from "react";
import { cn } from "@ui/lib/utils";
import { Button, type ButtonProps } from "@ui/ui/button";

/** Full-height centered layout for sign in, sign up, reset and invite pages. */
export function AuthShell({ brand, children, footer, className }: { brand?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-h-[520px] w-full flex-col items-center justify-center gap-6 bg-sunken px-4 py-10", className)}>
      {brand && <div className="text-sm font-semibold">{brand}</div>}
      <div className="w-full max-w-sm">{children}</div>
      {footer && <div className="text-xs text-muted-foreground">{footer}</div>}
    </div>
  );
}

/** Card for an auth form with a title and supporting line. */
export function AuthCard({ title, description, children, className }: { title: string; description?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-xl border-hair bg-card p-5 surface-shadow", className)}>
      <h1 className="text-base font-semibold tracking-tight">{title}</h1>
      {description && <p className="mt-1 text-[13px] text-muted-foreground">{description}</p>}
      <div className="mt-5 flex flex-col gap-4">{children}</div>
    </div>
  );
}

/** Full-width provider button: "Continue with Google". */
export function SocialButton({ icon, children, ...props }: ButtonProps & { icon?: React.ReactNode }) {
  return (
    <Button variant="outline" className="w-full" {...props}>
      {icon}
      {children}
    </Button>
  );
}
