import { describe, expect, it } from "vitest";
import { partAt, partsIn } from "./hit";
import { template } from "./templates";

const names = (parts: readonly { id: string }[]) => parts.map((part) => part.id);

describe("finding a part", () => {
  const certificate = template("certificate");

  it("looks through a frame, but finds its line", () => {
    expect(partAt(certificate, 148, 115, 1)?.id).toBe("name");
    expect(partAt(certificate, 148, 84, 1)).toBeUndefined();
    expect(partAt(certificate, 12, 100, 1)?.id).toBe("frame");
  });

  it("takes the uppermost part, and the chosen one before that", () => {
    const label = template("product");
    expect(partAt(label, 80, 45, 1)?.id).toBe("weight");
    expect(partAt(label, 80, 45, 1, new Set(["patch"]))?.id).toBe("patch");
  });

  it("reaches for thin lines", () => {
    const label = template("product");
    expect(partAt(label, 40, 11.2, 0.4)).toBeUndefined();
    expect(partAt(label, 40, 11.2, 1)?.id).toBe("rule");
  });

  it("catches what a frame touches, and boxes only as a whole", () => {
    const badge = template("badge");
    expect(names(partsIn(badge, { x: 50, y: 5, w: 20, h: 30 }))).toEqual(["event", "number", "name"]);
    expect(names(partsIn(badge, { x: -1, y: -1, w: 95, h: 19 }))).toEqual(["band", "event", "number"]);
  });
});
