import { describe, expect, it } from "vitest";
import { point, type TextPart } from "./design";
import { settingOf } from "./draw";
import { shapes } from "./text";

const part: TextPart = { id: "a", x: 0, y: 0, w: 200, h: 40, kind: "text", text: "{Name}", font: "narrow", size: 30, weight: 900, colour: "#000000", align: "left", stand: "top", wrap: false };
/** A pretend typeface: every letter is half as wide as it is tall. */
const ruler = () => (text: string) => text.length / 2;

describe("a typeface that steps in for another", () => {
  it("is set as tall as the one that was chosen", () => {
    const own = settingOf(part, "Leila Santos", ruler);
    const other = settingOf(part, "Bùi Thị Hoa", ruler);
    expect([own.font, other.font]).toEqual(["narrow", "narrowToo"]);
    expect(own.size).toBeCloseTo(30 * point, 5);
    expect(other.size * shapes.narrowToo.cap).toBeCloseTo(own.size * shapes.narrow.cap, 5);
  });

  it("is still counted in the points that were asked for", () => {
    for (const name of ["Leila Santos", "Bùi Thị Hoa"]) {
      expect(settingOf(part, name, ruler)).toMatchObject({ shrunk: false, points: expect.closeTo(30, 5) });
      const tight = settingOf({ ...part, w: 20 }, name, ruler);
      expect(tight.shrunk).toBe(true);
      expect(tight.points).toBeLessThan(30);
    }
  });

  it("stops at the same smallest size", () => {
    for (const name of ["Leila Santos", "Bùi Thị Hoa"]) expect(settingOf({ ...part, w: 1 }, name, ruler)).toMatchObject({ spills: true, points: expect.closeTo(4, 5) });
  });
});
