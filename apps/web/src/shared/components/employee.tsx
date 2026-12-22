import { cn } from "@ui/lib/utils";
import { Avatar, AvatarFallback } from "@ui/ui/avatar";
import type { Employee } from "@/shared/api/types";
import { employeeStatus, initials } from "@/shared/lib/format";

const statusColor: Record<string, string> = { idle: "bg-muted-foreground/40", working: "bg-emerald-500", blocked: "bg-amber-500", offline: "bg-muted-foreground/20", failed: "bg-red-500" };

/** An employee's avatar. With `status` it carries a dot: green and pulsing while working, amber while blocked. */
export function EmployeeAvatar({ employee, name, color, status, size = "default", className }: { employee?: Pick<Employee, "name" | "avatarColor" | "status">; name?: string; color?: string; status?: string | boolean; size?: "sm" | "default" | "lg"; className?: string }) {
  const n = employee?.name ?? name ?? "?";
  const c = employee?.avatarColor ?? color ?? "#6366f1";
  const s = status === true ? employee?.status : status || undefined;
  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      <Avatar size={size}>
        <AvatarFallback style={{ backgroundColor: c, color: "#fff" }} className="text-[11px] font-semibold">{initials(n)}</AvatarFallback>
      </Avatar>
      {s && <span aria-label={employeeStatus(s).label} title={employeeStatus(s).label} className={cn("absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-background", statusColor[s] ?? statusColor.idle, s === "working" && "animate-pulse")} />}
    </span>
  );
}

/** Avatar, name and role on one line. */
export function EmployeeChip({ employee, showRole = true, status }: { employee: Employee; showRole?: boolean; status?: boolean }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <EmployeeAvatar employee={employee} status={status} size="sm" />
      <span className="min-w-0 truncate text-[13px] font-medium">{employee.name}</span>
      {showRole && <span className="truncate text-xs text-muted-foreground">{employee.role}</span>}
    </span>
  );
}

/** The user (the person at the keyboard). */
export function UserAvatar({ name, size = "default" }: { name: string; size?: "sm" | "default" | "lg" }) {
  return <Avatar size={size}><AvatarFallback className="bg-foreground/10 text-[11px] font-semibold">{initials(name)}</AvatarFallback></Avatar>;
}
