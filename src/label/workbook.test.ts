import { describe, expect, it } from "vitest";
import * as xlsx from "xlsx";
import { readWorkbook } from "./workbook";

const bytes = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
const problem = async (work: Promise<unknown>) => {
  try {
    await work;
  } catch (error) {
    return (error as { problem?: { text: string } }).problem?.text;
  }
  return undefined;
};

function book(): ArrayBuffer {
  const sheet = xlsx.utils.aoa_to_sheet([
    ["Name", "Code", "Baked", "Price", "Parcel"],
    ["Rae", 4006381333931, 46146, 1234.5, "0012"],
  ]);
  sheet.C2.z = "m/d/yy";
  sheet.D2.z = '#,##0.00 "€"';
  const file = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(file, sheet, "People");
  xlsx.utils.book_append_sheet(file, xlsx.utils.aoa_to_sheet([["Only one"]]), "Notes");
  return xlsx.write(file, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

describe("reading spreadsheets", () => {
  it("keeps long article numbers, leading zeros, local dates and local figures", async () => {
    const { sheets } = await readWorkbook({ bytes: book(), name: "jam.xlsx", language: "de" });
    expect(sheets.map((sheet) => sheet.name)).toEqual(["People", "Notes"]);
    expect(sheets[0].cells[1]).toEqual(["Rae", "4006381333931", "04.05.26", "1.234,50 €", "0012"]);
    const english = await readWorkbook({ bytes: book(), name: "jam.xlsx", language: "en" });
    expect(english.sheets[0].cells[1]).toEqual(["Rae", "4006381333931", "5/4/26", "1,234.50 €", "0012"]);
  });

  it("leaves out what is hidden in the spreadsheet", async () => {
    const sheet = xlsx.utils.aoa_to_sheet([
      ["Name", "Salary", "City"],
      ["Rae", "secret", "Oslo"],
      ["Dia", "secret", "Lima"],
    ]);
    sheet["!cols"] = [{}, { hidden: true }, {}];
    sheet["!rows"] = [{}, { hidden: true }, {}];
    const file = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(file, xlsx.utils.aoa_to_sheet([["Lists"]]), "Lists");
    xlsx.utils.book_append_sheet(file, sheet, "People");
    file.Workbook = { Sheets: [{ Hidden: 1 }, { Hidden: 0 }] };
    const { sheets, hidden } = await readWorkbook({ bytes: xlsx.write(file, { type: "array", bookType: "xlsx" }) as ArrayBuffer, name: "people.xlsx", language: "en" });
    expect(sheets).toEqual([{ name: "People", cells: [["Name", "City"], ["Dia", "Lima"]], hidden: { rows: 1, columns: 1 } }]);
    expect(hidden).toBe(1);
  });

  const written = (sheet: xlsx.WorkSheet) => xlsx.write({ SheetNames: ["Jars"], Sheets: { Jars: sheet } }, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  it("finds the rows that a filter leaves over, however far down they are", async () => {
    // 7,000 jars, and a filter that shows every thousandth.
    const sheet = xlsx.utils.aoa_to_sheet([["Jar"], ...Array.from({ length: 7000 }, (_, index) => [`Jar ${index + 1}`])]);
    sheet["!rows"] = [{}, ...Array.from({ length: 7000 }, (_, index) => ({ hidden: (index + 1) % 1000 !== 0 }))];
    const { sheets } = await readWorkbook({ bytes: written(sheet), name: "jars.xlsx", language: "en" });
    expect(sheets[0].cells.map(([name]) => name)).toEqual(["Jar", "Jar 1000", "Jar 2000", "Jar 3000", "Jar 4000", "Jar 5000", "Jar 6000", "Jar 7000"]);
    expect(sheets[0].hidden).toEqual({ rows: 6993, columns: 0 });
  });

  it("reads all rows and columns, so that the message about too many knows the number", async () => {
    const rows = await readWorkbook({ bytes: written(xlsx.utils.aoa_to_sheet([["Jar"], ...Array.from({ length: 6200 }, (_, index) => [index])])), name: "jars.xlsx", language: "en" });
    expect(rows.sheets[0].cells).toHaveLength(6201);
    const wide = await readWorkbook({ bytes: written(xlsx.utils.aoa_to_sheet([Array.from({ length: 130 }, (_, index) => `C${index}`)])), name: "wide.xlsx", language: "en" });
    expect(wide.sheets[0].cells[0]).toHaveLength(130);
  });

  it("counts the cells with an error and leaves them empty", async () => {
    const sheet = xlsx.utils.aoa_to_sheet([["Name", "Code"], ["Rae", "x"]]);
    sheet.B2 = { t: "e", v: 0x2a, w: "#N/A" };
    const { sheets } = await readWorkbook({ bytes: written(sheet), name: "a.xlsx", language: "en" });
    expect(sheets).toEqual([{ name: "Jars", cells: [["Name", "Code"], ["Rae", ""]], errors: 1 }]);
  });

  it("reads text under any ending", async () => {
    expect((await readWorkbook({ bytes: bytes("Name;City\nRae;Oslo"), name: "shop.xls", language: "en" })).sheets[0].cells).toEqual([
      ["Name", "City"],
      ["Rae", "Oslo"],
    ]);
  });

  it("reads a web page with a table that is called a workbook", async () => {
    const page = `<html><head><meta charset="utf-8"><style>td { color: red }</style></head><body><table border=1><tr><th>Name</th><th>Artikel &amp; Nr.</th><th>Preis</th></tr><tr><td>Käthe</td><td>0012</td><td>1,50 €</td></tr><tr><td>Rae<br>Chen</td><td>4006381333931</td><td></td></tr></table></body></html>`;
    expect((await readWorkbook({ bytes: bytes(page), name: "export.xls", language: "de" })).sheets[0].cells).toEqual([
      ["Name", "Artikel & Nr.", "Preis"],
      ["Käthe", "0012", "1,50 €"],
      ["Rae\nChen", "4006381333931", ""],
    ]);
    const old = xlsx.write({ SheetNames: ["Jam"], Sheets: { Jam: xlsx.utils.aoa_to_sheet([["Name", "Code"], ["Rae", 4006381333931]]) } }, { type: "string", bookType: "xlml" }) as string;
    const { sheets } = await readWorkbook({ bytes: bytes(old), name: "export.xls", language: "en" });
    expect(sheets).toEqual([{ name: "Jam", cells: [["Name", "Code"], ["Rae", "4006381333931"]] }]);
  });

  it("says what is wrong with other files", async () => {
    expect(await problem(readWorkbook({ bytes: new ArrayBuffer(0), name: "a.csv", language: "en" }))).toBe("{name} is empty.");
    expect(await problem(readWorkbook({ bytes: Uint8Array.from([0x89, 0x50, 0, 0, 1]).buffer, name: "a.png", language: "en" }))).toContain("not a table");
    expect(await problem(readWorkbook({ bytes: Uint8Array.from([0x50, 0x4b, 3, 4, 9, 9]).buffer, name: "a.xlsx", language: "en" }))).toContain("could not be read");
    // Neither a few words nor a page without a table is worth losing the open table for.
    expect(await problem(readWorkbook({ bytes: bytes("this is no workbook"), name: "a.xlsx", language: "en" }))).toContain("could not be read");
    expect(await problem(readWorkbook({ bytes: bytes("<!doctype html><p>Please sign in"), name: "a.xls", language: "en" }))).toContain("not a table");
  });
});
