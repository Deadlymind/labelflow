import { describe, expect, it } from "vitest";
import { readsLeftwards, setText, shapes, wrapLine } from "./text";

/** A pretend typeface: every letter is half as wide as it is tall. */
const measure = (text: string) => text.length / 2;
const wish = { text: "Plum and pepper", font: "plain", size: 10, w: 100, h: 20, wrap: false, stand: "top" } as const;

describe("breaking lines", () => {
  it("breaks between words and keeps long words whole", () => {
    expect(wrapLine("Plum and pepper", 4, measure)).toEqual(["Plum and", "pepper"]);
    expect(wrapLine("Gooseberries are", 2, measure)).toEqual(["Gooseberries", "are"]);
    expect(wrapLine("", 2, measure)).toEqual([""]);
  });

  it("breaks Japanese between signs, but not before a full stop", () => {
    expect(wrapLine("柚子と生姜。", 2.5, measure)).toEqual(["柚子と生姜。"]);
    expect(wrapLine("柚子と生姜のジャム", 2, measure)).toEqual(["柚子と生", "姜のジャ", "ム"]);
  });
});

describe("setting text", () => {
  it("keeps the size when there is room", () => {
    const set = setText(wish, measure, 1);
    expect(set).toMatchObject({ size: 10, lines: ["Plum and pepper"], shrunk: false, spills: false });
    expect(set.first).toBeCloseTo(shapes.plain.cap * 10, 5);
  });

  it("makes one line smaller until it fits", () => {
    const set = setText({ ...wish, w: 30 }, measure, 1);
    expect(set.size).toBeCloseTo(4, 5);
    expect(set).toMatchObject({ shrunk: true, spills: false });
  });

  it("stops at the smallest readable size and says so", () => {
    expect(setText({ ...wish, w: 5 }, measure, 1.4)).toMatchObject({ size: 1.4, spills: true });
  });

  it("wraps first and shrinks only when the lines do not fit", () => {
    const roomy = setText({ ...wish, wrap: true, w: 45, h: 30 }, measure, 1);
    expect(roomy).toMatchObject({ size: 10, lines: ["Plum and", "pepper"], spills: false });
    const tight = setText({ ...wish, wrap: true, w: 45, h: 12 }, measure, 1);
    expect(tight.size).toBeLessThan(10);
    expect(tight.spills).toBe(false);
  });

  it("stands at the top, in the middle or at the foot", () => {
    const cap = shapes.plain.cap * 10;
    expect(setText({ ...wish, stand: "middle" }, measure, 1).first).toBeCloseTo((20 - cap) / 2 + cap, 5);
    expect(setText({ ...wish, stand: "bottom" }, measure, 1).first).toBeCloseTo(20 - shapes.plain.drop * 10, 5);
  });
});

it("finds the reading direction by the first letter", () => {
  expect(readsLeftwards("250 غ")).toBe(true);
  expect(readsLeftwards("Quince سفرجل")).toBe(false);
  expect(readsLeftwards("2000", true)).toBe(true);
});
