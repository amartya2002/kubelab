import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const src = dirname(fileURLToPath(import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(path) ? [path] : [];
  });
}

const importsOf = (file: string) => [...readFileSync(file, "utf8").matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((m) => m[1]!);
const isTest = (file: string) => /\.test\.tsx?$/.test(file) || file.endsWith("setup-tests.ts");
const files = sourceFiles(src).filter((file) => !isTest(file));
const rel = (file: string) => relative(src, file).split("/");

describe("frontend structure: src/{features,shared} plus the entry files", () => {
  it("keeps only the entry files and the two source folders at the top of src", () => {
    const allowed = new Set(["app.tsx", "main.tsx", "index.css", "jsdom.d.ts", "setup-tests.ts", "features", "shared", "app.test.tsx", "architecture.test.ts"]);
    expect(readdirSync(src).filter((entry) => !allowed.has(entry))).toEqual([]);
  });

  it("gives every feature the same shape: features/<feature>/<pages|components|hooks|lib|api>/<file>", () => {
    const layers = ["pages", "components", "hooks", "lib", "api"];
    const offenders = files.map(rel).filter((parts) => parts[0] === "features").filter((parts) => parts.length !== 4 || !layers.includes(parts[2]!)).map((parts) => parts.join("/"));
    expect(offenders).toEqual([]);
  });

  it("keeps shared/ free of any feature, so it can be lifted into another project", () => {
    const offenders = files
      .filter((file) => rel(file)[0] === "shared")
      .flatMap((file) => importsOf(file).filter((spec) => spec.startsWith("@/features/")).map((spec) => `${relative(src, file)} → ${spec}`));
    expect(offenders).toEqual([]);
  });

  it("lets a feature reach into another only through the links listed here", () => {
    // conversations attach and create artifacts; activity links to employee profiles; feedback sends posts to work boards (transfer dialogs); the shell lazy-loads the assistant and prefetches the likeliest pages.
    // learning owns study progress, XP and shared study widgets used by every track; home summarizes the DSA and system design tracks.
    const allowed: Record<string, string[]> = { activity: ["employees"], conversations: ["artifacts"], feedback: ["work"], shell: ["assistant", "dashboard", "feedback"], assistant: ["conversations"], dsa: ["learning"], "system-design": ["learning"], questions: ["learning"], home: ["learning", "dsa", "system-design"] };
    const offenders = files
      .filter((file) => rel(file)[0] === "features")
      .flatMap((file) => {
        const own = rel(file)[1]!;
        return importsOf(file)
          .map((spec) => /^@\/features\/([a-z-]+)\//.exec(spec)?.[1])
          .filter((other): other is string => !!other && other !== own && !(allowed[own] ?? []).includes(other))
          .map((other) => `${relative(src, file)} → features/${other}`);
      });
    expect(offenders).toEqual([]);
  });
});
