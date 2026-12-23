import { describe, expect, it } from "vitest";
import { LabelError } from "./problem";
import { addRow, arrange, decode, delimiterOf, fileOrder, hasHeader, parseText, pasteCells, removeColumn, renameColumn, setCell, switchRows, tableFrom, tooLong, toCsv, uniqueNames } from "./table";

const unnamed = (number: number) => `Column ${number}`;
const table = (raw: string[][]) => tableFrom(raw, { name: "people.csv", unnamed });
const people = table([
  ["Name", "City"],
  ["Rae", "Oslo"],
  ["Tom", "Zürich"],
  ["Rae", "Oslo"],
]);

describe("reading text", () => {
  it("handles quotes, doubled quotes and line breaks inside cells", () => {
    expect(parseText('Name,Note\r\n"Chen, Rae","says ""hi""\nand leaves"\r\n')).toEqual([
      ["Name", "Note"],
      ["Chen, Rae", 'says "hi"\nand leaves'],
    ]);
  });

  it("finds out what separates the columns", () => {
    expect(delimiterOf("Name;Price\nJam;1,50\nTea;2,20")).toBe(";");
    expect(delimiterOf("Name\tPrice\nJam, red\t1\n")).toBe("\t");
    expect(delimiterOf("Name|City\nRae|Oslo")).toBe("|");
    expect(delimiterOf("Name\nRae")).toBe(",");
  });

  it("follows the line in which a program tells Excel what separates the cells", () => {
    const wanted = [["Name", "Note"], ["Rae", "a, b, c"]];
    expect(parseText("sep=;\r\nName;Note\r\nRae;a, b, c\r\n")).toEqual(wanted);
    expect(parseText("\uFEFFSEP=\t\nName\tNote\nRae\ta, b, c")).toEqual(wanted);
    // Without a second line it is a cell like any other, and so it is in a block that was copied.
    expect(parseText("sep=;")).toEqual([["sep=", ""]]);
    expect(parseText("sep=;\nRae", "\t")).toEqual([["sep=;"], ["Rae"]]);
  });

  it("keeps a quote in the middle of a cell and empty cells at the end", () => {
    expect(parseText('a,5" pipe,\nb,,')).toEqual([
      ["a", '5" pipe', ""],
      ["b", "", ""],
    ]);
  });

  it("takes a quote that never closes for a sign, such as inches", () => {
    const wanted = [["Item", "Size"], ["Pipe", '"2 in'], ["Tube", "3 in"], ["Rod", "5 in"], ["Cap", "1 in"]];
    expect(parseText('Item,Size\nPipe,"2 in\nTube,3 in\nRod,5 in\nCap,1 in')).toEqual(wanted);
    // Two of them, and a cell in proper quotes after one.
    expect(parseText('Pipe,"2 in\nTube,"3 in\nRod,5')).toEqual([["Pipe", '"2 in'], ["Tube", '"3 in'], ["Rod", "5"]]);
    expect(parseText('Pipe,"2 in\nTube,"3, in"\nRod,5')).toEqual([["Pipe", '"2 in'], ["Tube", "3, in"], ["Rod", "5"]]);
    expect(delimiterOf('Item;"2 in;1,5\nTube;3 in;2,5')).toBe(";");
  });

  it("reads quotes after a blank, and quotes that nobody doubled", () => {
    expect(parseText('Ann, "Leeds, UK"\nBob, York')).toEqual([["Ann", "Leeds, UK"], ["Bob", " York"]]);
    expect(parseText('"Say "hi" now",x\n"a\nb" ,y')).toEqual([['Say "hi" now', "x"], ["a\nb", "y"]]);
    expect(parseText('5, "x" y')).toEqual([["5", ' "x" y']]);
    expect(parseText('a,""')).toEqual([["a", ""]]);
  });

  it("reads old encodings when a file is not UTF-8", () => {
    expect(decode(Uint8Array.from([0x47, 0x72, 0xfc, 0xdf, 0x65]), "de")).toEqual({ text: "Grüße", guessed: "windows-1252" });
    expect(decode(Uint8Array.from([0xff, 0xfe, 0x41, 0x00]), "de")).toEqual({ text: "A" });
    expect(decode(new TextEncoder().encode("Zürich"), "de")).toEqual({ text: "Zürich" });
  });
});

