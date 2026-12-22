import { mkdirSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { VIZ } from "./viz-registry";

describe("visualization traces", () => {
  for (const spec of Object.values(VIZ)) {
    it(`${spec.id} produces a well-formed trace`, () => {
      const data = spec.run(spec.input?.value ?? "");
      expect(data.frames.length).toBeGreaterThan(2);
      expect(data.frames.length).toBeLessThanOrEqual(400);
      const anchors = new Set<string>();
      data.code.forEach((l, i) => { const m = /#\s*@([\w-]+)\s*$/.exec(l); if (m) anchors.add(m[1]!); void i; });
      for (const f of data.frames) {
        expect(f.cap.length).toBeGreaterThan(5);
        expect(f.scenes.length).toBeGreaterThan(0);
        const lines = f.line === undefined ? [] : Array.isArray(f.line) ? f.line : [f.line];
        for (const sc of f.scenes) {
          const ids = sc.t === "array" ? sc.cells.map((c) => c.k) : sc.t === "diagram" ? sc.nodes.map((n) => n.k) : sc.t === "stack" ? sc.items.map((c) => c.k) : [];
          const keyed = ids.filter((k) => k !== undefined);
          expect(new Set(keyed).size, `duplicate keys in ${spec.id}: ${f.cap}`).toBe(keyed.length);
        }
        for (const l of lines) if (typeof l === "string") expect(anchors.has(l), `unknown code anchor "${l}"`).toBe(true);
      }
    });
    it(`${spec.id} survives hostile or empty input`, () => {
      for (const input of ["", "   ", "abc", "-1 -1 -1", "999999999 1", "1 ".repeat(100)]) expect(() => spec.run(input)).not.toThrow();
    });
  }
  it("writes a sample page for manual inspection", async () => {
    const dir = process.env.VIZ_OUT;
    if (!dir) return;
    mkdirSync(dir, { recursive: true });
    const { VIZ_STANDALONE } = await import("./viz-standalone");
    for (const spec of Object.values(VIZ)) writeFileSync(`${dir}/${spec.id}.html`, VIZ_STANDALONE(spec));
  });
});
