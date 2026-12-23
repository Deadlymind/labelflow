import { test, expect } from "vitest";
import {
  sheet,
  layout,
  mergeLine,
  printRows,
  searchFilter,
  sourceOrder,
} from "./labels";
test("row cleanup preserves leading zeroes and removes blanks", () => {
  expect(sheet([["id", "name"], [], ["001"]]).rows).toEqual([["001", ""]]);
  expect(() => sheet([[]])).toThrow();
});
test("label geometry leaves exact margins", () => {
  const m = layout("Labels", false, 12, 3),
    pos = m.xy(23);
  expect(pos.x + m.cellW).toBeCloseTo(198);
  expect(pos.y + m.cellH).toBeCloseTo(285);
  expect(layout("Certificates", false, 10, 0).width).toBe(297);
});
test("pre-cut labels have fixed pitch regardless of custom margins", () => {
  const letter = layout("Labels", false, 24, 10, "letter");
  expect(letter.width).toBeCloseTo(215.9);
  expect(letter.count).toBe(30);
  expect(letter.xy(0).y).toBeCloseTo(12.7);
  expect(letter.xy(1).x - letter.xy(0).x).toBeCloseTo(69.85);
  expect(letter.xy(29).y + letter.cellH).toBeCloseTo(266.7);
  const a4 = layout("Labels", true, 10, 10, "a4");
  expect(a4.count).toBe(21);
  expect(a4.xy(0).x).toBeCloseTo(7.25);
  expect(a4.xy(20).y + a4.cellH).toBeCloseTo(281.85);
  expect(layout("Labels", false, 0, 0, "shipping").cellW).toBe(101.6);
  expect(layout("Certificates", false, 10, 0, "letter").count).toBe(1);
});
test("merge text is literal and replacement values are never expanded", () => {
  expect(mergeLine("{2} / {1}-{3}", ["001", "$&{1}"])).toBe("$&{1} / 001-");
});
test("sorting filtered rows is numeric, reversible and non-destructive", () => {
  const rows = [
    ["10", "A"],
    ["2", "A"],
    ["2", "B"],
    ["2", "A"],
  ];
  const order = { ...sourceOrder, sort: 0, unique: true, query: " a " };
  expect(printRows(rows, order)).toEqual([rows[1], rows[0]]);
  expect(printRows(rows, { ...order, reverse: true })).toEqual(
    rows.slice(0, 2),
  );
  expect(printRows(rows, sourceOrder)).toEqual(rows);
  expect(rows[0][0]).toBe("10");
});
test("ragged input is padded and excessive data is rejected intact", () => {
  expect(sheet([["A"], ["01", "02"]]).headers).toEqual(["A", "Column 2"]);
  expect(() => sheet([["A"], Array(81).fill("x")])).toThrow();
  expect(() => sheet([["A"], ["a".repeat(251)]])).toThrow();
});
test("only missing headers are marked for localization", () => {
  const data = sheet([["Column 1", "", "Role"], ["Guest", "001", "Host"]]);
  expect(data.headers).toEqual(["Column 1", "Column 2", "Role"]);
  expect(data.generated).toEqual([false, true, false]);
  expect(data.rows).toEqual([["Guest", "001", "Host"]]);
});
test("filtering follows the selected language and preserves cell text", () => {
  const rows = [["IŞIK"], ["İpek"]];
  expect(printRows(rows, { ...sourceOrder, query: "ışık" }, "tr")).toEqual([
    ["IŞIK"],
  ]);
  expect(printRows(rows, { ...sourceOrder, query: "ipek" }, "tr")).toEqual([
    ["İpek"],
  ]);
});
test("sample searches keep matching rows through translation and sorting", () => {
  const en = [["3", "Speaker"], ["1", "Guest"], ["2", "Speaker"]];
  const ar = [["3", "متحدثة"], ["1", "ضيف"], ["2", "متحدثة"]];
  const order = { ...sourceOrder, ...searchFilter(" Speaker ", "en", en) };
  expect(order.query).toBe(" Speaker ");
  expect(printRows(ar, order, "ar")).toEqual([ar[0], ar[2]]);
  const sorted = { ...order, sort: 0, unique: true };
  expect(printRows(ar, sorted, "ar")).toEqual([ar[2], ar[0]]);
  const edited = { ...sorted, ...searchFilter("ضيف", "ar", ar) };
  expect(printRows(en, edited, "en")).toEqual([en[1]]);
  expect(printRows(ar, { ...edited, ...sourceOrder }, "ar")).toEqual(ar);
});
test("sample misses stay empty and imported searches use literal data", () => {
  const en = [["Speaker"], ["Guest"]];
  const ar = [["متحدثة"], ["ضيف"]];
  const miss = { ...sourceOrder, ...searchFilter("ضيف", "en", en) };
  expect(printRows(ar, miss, "ar")).toEqual([]);
  const clear = { ...miss, ...searchFilter("", "ar", ar) };
  expect(printRows(ar, clear, "ar")).toEqual(ar);
  const imported = { ...sourceOrder, ...searchFilter("Speaker", "en") };
  expect(printRows([["ضيف"], ["Speaker"]], imported, "ar")).toEqual([
    ["Speaker"],
  ]);
});
