import { cva, type VariantProps } from "class-variance-authority";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type * as React from "react";
import { cn } from "@ui/lib/utils";

const bannerVariants = cva("flex items-start gap-2.5 rounded-lg border-hair px-3 py-2.5 text-[13px]", {
  variants: {
    tone: {
      neutral: "bg-sunken [&>svg]:text-muted-foreground",
      info: "border-info/25 bg-info/6 [&>svg]:text-info",
      success: "border-success/25 bg-success/6 [&>svg]:text-success",
      warning: "border-warning/30 bg-warning/8 [&>svg]:text-warning",
      danger: "border-destructive/25 bg-destructive/6 [&>svg]:text-destructive",
    },
  },
  defaultVariants: { tone: "neutral" },
});

const icons = {
  neutral: Info,
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: XCircle,
} as const;

export interface BannerProps
  extends Omit<React.ComponentProps<"div">, "title">,
    VariantProps<typeof bannerVariants> {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
}

/** An inline notice. Use it for state that affects the whole view, not for toasts. */
export function Banner({ tone = "neutral", title, description, action, className, ...props }: BannerProps) {
  const Icon = icons[tone ?? "neutral"];
  return (
    <div role={tone === "danger" || tone === "warning" ? "alert" : "status"} className={cn(bannerVariants({ tone }), className)} {...props}>
      <Icon className="mt-px size-4 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="font-medium">{title}</div>
        {description && <div className="mt-0.5 text-muted-foreground">{description}</div>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-1.5">{action}</div>}
    </div>
  );
}
