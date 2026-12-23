import { describe, expect, it } from "vitest";
import { copiesIn, freePlaces, jobsFor, mostLabels, onSheet, sheetsFor, spotOf } from "./place";
import { cornerOf, divided, edgeOf, papers, placesOn, problemsOf, round, stockOf, stocks } from "./stock";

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
    for (const [codes, left, top] of [["L7162", 4.65, 12.9], ["3475", 0, 4.5], ["3474", 0, 0.5], ["3422", 0, 8.5], ["3425", 0, 6], ["3424", 0, 4.5], ["3427", 0, 0.5]] as const) {
      const one = stocks.find((stock) => stock.codes === codes);
      expect([codes, one && round(one.left), one && round(one.top)]).toEqual([codes, left, top]);
    }
  });

  it("know how close they come to the edge, where printers leave the paper white", () => {
    expect(edgeOf(stockOf("a4-21"))).toBeCloseTo(7.25, 2);
    expect(edgeOf(stockOf("a4-24-37"))).toBeCloseTo(0, 5);
    // The last label can come closer than the first one does.
    expect(edgeOf({ ...stockOf("a4-21"), left: 9 })).toBeCloseTo(5.5, 5);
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
    // The column of article numbers by mistake: every label beyond the limit is counted, none is made.
    const wrong = jobsFor([{ id: 1, cells: ["4006381333931"] }], 1, 0);
    expect([wrong.jobs.length, wrong.left]).toEqual([mostLabels, 4_006_381_313_931]);
  });

  const read = (...cells: string[]) => cells.map((cell) => copiesIn(cells)(cell));
  const counts = (...cells: string[]) => read(...cells).map(({ count, guess }) => (guess ? `${count}?` : count));
  it("reads numbers of copies as people write them", () => {
    expect(counts("", "3", " 4 ", "2.0", "0", "3 pcs.", "12×", "x5", "٣", "0 left", "Box 7", "2000")).toEqual([1, 3, 4, 2, 0, 3, 12, 5, 3, 0, 7, 2000]);
  });

  it("takes three digits after a point or comma for thousands, unless the column shows that they are not", () => {
    for (const [cell, count] of [["1,000", 1000], ["1.000", 1000], ["10.000", 10_000], ["1.500,00", 1500], ["1,500.00", 1500], ["1 000", 1000], ["1'000", 1000], ["1.000.000", 1_000_000]] as const) expect([cell, ...counts(cell)]).toEqual([cell, count]);
    expect(counts("1.000", "500")).toEqual([1000, 500]);
    // A program that writes every number with three decimals.
    expect(counts("1.000", "0.000", "12.000")).toEqual([1, 0, 12]);
    expect(counts("2,000", "1,5")).toEqual([2, "1?"]);
    // Where nothing shows it, the page says how it was read.
    expect(read("1.000")[0].thousands).toBe(true);
    expect(read("1.000", "500")[0].thousands).toBe(false);
  });

  it("prints one label and says so when a cell holds no number of copies", () => {
    expect(counts("3x5", "many", "-2", "1/2", "10-20")).toEqual(["1?", "1?", "1?", "1?", "1?"]);
    expect(counts("2,5 kg", "0.4")).toEqual(["2?", "1?"]);
    const run = jobsFor([{ id: 1, cells: ["Rae", "3x5"] }, { id: 2, cells: ["Tom", "lots"], off: true }, { id: 3, cells: ["Ito", "1.000"] }], 1, 1);
    expect(run.guesses.map(({ row, cell, count }) => [row.id, cell, count])).toEqual([[1, "3x5", 1]]);
    expect([run.jobs.length, run.thousands?.row.id]).toEqual([1001, 3]);
  });

  it("reads a column the same way while a filter is on", () => {
    const rows = ["1.000", "0.500", "2.000"].map((cell, index) => ({ id: index + 1, cells: [cell] }));
    expect(jobsFor(rows.slice(0, 1), 1, 0, rows).jobs).toHaveLength(1);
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
