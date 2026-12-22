// Reads the bytes of a table file into plain cells. Runs in a worker.
import { LabelError, type Problem } from "./problem";
import { decode, most, parseText } from "./table";

export type Worksheet = { name: string; cells: string[][] };
export type Workbook = { sheets: Worksheet[]; guessed?: string };
export type Request = { bytes: ArrayBuffer; name: string; language: string };
export type Answer = { ok: Workbook } | { problem: Problem };

const isZip = (bytes: Uint8Array) => bytes[0] === 0x50 && bytes[1] === 0x4b;
const isOldExcel = (bytes: Uint8Array) => bytes[0] === 0xd0 && bytes[1] === 0xcf;
const isMarkup = (text: string) => /^\s*<(\?xml|!doctype|html|head|meta|style|table)\b/i.test(text);
const holdsTable = (text: string) => /<table[\s>]|<(\w+:)?workbook[\s>]/i.test(text);

export async function readWorkbook({ bytes: buffer, name, language }: Request): Promise<Workbook> {
  const bytes = new Uint8Array(buffer);
  if (!bytes.length) throw new LabelError("{name} is empty.", { name });
  const foreign = () => new LabelError("{name} is not a table. CSV, Excel and OpenDocument files work.", { name });
  const damaged = () => new LabelError("{name} could not be read. Save it again as .xlsx or .csv and try that.", { name });
  let page: string | undefined;
  if (!isZip(bytes) && !isOldExcel(bytes)) {
    // Text, whatever the ending says: some shops export CSV under the name .xls, and others a web page with a table.
    if (bytes.subarray(0, 4000).includes(0) && !(bytes[0] >= 0xfe)) throw foreign();
    const { text, guessed } = decode(bytes, language);
    if (!isMarkup(text)) {
      const cells = parseText(text);
      // A few words that only call themselves a workbook must not take the place of the table that is open.
      if (/\.(xlsx?|ods)$/i.test(name) && cells.every((line) => line.filter((cell) => cell.trim()).length < 2)) throw damaged();
      return { sheets: [{ name, cells }], ...(guessed ? { guessed } : {}) };
    }
    if (!holdsTable(text)) throw foreign();
    page = text;
  }
  const xlsx = await import("xlsx");
  let book: import("xlsx").WorkBook;
  try {
    const options = { cellNF: true, cellStyles: true, sheetRows: most.rows + 60 };
    // The cells of a web page are taken as they are written, or 0012 would become 12.
    book = page === undefined ? xlsx.read(bytes, { ...options, type: "array" }) : xlsx.read(page, { ...options, type: "string", raw: true });
  } catch (error) {
    if (error instanceof Error && /password|encrypt/i.test(error.message)) throw new LabelError("{name} is locked with a password. Save a copy without one and open that.", { name });
    throw damaged();
  }
  const local = localFigures(language);
  // What is hidden in the spreadsheet is not meant for paper: worksheets, columns, and rows left out by a filter.
  const visible = book.SheetNames.filter((_, index) => !book.Workbook?.Sheets?.[index]?.Hidden);
  if (!visible.length) throw new LabelError("No worksheets are visible.");
  const sheets = visible.map((title): Worksheet => {
    const sheet = book.Sheets[title];
    const range = sheet["!ref"] ? xlsx.utils.decode_range(sheet["!ref"]) : undefined;
    if (!range) return { name: title, cells: [] };
    const cells: string[][] = [];
    for (let row = range.s.r; row <= range.e.r; row += 1) {
      if (sheet["!rows"]?.[row]?.hidden) continue;
      const line: string[] = [];
      for (let column = range.s.c; column <= Math.min(range.e.c, range.s.c + most.columns + 20); column += 1) {
        if (sheet["!cols"]?.[column]?.hidden) continue;
        const cell: import("xlsx").CellObject | undefined = sheet[xlsx.utils.encode_cell({ r: row, c: column })];
        line.push(cell ? shown(cell, local, xlsx) : "");
      }
      cells.push(line);
    }
    return { name: title, cells };
  });
  return { sheets };
}

/** The file stores 1.5 for everybody. A spreadsheet shows it as 1,5 where people write it that way, and so do labels. */
function localFigures(language: string) {
  const dates = new Intl.DateTimeFormat(language, { dateStyle: "short", timeZone: "UTC" });
  const parts = new Intl.NumberFormat(language, { numberingSystem: "latn", useGrouping: true }).formatToParts(1234567.5);
  const sign = (type: string) => parts.find((part) => part.type === type)?.value;
  const signs: Record<string, string> = { ",": sign("group") ?? ",", ".": sign("decimal") ?? "." };
  return {
    date: (day: { y: number; m: number; d: number }) => dates.format(Date.UTC(day.y, day.m - 1, day.d)),
    number: (text: string) => (/^[^\d]*(\d{1,3}(,\d{3})+|\d+)(\.\d+)?[^\d]*$/.test(text) ? text.replace(/(?<=\d)[.,](?=\d)/g, (mark) => signs[mark]) : text),
  };
}

/** A cell the way people see it in their spreadsheet. */
function shown(cell: import("xlsx").CellObject, local: ReturnType<typeof localFigures>, xlsx: typeof import("xlsx")): string {
  if (cell.t === "n" && typeof cell.v === "number") {
    // Long article numbers would come out as 4.00638E+12, which no scanner understands.
    if (Number.isSafeInteger(cell.v) && (!cell.w || /E\+?\d/i.test(cell.w) || /^#+$/.test(cell.w))) return String(cell.v);
    // The short date follows the reader's own country, as it does in the spreadsheet.
    if (cell.z === "m/d/yy" || cell.z === "m/d/yyyy") {
      const day = xlsx.SSF.parse_date_code(cell.v);
      if (day) return local.date(day);
    }
    if (cell.w && !xlsx.SSF.is_date(String(cell.z ?? "General"))) return local.number(cell.w.trim());
  }
  if (cell.t === "e") return "";
  return (cell.w ?? (cell.v === undefined ? "" : String(cell.v))).trim();
}
