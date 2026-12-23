import { describe, expect, it } from "vitest";
import { columnAt, compile, fieldsOf, missingFields, numberAt, renameField } from "./fields";

const columns = ["Name", "Street", "Second line", "City"];

describe("texts with columns", () => {
  it("fills in values, whatever the case of the name", () => {
    expect(compile("{name} from {CITY}, no. {#}", columns)(["Rae", "", "", "Oslo"], "007")).toBe("Rae from Oslo, no. 007");
  });

  it("drops a line whose columns are all empty and keeps the others", () => {
    const fill = compile("{Name}\n{Second line}\n\n{City}", columns);
    expect(fill(["Rae", "", " ", "Oslo"], "1")).toBe("Rae\n\nOslo");
    expect(fill(["Rae", "", "c/o Lee", "Oslo"], "1")).toBe("Rae\nc/o Lee\n\nOslo");
  });

  it("leaves unknown names and lonely braces alone", () => {
    expect(compile("{Colour} {Name} {", columns)(["Rae"], "1")).toBe("{Colour} Rae {");
    expect(missingFields("{Colour} {name} {#}", columns)).toEqual(["Colour"]);
  });

  it("finds a column by its name, whatever its case", () => {
    expect([columnAt(columns, "street"), columnAt(columns, " City "), columnAt(columns, "Colour"), columnAt(columns, null), columnAt(columns, undefined)]).toEqual([1, 3, -1, -1, -1]);
  });

  it("never fills in twice", () => {
    expect(compile("{Name}", columns)(["{City}", "", "", "Oslo"], "1")).toBe("{City}");
  });

  it("lists each column once and follows a new name", () => {
    expect(fieldsOf("{Name} {name} {City}")).toEqual(["Name", "City"]);
    expect(renameField("{name}, {City}", "Name", "Guest")).toBe("{Guest}, {City}");
  });
});

describe("running numbers", () => {
  it("counts with steps and leading zeros", () => {
    expect([0, 1, 2].map((index) => numberAt({ start: 98, step: 1, digits: 3 }, index))).toEqual(["098", "099", "100"]);
    expect(numberAt({ start: 10, step: -5, digits: 2 }, 3)).toBe("-05");
  });
});
