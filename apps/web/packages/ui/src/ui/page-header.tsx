import { cn } from "@ui/lib/utils";
import * as React from "react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@ui/ui/breadcrumb";

export interface BreadcrumbEntry {
  label: string;
  href?: string;
}

/** Page wrapper with a consistent max width and gutter. */
export function PageContainer({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="page" className={cn("mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 py-6 md:px-6 [&>*]:min-w-0", className)} {...props} />;
}

/** Breadcrumb, title, description and primary actions. Put tabs directly below it. */
export function PageHeader({
  title,
  description,
  breadcrumb,
  actions,
  meta,
  eyebrow,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  breadcrumb?: BreadcrumbEntry[];
  actions?: React.ReactNode;
  /** Badges or status shown next to the title. */
  meta?: React.ReactNode;
  /** Small caps line above the title, e.g. the section name. */
  eyebrow?: React.ReactNode;
  className?: string;
}) {
  return (
    <header data-slot="page-header" className={cn("flex flex-wrap items-end justify-between gap-4", className)}>
      <div data-slot="page-header-main" className="min-w-0">
        {breadcrumb && (
          <Breadcrumb data-slot="page-breadcrumb" className="mb-2">
            <BreadcrumbList className="text-xs">
              {breadcrumb.map((item, i) => (
                <React.Fragment key={`${item.label}-${i}`}>
                  <BreadcrumbItem>
                    {i === breadcrumb.length - 1 || !item.href ? <BreadcrumbPage>{item.label}</BreadcrumbPage> : <BreadcrumbLink href={item.href}>{item.label}</BreadcrumbLink>}
                  </BreadcrumbItem>
                  {i < breadcrumb.length - 1 && <BreadcrumbSeparator />}
                </React.Fragment>
              ))}
            </BreadcrumbList>
          </Breadcrumb>
        )}
        {eyebrow && <div data-slot="page-eyebrow" className="label-caps mb-1.5 flex items-center gap-2 text-muted-foreground"><span aria-hidden className="size-1.5 rounded-full bg-brand" />{eyebrow}</div>}
        <div data-slot="page-title-row" className="flex items-center gap-2.5">
          <h1 data-slot="page-title" className="truncate text-xl font-semibold tracking-[-0.02em]">{title}</h1>
          {meta}
        </div>
        {description && <p data-slot="page-description" className="mt-1 max-w-2xl text-[13px] text-muted-foreground">{description}</p>}
      </div>
      {actions && <div data-slot="page-actions" className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
