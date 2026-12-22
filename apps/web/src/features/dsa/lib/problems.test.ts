import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { vizSpec } from "./viz-registry";
import { PROBLEMS } from "./problems";
import { PATTERNS } from "./problem-types";

describe("problem catalog", () => {
  it("has unique ids and LeetCode numbers", () => {
    expect(new Set(PROBLEMS.map((p) => p.id)).size).toBe(PROBLEMS.length);
    expect(new Set(PROBLEMS.map((p) => p.n)).size).toBe(PROBLEMS.length);
  });
  it("uses known patterns and complete content", () => {
    const problems: string[] = [];
    for (const p of PROBLEMS) {
      if (!PATTERNS.includes(p.pattern)) problems.push(`${p.id}: unknown pattern`);
      if (p.hints.length < 2) problems.push(`${p.id}: needs >= 2 hints`);
      if (p.approach.length < 2) problems.push(`${p.id}: needs >= 2 approach steps`);
      if (p.examples.length < 1) problems.push(`${p.id}: needs an example`);
      if (p.pitfalls.length < 1) problems.push(`${p.id}: needs a pitfall`);
      if (p.statement.length <= 30) problems.push(`${p.id}: statement too short`);
      if (p.insight.length <= 20) problems.push(`${p.id}: insight too short`);
    }
    expect(problems).toEqual([]);
  });
  it("only references visualizations that exist", () => {
    for (const p of PROBLEMS) if (p.viz) expect(vizSpec(p.viz), `${p.id} → ${p.viz}`).toBeDefined();
  });
  it("passes its own executable tests", () => {
    const script = fileURLToPath(new URL("./problems-check.py", import.meta.url));
    for (const p of PROBLEMS) expect(p.tests.length, `${p.id} needs tests`).toBeGreaterThanOrEqual(1);
    let out = "";
    try {
      out = execFileSync("python3", ["-I", script], { input: JSON.stringify(PROBLEMS), encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], timeout: 60000 });
    } catch (e) {
      const err = e as { stdout?: string; stderr?: string };
      throw new Error(`${err.stdout ?? ""}${err.stderr ?? ""}`);
    }
    expect(out).toContain("0 failure");
  });
  it("ships Python that at least compiles", () => {
    const dir = mkdtempSync(join(tmpdir(), "kl-problems-"));
    const files: string[] = [];
    for (const p of PROBLEMS) for (const [kind, code] of [["sol", p.code], ["brute", p.brute?.code]] as const) {
      if (!code) continue;
      const f = join(dir, `${p.id.replace(/-/g, "_")}_${kind}.py`);
      writeFileSync(f, code);
      files.push(f);
    }
    expect(() => execFileSync("python3", ["-I", "-m", "py_compile", ...files], { stdio: "pipe" })).not.toThrow();
  });
});
