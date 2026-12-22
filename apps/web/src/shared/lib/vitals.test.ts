import { describe, expect, it } from "vitest";
import { routeLabel } from "./vitals";

describe("routeLabel", () => {
  it("removes ids and keeps the screen", () => {
    expect(routeLabel("/w/ten_01m733ptebfg3ent9s2hbhetfr/inbox")).toBe("/w/:id/inbox");
    expect(routeLabel("/w/ten_01m733ptebfg3ent9s2hbhetfr/work/brd_01m733ptfvm6bp5zvs8k1jsqtt")).toBe("/w/:id/work/:id");
    expect(routeLabel("/login")).toBe("/login");
    expect(routeLabel("/")).toBe("/");
  });
});
