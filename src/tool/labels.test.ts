import { test, expect } from "vitest";
import { sheet, layout } from "./labels";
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
