import { describe, expect, it } from "vitest";
import { marksOn, overAt, overEdge } from "./cutting";
import type { Design, Part } from "./design";
import { drawLabel, prepare } from "./draw";
import { pdfPen } from "./pdf";
import { divided, papers, stockOf } from "./stock";
import { template } from "./templates";

const badges = stockOf("a4-badges");

describe("marks for the cut", () => {
  it("stand in the margins, in line with every edge", () => {
    // Two columns of 93 mm and four rows of 66.25 mm, 10 mm from the edge of the paper and 4 mm apart.
    const marks = marksOn(badges);
    const upright = marks.filter(([from, to]) => from[0] === to[0]);
    const flat = marks.filter(([from, to]) => from[1] === to[1]);
    expect([...new Set(upright.map(([from]) => from[0]))]).toEqual([10, 103, 107, 200]);
    expect([...new Set(flat.map(([from]) => from[1]))]).toEqual([10, 76.25, 80.25, 146.5, 150.5, 216.75, 220.75, 287]);
    // They end half a millimetre before the colour that runs over the edge.
    expect(upright.slice(0, 2).map(([from, to]) => [from[1], to[1]])).toEqual([[2.5, 7.5], [289.5, 294.5]]);
    expect(flat.slice(0, 2).map(([from, to]) => [from[0], to[0]])).toEqual([[2.5, 7.5], [202.5, 207.5]]);
    expect(marks).toHaveLength(24);
  });

  it("are left out where nothing is cut or where no printer could reach them", () => {
    expect(["a4-21", "a4-whole", "roll-57x32"].map((id) => marksOn(stockOf(id)))).toEqual([[], [], []]);
    expect(marksOn(divided("x", papers.a4, 2, 4, 6, 4))).toEqual([]);
    // Labels side by side share their edges.
    expect(marksOn(divided("x", papers.a4, 2, 2, 10, 0))).toHaveLength((3 + 3) * 2);
  });
});

describe("colour that runs over the edge", () => {
  it("takes no more than half of the gap to the next label", () => {
    expect(overAt(badges, 0)).toEqual({ left: 2, top: 2, right: 2, bottom: 2 });
    const close = divided("x", papers.a4, 3, 3, 10, 1);
    expect(overAt(close, 0)).toEqual({ left: 2, top: 2, right: 0.5, bottom: 0.5 });
    expect(overAt(close, 4)).toEqual({ left: 0.5, top: 0.5, right: 0.5, bottom: 0.5 });
    expect(overAt(close, 8)).toEqual({ left: 0.5, top: 0.5, right: 2, bottom: 2 });
    expect(overAt(stockOf("a4-whole"), 0)).toEqual({ left: 0, top: 0, right: 0, bottom: 0 });
  });

  const box = (x: number, y: number, w: number, h: number, more: object = {}) => ({ id: "x", kind: "box", x, y, w, h, fill: "#c5321c", colour: null, thick: 0.3, round: 0, ...more }) as Part;
  const over = (part: Part) => overEdge({ name: "", w: 90, h: 60, parts: [part] }).map(({ x, y, w, h }) => [x, y, w, h])[0];
  it("goes on where a part reaches the edge", () => {
    expect(over(box(0, 0, 90, 17))).toEqual([-2, -2, 94, 19]);
    expect(over(box(0.2, 10, 20, 10))).toEqual([-2, 10, 22.2, 10]);
    expect(over(box(80, 50, 10, 10))).toEqual([80, 50, 12, 12]);
    // It hangs over the edge already, a little or enough.
    expect(over(box(-1, 10, 20, 10))).toEqual([-2, 10, 21, 10]);
    expect(over(box(-5, 10, 20, 10))).toEqual([-5, 10, 20, 10]);
    expect(over({ id: "x", kind: "line", x: 89, y: 0, w: 1, h: 60, colour: "#000000", dash: "solid" })).toEqual([89, -2, 3, 64]);
    expect(over({ id: "x", kind: "picture", x: 0, y: 0, w: 90, h: 60, picture: "p", fit: "cover" })).toEqual([-2, -2, 94, 64]);
  });

  it("leaves alone what would look different on the label", () => {
    for (const part of [box(5, 5, 20, 10), box(0, 0, 90, 60, { colour: "#000000", thick: 1 }), box(0, 0, 90, 60, { fill: null, colour: "#000000" }), box(0, 0, 90, 60, { round: 4 }), box(0, 0, 60, 60, { oval: true })]) {
      expect(over(part)).toEqual([part.x, part.y, part.w, part.h]);
    }
    expect(over({ id: "x", kind: "picture", x: 0, y: 0, w: 90, h: 60, picture: "p", fit: "contain" })).toEqual([0, 0, 90, 60]);
    const design = template("badge", badges);
    // Of the badge, only its red band.
    expect(overEdge(design).filter((part, index) => part !== design.parts[index]).map((part) => part.id)).toEqual(["band"]);
  });

  it("is printed as far as there is room for it, and only where the labels are cut", () => {
    const design: Design = { name: "", w: 90, h: 60, parts: [box(0, 0, 90, 17)] };
    const drawn = (cut: boolean) => {
      const { pen, content } = pdfPen({ text: () => undefined, picture: () => undefined });
      drawLabel(pen, prepare(design, [], cut), { cells: [], number: "1" }, () => () => 0, false, cut ? { left: 2, top: 2, right: 1, bottom: 2 } : undefined);
      return content();
    };
    expect(drawn(true)).toContain("q 1 0 0 1 -2 -2 cm\nq 0 0 93 64 re W n\nq 1 0 0 1 2 2 cm\n");
    // The band itself: two millimetres further up and to the left, and as much wider and higher.
    expect(drawn(true)).toContain("q 1 0 0 1 -2 -2 cm\n0.7725 0.1961 0.1098 rg\n0 0 94 19 re");
    expect(drawn(false)).toContain("q 0 0 90 60 re W n\n");
    expect(drawn(false)).toContain("0 0 90 17 re");
  });
});
