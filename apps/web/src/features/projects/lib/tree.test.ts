import { describe, expect, it } from "vitest";
import type { ProjectListItem } from "@/shared/api/types";
import { ancestorsOf, buildIndex, expandedForMatches, rollup, subtreeIds, visibleRows } from "./tree";

const mk = (id: string, parentId: string | null, extra: Partial<ProjectListItem> = {}) => ({ id, name: id, parentId, color: "#000", conversationCount: 1, employeeCount: 0, taskDone: 1, taskTotal: 2, archivedAt: null, ...extra }) as ProjectListItem;
const list = [mk("a", null), mk("b", "a"), mk("c", "b"), mk("d", null), mk("orphan", "missing")];

describe("project tree", () => {
  const idx = buildIndex(list);
  it("treats missing parents as roots", () => expect(idx.roots.map((p) => p.id)).toEqual(["a", "d", "orphan"]));
  it("lists ancestors outermost first", () => expect(ancestorsOf(idx, "c").map((p) => p.id)).toEqual(["a", "b"]));
  it("collects subtree", () => expect([...subtreeIds(idx, "a")].sort()).toEqual(["a", "b", "c"]));
  it("rolls up descendants only into counts", () => expect(rollup(idx, "a")).toEqual({ projects: 2, conversations: 3, taskDone: 3, taskTotal: 6 }));
  it("expands ancestors of matches", () => expect([...expandedForMatches(idx, (p) => p.id === "c")].sort()).toEqual(["a", "b"]));
  it("flattens only expanded rows", () => {
    expect(visibleRows(idx, new Set()).map((r) => r.project.id)).toEqual(["a", "d", "orphan"]);
    expect(visibleRows(idx, new Set(["a", "b"])).map((r) => `${r.level}${r.project.id}`)).toEqual(["0a", "1b", "2c", "0d", "0orphan"]);
  });
  it("survives a parent cycle", () => {
    const cyc = buildIndex([mk("x", "y"), mk("y", "x")]);
    expect(ancestorsOf(cyc, "x").length).toBeLessThanOrEqual(1);
  });
});
