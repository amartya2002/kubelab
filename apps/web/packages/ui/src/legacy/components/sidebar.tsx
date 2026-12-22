"use client";

import * as React from "react";
import { PanelLeft } from "lucide-react";

import { cn } from "@oneview/ui/lib/utils";
import { Button } from "@oneview/ui/components/button";

type SidebarContextValue = {
  state: "expanded" | "collapsed";
  open: boolean;
  isMobile: boolean;
  openMobile: boolean;
  setOpen: (open: boolean) => void;
  setOpenMobile: (open: boolean) => void;
  toggleSidebar: () => void;
};

const SidebarContext = React.createContext<SidebarContextValue | null>(null);

function useSidebar() {
  const context = React.useContext(SidebarContext);
  if (!context) throw new Error("useSidebar must be used inside SidebarProvider");
  return context;
}

function SidebarProvider({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}) {
  const [isMobile, setIsMobile] = React.useState(false);
  const [openMobile, setOpenMobile] = React.useState(false);

  React.useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const toggleSidebar = () => {
    if (isMobile) setOpenMobile((value) => !value);
    else onOpenChange(!open);
  };

  return (
    <SidebarContext.Provider
      value={{
        state: open ? "expanded" : "collapsed",
        open,
        isMobile,
        openMobile,
        setOpen: onOpenChange,
        setOpenMobile,
        toggleSidebar,
      }}
    >
      {children}
    </SidebarContext.Provider>
  );
}

function Sidebar({ className, children }: React.ComponentProps<"aside">) {
  const { open, isMobile, openMobile, setOpenMobile } = useSidebar();
  const visible = isMobile ? openMobile : true;

  return (
    <>
      {isMobile && openMobile ? (
        <button
          type="button"
          aria-label="Close navigation overlay"
          onClick={() => setOpenMobile(false)}
          className="fixed inset-0 z-40 bg-foreground/20 md:hidden"
        />
      ) : null}
      <aside
        data-state={open ? "expanded" : "collapsed"}
        data-collapsible={!open ? "icon" : undefined}
        className={cn(
          "relative flex h-screen shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground transition-[transform,width] duration-200",
          isMobile || open ? "w-[var(--sidebar-width,272px)]" : "w-14",
          isMobile && "fixed inset-y-0 left-0 z-50 md:static",
          isMobile && (visible ? "translate-x-0" : "-translate-x-full"),
          className,
        )}
      >
        {children}
      </aside>
    </>
  );
}

function SidebarTrigger({ className, ...props }: React.ComponentProps<typeof Button>) {
  const { toggleSidebar, open } = useSidebar();
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={open ? "Collapse sidebar" : "Expand sidebar"}
      aria-expanded={open}
      title={open ? "Collapse sidebar" : "Expand sidebar"}
      onClick={toggleSidebar}
      className={cn(
        "size-9 shrink-0 rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
        className,
      )}
      {...props}
    >
      <PanelLeft className={cn("transition-transform duration-200", !open && "rotate-180")} />
    </Button>
  );
}

export { Sidebar, SidebarProvider, SidebarTrigger, useSidebar };