describe("shaping a table", () => {
  it("skips blank rows, cuts empty columns at the end and names the rest", () => {
    const result = table([[], ["Name", "", "name", ""], ["", ""], ["Rae", "x", "y", " "]]);
    expect(result.columns).toEqual(["Name", "Column 2", "name 2"]);
    expect(result.rows).toEqual([{ id: 1, cells: ["Rae", "x", "y"] }]);
  });

  it("keeps braces out of column names", () => {
    expect(uniqueNames(["a {b}", "a b"], unnamed)).toEqual(["a b", "a b 2"]);
  });

  it("lets a name of the file keep its column, whatever the doubles are called", () => {
    expect(uniqueNames(["Name", "Name", "Name 2"], unnamed)).toEqual(["Name", "Name 3", "Name 2"]);
    expect(uniqueNames(["", "Column 1"], unnamed)).toEqual(["Column 1 2", "Column 1"]);
    // Names that are unique already, such as stored ones, never change.
    const stored = ["Name", "Name 2", "Name 2 2", "name 3"];
    expect(uniqueNames(stored, unnamed)).toEqual(stored);
  });

  it("leaves the sign of the running number to the running number", () => {
    expect(table([["#", "Name"], ["1", "Rae"]]).columns).toEqual(["# 2", "Name"]);
    expect(renameColumn(people, 0, "#").columns).toEqual(["# 2", "City"]);
  });

  it("takes the first row as a record when asked", () => {
    const raw = [["Rae", "Oslo"], ["Tom", "Zürich"]];
    expect(tableFrom(raw, { name: "", unnamed, header: false })).toMatchObject({ columns: ["Column 1", "Column 2"], rows: [{ cells: ["Rae", "Oslo"] }, { cells: ["Tom", "Zürich"] }] });
    expect(hasHeader([["Name", "Phone"], ["Rae", "2024"]])).toBe(true);
    expect(hasHeader([["Rae", "rae@example.com"], ["Tom", "tom@example.com"]])).toBe(false);
  });

  it("knows a row of names from a row of data", () => {
    expect(hasHeader([["Name", "2025", "2026"], ["Rae", "4", "5"]])).toBe(true);
    expect(hasHeader([["Rae", "4", "5"], ["Tom", "3", "1"]])).toBe(false);
    expect(hasHeader([["Name", "City", "2026"], ["Rae", "Oslo", "5"]])).toBe(true);
    expect(hasHeader([["Order 2024-17", "Total"], ["x", "5"]])).toBe(true);
    expect(hasHeader([["#", "Name"], ["1", "Rae"]])).toBe(true);
    expect(hasHeader([["1", "Rae"], ["2", "Tom"]])).toBe(false);
  });

  it("comes back from CSV as it was", () => {
    const wild = table([["Name", "Note"], ["Chen, Rae", 'says "hi"\nand; leaves'], [" Tom", "plain"]]);
    expect(parseText(toCsv(wild)).slice(0, 3)).toEqual([[...wild.columns], ...wild.rows.map((row) => [...row.cells])]);
  });

  it("explains why it cannot take a table", () => {
    expect(() => table([])).toThrow(LabelError);
    expect(() => table([["Name"]])).toThrow("no rows yet");
    expect(() => table([["Name"], ...Array.from({ length: 5001 }, () => ["x"])])).toThrow("up to");
    try {
      tableFrom([["Name"], ...Array.from({ length: 5001 }, () => ["x"])], { name: "", unnamed, beyond: 95_000 });
    } catch (error) {
      expect((error as LabelError).problem.values).toEqual({ count: 100_001, most: 5000 });
    }
  });
});

