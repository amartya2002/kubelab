import { describe, expect, it } from "vitest";
import { addDays, applyFilters, columnsFor, decorate, emptyFilters, lanes, monthGrid, parseConfig, positionBetween, shifted, span, type BoardTask } from "./board";

const task = (id: string, over: Partial<BoardTask> = {}): BoardTask => ({ id, title: `T${id}`, description: "", status: "todo", priority: "medium", assigneeId: null, dueDate: "", startDate: "", position: 0, createdAt: `2026-01-0${id}T00:00:00.000Z`, labelIds: [], parentId: null, subtasks: 0, subtasksDone: 0, checklist: 0, checklistDone: 0, comments: 0, ...over } as BoardTask);

describe("board model", () => {
  it("shows five working statuses, and failed or cancelled only when used", () => {
    expect(columnsFor("status", [], [], []).map((c) => c.key)).toEqual(["todo", "in_progress", "blocked", "in_review", "done"]);
    expect(columnsFor("status", [], [], [task("1", { status: "failed" })]).map((c) => c.key)).toContain("failed");
  });
  it("sorts a lane by position, then age, and applies pending moves", () => {
    const l = lanes({ group: "status", sort: "manual" }, [], [], [task("1", { position: 2 }), task("2", { position: 1 })], { "1": { status: "done" } });
    expect(l[0]!.tasks.map((t) => t.id)).toEqual(["2"]);
    expect(l.find((x) => x.column.key === "done")!.tasks.map((t) => t.id)).toEqual(["1"]);
  });
  it("puts a task with two labels in both label lanes", () => {
    const l = lanes({ group: "label", sort: "manual" }, [], [{ id: "a", name: "A", color: "#fff" }, { id: "b", name: "B", color: "#000" }] as never, [task("1", { labelIds: ["a", "b"] })]);
    expect(l.filter((x) => x.tasks.length).map((x) => x.column.key)).toEqual(["a", "b"]);
  });
  it("filters by text, assignee, label, due and hides sub-tasks on request", () => {
    const all = [task("1", { title: "Pay rent", assigneeId: "e1", dueDate: "2026-02-01" }), task("2", { labelIds: ["x"], parentId: "1" }), task("3")];
    const f = (over: object) => applyFilters(all, { ...emptyFilters(), ...over }, true, "2026-03-01").map((t) => t.id);
    expect(f({ q: "rent" })).toEqual(["1"]);
    expect(f({ assignee: ["none"] })).toEqual(["2", "3"]);
    expect(f({ label: ["x"] })).toEqual(["2"]);
    expect(f({ due: "overdue" })).toEqual(["1"]);
    expect(applyFilters(all, emptyFilters(), false).map((t) => t.id)).toEqual(["1", "3"]);
  });
  it("places a drop between neighbours", () => {
    expect(positionBetween(task("1", { position: 1 }), task("2", { position: 3 }))).toBe(2);
    expect(positionBetween(undefined, task("2", { position: 3 }))).toBe(2);
    expect(positionBetween(task("1", { position: 1 }), undefined)).toBe(2);
  });
  it("keeps a task's length when it moves, and reads one-date tasks as one day", () => {
    expect(shifted({ startDate: "2026-03-01", dueDate: "2026-03-03" }, 2)).toEqual({ startDate: "2026-03-03", dueDate: "2026-03-05" });
    expect(span({ startDate: "", dueDate: "2026-03-03" })).toEqual({ start: "2026-03-03", end: "2026-03-03" });
    expect(span({ startDate: "", dueDate: "" })).toBeNull();
  });
  it("lays a month out in whole weeks starting Monday", () => {
    const g = monthGrid("2026-03-15");
    expect(g.length % 7).toBe(0);
    expect(g[0]).toBe("2026-02-23");
    expect(g.at(-1)).toBe(addDays(g[0]!, g.length - 1));
  });
  it("tolerates a broken stored view config", () => {
    expect(parseConfig("not json").group).toBe("status");
    expect(parseConfig('{"group":"label","filters":{"q":"x"}}').filters.status).toEqual([]);
  });
  it("joins labels and counters onto tasks", () => {
    const [t] = decorate([task("1")], { labelLinks: [{ taskId: "1", key: "l" }], counts: [{ taskId: "1", subtasks: 2, subtasksDone: 1, checklist: 0, checklistDone: 0, comments: 3 }] });
    expect(t).toMatchObject({ labelIds: ["l"], subtasks: 2, comments: 3 });
  });
});
