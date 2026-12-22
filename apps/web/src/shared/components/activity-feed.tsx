import { Activity } from "lucide-react";
import { navigate } from "@ui/lib/router";
import { EmptyState } from "@ui/ui/empty-state";
import type { Event } from "@/shared/api/types";
import { relativeTime } from "@/shared/lib/format";
import { useWorkspace } from "@/shared/lib/workspace";

/** Where an activity item leads, when it has somewhere to lead. */
function target(wid: string, e: Event): string | null {
  if (e.conversationId) return `/w/${wid}/conversations/${e.conversationId}`;
  if (e.projectId) return `/w/${wid}/projects/${e.projectId}`;
  return null;
}

/** The workspace's activity feed: one line per thing that happened, newest first. */
export function ActivityFeed({ items, empty = "Nothing has happened yet." }: { items: Event[]; empty?: string }) {
  const { id } = useWorkspace();
  if (items.length === 0) return <EmptyState icon={<Activity />} title="No activity" description={empty} />;
  return (
    <ul className="divide-y divide-border/60" aria-label="Activity">
      {items.map((e) => {
        const to = target(id, e);
        return (
          <li key={e.id} className="flex items-start gap-3 px-4 py-2.5 text-[13px]">
            <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand" />
            <div className="min-w-0 flex-1">
              {to ? <button type="button" className="text-left hover:underline" onClick={() => navigate(to)}>{e.summary || e.type}</button> : <span>{e.summary || e.type}</span>}
            </div>
            <time className="shrink-0 text-xs text-muted-foreground" dateTime={e.createdAt} title={new Date(e.createdAt).toLocaleString()}>{relativeTime(e.createdAt)}</time>
          </li>
        );
      })}
    </ul>
  );
}
