"use client";

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      position="top-right"
      visibleToasts={4}
      closeButton
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--background)",
          "--normal-text": "var(--foreground)",
          "--normal-border": "var(--border)",
          "--success-bg": "color-mix(in srgb, var(--background) 92%, var(--color-success) 8%)",
          "--success-text": "var(--foreground)",
          "--success-border": "color-mix(in srgb, var(--color-success) 30%, var(--border))",
          "--error-bg": "color-mix(in srgb, var(--background) 92%, var(--destructive) 8%)",
          "--error-text": "var(--foreground)",
          "--error-border": "color-mix(in srgb, var(--destructive) 30%, var(--border))",
          "--warning-bg": "color-mix(in srgb, var(--background) 92%, var(--color-warning) 8%)",
          "--warning-text": "var(--foreground)",
          "--warning-border": "color-mix(in srgb, var(--color-warning) 35%, var(--border))",
          "--info-bg": "color-mix(in srgb, var(--background) 92%, var(--color-info) 8%)",
          "--info-text": "var(--foreground)",
          "--info-border": "color-mix(in srgb, var(--color-info) 30%, var(--border))",
          "--border-radius": "calc(var(--radius) + 4px)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast:
            "cn-toast items-start border shadow-lg shadow-black/5 backdrop-blur supports-[backdrop-filter]:bg-background/90",
          title: "text-sm font-semibold tracking-normal",
          description: "text-sm !text-muted-foreground opacity-100",
          actionButton:
            "rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground",
          cancelButton:
            "rounded-md px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted",
          closeButton:
            "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
