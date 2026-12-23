import { describe, expect, it } from "vitest";
import { amountIn, numberReader, readLength, readNumber, readWhole } from "./read";

describe("numbers as people type them", () => {
  it("takes commas and points", () => {
    expect(readNumber("12,5")).toBe(12.5);
    expect(readNumber(" 12.5 ")).toBe(12.5);
    expect(readNumber("1 200")).toBe(1200);
    expect(readNumber("-3")).toBe(-3);
    for (const wrong of ["", "-", "12 mm", "1.2.3", "Infinity", "1e3"]) expect(readNumber(wrong)).toBeUndefined();
  });

  it("takes the digits of every keyboard", () => {
    expect(readNumber("١٢٫٥")).toBe(12.5);
    expect(readNumber("۱۲")).toBe(12);
    expect(readNumber("१२.५")).toBe(12.5);
    expect(readNumber("১২")).toBe(12);
    expect(readNumber("１２．５")).toBe(12.5);
    expect(readLength("６３．５ｍｍ")).toBe(63.5);
  });

  it("reads back the negative numbers that a page writes", () => {
    for (const language of ["en", "de", "ar", "ur", "sv", "fr"]) {
      const written = new Intl.NumberFormat(language, { maximumFractionDigits: 2, useGrouping: false, numberingSystem: "latn" }).format(-12.5);
      expect(readNumber(written)).toBe(-12.5);
      expect(readLength(written)).toBe(-12.5);
    }
  });

  it("turns inches and centimetres into millimetres", () => {
    expect(readLength("2 in")).toBeCloseTo(50.8, 5);
    expect(readLength('2.625"')).toBeCloseTo(66.675, 5);
    expect(readLength("1,5 cm")).toBe(15);
    expect(readLength("38.1mm")).toBeCloseTo(38.1, 5);
    expect(readLength("38.1")).toBeCloseTo(38.1, 5);
    for (const wrong of ["in", "2 ft", "two", "2 in 3"]) expect(readLength(wrong)).toBeUndefined();
  });

  it("reads the sizes on American packs", () => {
    // Avery 5160 is 2 5/8" wide: 2.625 × 25.4.
    for (const text of ["2 5/8 in", '2 5/8"', "2-5/8 in", "2⅝ in", "2 ⅝ in"]) expect(readLength(text)).toBeCloseTo(66.675, 5);
    expect(readLength('1/2"')).toBeCloseTo(12.7, 5);
    expect(readLength("½ in")).toBeCloseTo(12.7, 5);
    for (const wrong of ["2/0 in", "1/2/3 in", "5/ in"]) expect(readLength(wrong)).toBeUndefined();
  });

  it("takes three digits after a sign for thousands where only whole numbers count", () => {
    expect(["1,000", "1.000", "1,000,000", "12", "-1.000"].map(readWhole)).toEqual([1000, 1000, 1_000_000, 12, -1000]);
    expect(["1,5", "0.500", "1,00", "1,000.5"].map(readWhole)).toEqual([1.5, 0.5, 1, undefined]);
  });
});

describe("numbers in cells", () => {
  it("finds the one number with what stands around it", () => {
    expect(amountIn("€ 1,200")).toEqual({ before: "€", digits: "1,200", after: "", minus: false });
    expect(amountIn("-€5")).toEqual({ before: "€", digits: "5", after: "", minus: true });
    expect(amountIn("A-5")).toEqual({ before: "A-", digits: "5", after: "", minus: false });
    expect(amountIn("No.5 pcs")).toEqual({ before: "No.", digits: "5", after: "pcs", minus: false });
    for (const none of ["3x5", "1/2", "12 34", "abc", ""]) expect(amountIn(none)).toBeUndefined();
  });

  it("learns from the other cells what a point or a comma means", () => {
    const read = (...cells: string[]) => cells.map(numberReader(cells).read);
    expect(read("1.500", "12,5")).toEqual([1500, 12.5]);
    expect(read("1,500", "12,5")).toEqual([1.5, 12.5]);
    expect(read("1.500", "900")).toEqual([1500, 900]);
    expect(read("1,234,567", "1,500", "2.5")).toEqual([1_234_567, 1500, 2.5]);
    expect(read("€ 9.50", "€ 1,200.00")).toEqual([9.5, 1200]);
  });
});
