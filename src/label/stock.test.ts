import { describe, expect, it } from "vitest";
import { copiesIn, freePlaces, jobsFor, mostLabels, onSheet, sheetsFor, spotOf } from "./place";
import { cornerOf, divided, papers, placesOn, problemsOf, stockOf, stocks } from "./stock";

describe("label sheets", () => {
  it("all fit on their paper without overlapping", () => {
    for (const stock of stocks) expect([stock.id, problemsOf(stock)]).toEqual([stock.id, []]);
    expect(new Set(stocks.map((stock) => stock.id)).size).toBe(stocks.length);
  });

  it("have the margins that makers print in their data sheets", () => {
    const sheet = stockOf("a4-21");
    expect(sheet.left).toBeCloseTo(7.25, 2);
    expect(sheet.top).toBeCloseTo(15.15, 2);
    const letter = stockOf("us-30");
    expect(letter.left / 25.4).toBeCloseTo(0.1875, 3);
    expect(letter.top / 25.4).toBeCloseTo(0.5, 3);
  });

  it("put the places row by row", () => {
    const sheet = stockOf("a4-21");
    expect(cornerOf(sheet, 0)).toEqual({ x: sheet.left, y: sheet.top });
    expect(cornerOf(sheet, 4).x).toBeCloseTo(sheet.left + 66, 5);
    expect(cornerOf(sheet, 4).y).toBeCloseTo(sheet.top + 38.1, 5);
  });

  it("divide plain paper evenly", () => {
    const sheet = divided("x", papers.a4, 2, 4, 10, 4);
    expect(sheet.w).toBeCloseTo(93, 5);
    expect(sheet.h).toBeCloseTo(66.25, 5);
    expect(sheet.left).toBeCloseTo(10, 5);
  });

  it("say what does not add up in a sheet of your own", () => {
    const own = stockOf("a4-21");
    expect(problemsOf({ ...own, cols: 4 })).toEqual([{ text: "The labels are {count} mm wider than the paper.", values: { count: 58.8 } }]);
    expect(problemsOf({ ...own, across: 40 })[0].text).toContain("overlap");
    expect(problemsOf({ ...own, w: Number.NaN })).toHaveLength(1);
    expect(problemsOf({ ...own, left: -1 })[0].text).toContain("outside");
  });
});

describe("placing labels", () => {
  const rows = [
    { id: 1, cells: ["Rae", "2"] },
    { id: 2, cells: ["Tom", ""], off: true },
    { id: 3, cells: ["Lee", "0"] },
    { id: 4, cells: ["Ito", ""] },
  ];

  it("repeats rows by a fixed number or by a column", () => {
    expect(jobsFor(rows, 2, null).jobs.map((job) => job.row.id)).toEqual([1, 1, 3, 3, 4, 4]);
    expect(jobsFor(rows, 2, 1).jobs.map((job) => job.row.id)).toEqual([1, 1, 4]);
    const many = Array.from({ length: 30 }, (_, index) => ({ id: index + 1, cells: ["x"] }));
    expect([jobsFor(many, 1000, null).jobs.length, jobsFor(many, 1000, null).left]).toEqual([mostLabels, 10_000]);
  });

  it("reads numbers of copies as people write them", () => {
    expect(["", "3", " 4 ", "2.0", "0", "many", "-1"].map(copiesIn)).toEqual([1, 3, 4, 2, 0, 1, 1]);
    expect(["3 pcs.", "12×", "٣", "2,5 kg", "0 left", "Box 7", "5000"].map(copiesIn)).toEqual([3, 12, 3, 2, 0, 1, 1000]);
  });

  it("leaves used places out, on the first sheet only", () => {
    const sheet = stockOf("a4-10");
    const free = freePlaces(sheet, [0, 1, 4]);
    expect(free).toEqual([2, 3, 5, 6, 7, 8, 9]);
    expect(spotOf(0, sheet, free)).toEqual({ sheet: 0, place: 2 });
    expect(spotOf(6, sheet, free)).toEqual({ sheet: 0, place: 9 });
    expect(spotOf(7, sheet, free)).toEqual({ sheet: 1, place: 0 });
    expect(sheetsFor(7, sheet, free)).toBe(1);
    expect(sheetsFor(18, sheet, free)).toBe(3);
    expect(sheetsFor(0, sheet, free)).toBe(0);
  });

  it("agrees with itself about which label is where", () => {
    const sheet = stockOf("a4-10");
    const free = freePlaces(sheet, [3, 9]);
    const all = [0, 1, 2].flatMap((page) => onSheet(page, 20, sheet, free).map(({ place, index }) => ({ page, place, index })));
    expect(all.map(({ index }) => index)).toEqual(Array.from({ length: 20 }, (_, index) => index));
    for (const { page, place, index } of all) expect(spotOf(index, sheet, free)).toEqual({ sheet: page, place });
  });

  it("treats a sheet with nothing left as a new one", () => {
    const sheet = stockOf("a4-4");
    expect(freePlaces(sheet, Array.from({ length: placesOn(sheet) }, (_, place) => place))).toHaveLength(4);
  });
});
