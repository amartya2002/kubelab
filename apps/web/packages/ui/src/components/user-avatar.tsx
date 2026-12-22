import type * as React from "react"
import { Avatar, AvatarFallback, AvatarImage } from "@ui/ui/avatar"
import { cn } from "@ui/lib/utils"

const hues = ["#ed572b", "#3b6cf0", "#17a673", "#8b5cf6", "#c98a12", "#d64545", "#0e9aa7"]

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}

export function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "?"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

const SIZE = { xs: "size-4 text-[7px]", sm: "size-5 text-[8px]", md: "size-6 text-[9px]", lg: "size-8 text-[11px]", xl: "size-10 text-[13px]" } as const
/** Initials size per avatar size. Set on the fallback itself, because the shadcn fallback brings its own text-sm. */
const INITIALS = { xs: "text-[7px]", sm: "text-[8px]", md: "text-[9px]", lg: "text-[11px]", xl: "text-[13px]" } as const
export type Presence = "online" | "away" | "busy" | "offline"
const presenceColor: Record<Presence, string> = { online: "bg-success", away: "bg-warning", busy: "bg-destructive", offline: "bg-faint" }

export interface UserAvatarProps extends Omit<React.ComponentProps<"span">, "children"> {
  name: string
  src?: string
  size?: keyof typeof SIZE
  presence?: Presence
}

/** shadcn Avatar showing a person: image or initials in a stable per-name tint, with an optional presence dot. */
export function UserAvatar({ name, src, size = "md", presence, className, style, ...props }: UserAvatarProps) {
  const hue = hues[hash(name) % hues.length]
  return (
    <span className="relative inline-flex shrink-0" {...props}>
      <Avatar aria-label={name} className={cn("after:hidden", SIZE[size], className)}>
        {src && <AvatarImage src={src} alt="" />}
        <AvatarFallback
          className={cn("font-semibold leading-none tracking-tight", INITIALS[size])}
          style={{ background: `color-mix(in oklab, ${hue} 16%, var(--card))`, color: `color-mix(in oklab, ${hue} 45%, var(--foreground))`, ...style }}
        >
          {initialsOf(name)}
        </AvatarFallback>
      </Avatar>
      {presence && <span className={cn("absolute -right-px -bottom-px size-[34%] min-h-1.5 min-w-1.5 rounded-full ring-2 ring-card", presenceColor[presence])} />}
    </span>
  )
}

export function UserAvatarGroup({ people, max = 4, size = "md", className }: { people: { name: string; src?: string }[]; max?: number; size?: UserAvatarProps["size"]; className?: string }) {
  const shown = people.slice(0, max)
  const rest = people.length - shown.length
  return (
    <div className={cn("flex items-center -space-x-1.5", className)}>
      {shown.map((p) => (
        <UserAvatar key={p.name} {...p} size={size} className="ring-2 ring-card" />
      ))}
      {rest > 0 && <span className={cn("inline-flex items-center justify-center rounded-full bg-active font-medium text-muted-foreground ring-2 ring-card", SIZE[size ?? "md"])}>+{rest}</span>}
    </div>
  )
}
