import type { ProjectListItem } from "@/shared/api/types";

export interface ProjectIndex {
  byId: Map<string, ProjectListItem>;
  children: Map<string, ProjectListItem[]>;
  roots: ProjectListItem[];
}

/** Groups projects by parent. A project whose parent is not in `projects` is treated as a root. */
export function buildIndex(projects: ProjectListItem[]): ProjectIndex {
  const byId = new Map(projects.map((p) => [p.id, p]));
  const children = new Map<string, ProjectListItem[]>();
  const roots: ProjectListItem[] = [];
  for (const p of projects) {
    if (p.parentId && byId.has(p.parentId)) children.set(p.parentId, [...(children.get(p.parentId) ?? []), p]);
    else roots.push(p);
  }
  const byName = (a: ProjectListItem, b: ProjectListItem) => a.name.localeCompare(b.name);
  roots.sort(byName);
  children.forEach((list) => list.sort(byName));
  return { byId, children, roots };
}

/** Ancestors of a project, outermost first (excluding the project itself). Cycle-safe. */
export function ancestorsOf(index: ProjectIndex, id: string): ProjectListItem[] {
  const out: ProjectListItem[] = [];
  const seen = new Set([id]);
  let cur = index.byId.get(id);
  while (cur?.parentId && !seen.has(cur.parentId)) {
    const parent = index.byId.get(cur.parentId);
    if (!parent) break;
    out.unshift(parent);
    seen.add(parent.id);
    cur = parent;
  }
  return out;
}

/** Ids of a project and everything below it. */
export function subtreeIds(index: ProjectIndex, id: string): Set<string> {
  const out = new Set<string>();
  const walk = (x: string) => {
    if (out.has(x)) return;
    out.add(x);
    (index.children.get(x) ?? []).forEach((c) => walk(c.id));
  };
  walk(id);
  return out;
}

export interface Rollup { projects: number; conversations: number; taskDone: number; taskTotal: number }

/** Totals for a project and all of its descendants. */
export function rollup(index: ProjectIndex, id: string): Rollup {
  const r: Rollup = { projects: -1, conversations: 0, taskDone: 0, taskTotal: 0 };
  subtreeIds(index, id).forEach((x) => {
    const p = index.byId.get(x);
    if (!p) return;
    r.projects++;
    r.conversations += p.conversationCount;
    r.taskDone += p.taskDone;
    r.taskTotal += p.taskTotal;
  });
  return r;
}

/** Ids that must be expanded to reveal every project matching `match`. */
export function expandedForMatches(index: ProjectIndex, match: (p: ProjectListItem) => boolean): Set<string> {
  const out = new Set<string>();
  index.byId.forEach((p) => { if (match(p)) ancestorsOf(index, p.id).forEach((a) => out.add(a.id)); });
  return out;
}

export interface VisibleRow { project: ProjectListItem; level: number; hasChildren: boolean; expanded: boolean }

/** Flattens the tree into the rows currently visible, honouring expanded state and an optional filter. */
export function visibleRows(index: ProjectIndex, expanded: Set<string>, keep?: Set<string>): VisibleRow[] {
  const rows: VisibleRow[] = [];
  const walk = (list: ProjectListItem[], level: number) => {
    for (const p of list) {
      if (keep && !keep.has(p.id)) continue;
      const kids = (index.children.get(p.id) ?? []).filter((c) => !keep || keep.has(c.id));
      const open = expanded.has(p.id);
      rows.push({ project: p, level, hasChildren: kids.length > 0, expanded: open });
      if (open && kids.length) walk(kids, level + 1);
    }
  };
  walk(index.roots, 0);
  return rows;
}
