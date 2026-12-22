import { describe, expect, it } from "vitest";
import { readLength, readNumber } from "./read";

describe("numbers as people type them", () => {
  it("takes commas and points", () => {
    expect(readNumber("12,5")).toBe(12.5);
    expect(readNumber(" 12.5 ")).toBe(12.5);
    expect(readNumber("1 200")).toBe(1200);
    expect(readNumber("-3")).toBe(-3);
    for (const wrong of ["", "-", "12 mm", "1.2.3", "Infinity", "1e3"]) expect(readNumber(wrong)).toBeUndefined();
  });

  it("turns inches and centimetres into millimetres", () => {
    expect(readLength("2 in")).toBeCloseTo(50.8, 5);
    expect(readLength('2.625"')).toBeCloseTo(66.675, 5);
    expect(readLength("1,5 cm")).toBe(15);
    expect(readLength("38.1mm")).toBeCloseTo(38.1, 5);
    expect(readLength("38.1")).toBeCloseTo(38.1, 5);
    for (const wrong of ["in", "2 ft", "two", "2 in 3"]) expect(readLength(wrong)).toBeUndefined();
  });
});