describe("working with rows", () => {
  it("filters, sorts by number and skips repeated rows without touching the source", () => {
    expect(arrange(people.rows, { ...fileOrder, query: "ZÜR" }).map((row) => row.id)).toEqual([2]);
    expect(arrange(people.rows, { ...fileOrder, unique: true }).map((row) => row.id)).toEqual([1, 2]);
    const parcels = table([["Box"], ["10"], ["9"], ["100"]]);
    expect(arrange(parcels.rows, { ...fileOrder, sort: 0 }).map((row) => row.cells[0])).toEqual(["9", "10", "100"]);
    expect(arrange(parcels.rows, { ...fileOrder, sort: 0, reverse: true }).map((row) => row.cells[0])).toEqual(["100", "10", "9"]);
    expect(people.rows.map((row) => row.id)).toEqual([1, 2, 3]);
  });

  it("prints the twin of a row that is switched off", () => {
    const { rows } = switchRows(people, new Set([1]), true);
    expect(arrange(rows, { ...fileOrder, unique: true }).filter((row) => !row.off).map((row) => row.id)).toEqual([2, 3]);
  });

  const sorted = (cells: string[], { reverse = false, language = "en" } = {}) => arrange(cells.map((cell, index) => ({ id: index + 1, cells: [cell] })), { ...fileOrder, sort: 0, reverse }, language).map((row) => row.cells[0]);
  it("sorts numbers by their value, however they are written", () => {
    expect(sorted(["10.5", "10.25", "9"])).toEqual(["9", "10.25", "10.5"]);
    expect(sorted(["1,5", "1,25"])).toEqual(["1,25", "1,5"]);
    expect(sorted(["-5", "3", "-10", "−7"])).toEqual(["-10", "−7", "-5", "3"]);
    expect(sorted(["€ 1,200", "€ 9.50", "€ 20"])).toEqual(["€ 9.50", "€ 20", "€ 1,200"]);
    expect(sorted(["1.200 kg", "900 kg"])).toEqual(["900 kg", "1.200 kg"]);
    // Two numbers that a computer cannot tell apart as numbers.
    expect(sorted(["12345678901234567891", "12345678901234567890"])).toEqual(["12345678901234567890", "12345678901234567891"]);
  });

  it("puts empty cells last, whichever way round", () => {
    expect(sorted(["", "B", " ", "A"])).toEqual(["A", "B", "", " "]);
    expect(sorted(["", "B", "A"], { reverse: true })).toEqual(["B", "A", ""]);
    expect(sorted(["n/a", "10.5", "", "9"])).toEqual(["9", "10.5", "n/a", ""]);
  });

  it("sorts dates by their day", () => {
    expect(sorted(["01.02.2026", "31.12.2025"])).toEqual(["31.12.2025", "01.02.2026"]);
    expect(sorted(["02/01/2026", "12/31/2025"])).toEqual(["12/31/2025", "02/01/2026"]);
    expect(sorted(["1/2/26 2:30 pm", "1/2/26 9:15 am"])).toEqual(["1/2/26 9:15 am", "1/2/26 2:30 pm"]);
    // Nothing shows which is the day, so the language of the page decides.
    expect(sorted(["1/2/2026", "3/1/2026"], { language: "de" })).toEqual(["3/1/2026", "1/2/2026"]);
    expect(sorted(["3/1/2026", "1/2/2026"], { language: "en" })).toEqual(["1/2/2026", "3/1/2026"]);
  });

  it("keeps names with numbers in them in the order of the alphabet", () => {
    expect(sorted(["Box 10", "Crate 2", "Box 9", "Apple 1"])).toEqual(["Apple 1", "Box 9", "Box 10", "Crate 2"]);
    expect(sorted(["A-12", "A-5"])).toEqual(["A-5", "A-12"]);
  });

  it("counts the cells that are too long to be kept whole", () => {
    expect(tooLong([["a".repeat(4000), "b".repeat(4001)], ["c"]])).toBe(1);
  });

  it("edits, adds and switches rows off", () => {
    expect(setCell(people, 2, 1, "Bern").rows[1].cells).toEqual(["Tom", "Bern"]);
    const added = addRow(people, 1);
    expect(added.table.rows.map((row) => row.id)).toEqual([1, 4, 2, 3]);
    const off = switchRows(people, new Set([2]), true);
    expect(off.rows[1].off).toBe(true);
    expect(switchRows(off, new Set([2]), false).rows[1]).toEqual(people.rows[1]);
  });

  it("renames and removes columns", () => {
    expect(renameColumn(people, 1, "name").columns).toEqual(["Name", "name 2"]);
    expect(renameColumn(people, 0, " ").columns).toEqual(["Name", "City"]);
    expect(removeColumn(people, 0)).toMatchObject({ columns: ["City"], rows: [{ cells: ["Oslo"] }, {}, {}] });
  });

  it("pastes a block of cells and grows where it has to", () => {
    const result = pasteCells(people, 3, 1, [["Rome", "x"], ["Bonn", "y"]], people.rows, unnamed);
    expect(result.columns).toEqual(["Name", "City", "Column 3"]);
    expect(result.rows.slice(2).map((row) => row.cells)).toEqual([["Rae", "Rome", "x"], ["", "Bonn", "y"]]);
    expect(result.rows[0].cells).toEqual(["Rae", "Oslo", ""]);
  });
});
