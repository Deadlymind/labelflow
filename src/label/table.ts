// The table behind the labels: one row, one label.
import { numberField } from "./fields";
import { LabelError } from "./problem";

export type Row = {
  id: number;
  cells: readonly string[];
  /** Left out of the print. */
  off?: boolean;
};
export type Table = {
  /** Where it came from, such as the name of the file. */
  name: string;
  columns: readonly string[];
  rows: readonly Row[];
};
export const most = { rows: 5000, columns: 80, letters: 4000 };

const tidy = (text: string) => text.replace(/\r\n?/g, "\n").replace(/\u0000/g, "");

/** Column names without doubles: a second "Name" becomes "Name 2". A column called "#" gives way to the running number. */
export function uniqueNames(names: readonly string[], unnamed: (number: number) => string): string[] {
  const used = new Set([numberField]);
  return names.map((name, index) => {
    // Braces would end the column's place in a text too early.
    const wanted = name.replace(/[{}\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || unnamed(index + 1);
    let free = wanted;
    for (let count = 2; used.has(free.toLocaleLowerCase()); count += 1) free = `${wanted} ${count}`;
    used.add(free.toLocaleLowerCase());
    return free;
  });
}

type Shape = { name: string; header?: boolean; unnamed: (number: number) => string };

/** Turns the raw cells of a file into a table. The first row that is not blank holds the column names, unless `header` is false. */
export function tableFrom(raw: readonly (readonly string[])[], { name, header = true, unnamed }: Shape): Table {
  const filled = raw.map((row) => row.map((cell) => tidy(cell).trimEnd())).filter((row) => row.some((cell) => cell.trim()));
  if (!filled.length) throw new LabelError("This table is empty.");
  let width = 0;
  for (const row of filled) for (let index = row.length - 1; index >= width; index -= 1) if (row[index].trim()) width = index + 1;
  const count = filled.length - (header ? 1 : 0);
  if (count < 1) throw new LabelError("This table has column names but no rows yet.");
  if (count > most.rows) throw new LabelError("This table has {count} rows. LabelFlow takes up to {most} at a time, so split the file first.", { count, most: most.rows });
  if (width > most.columns) throw new LabelError("This table has {count} columns. LabelFlow takes up to {most}.", { count: width, most: most.columns });
  const columns = uniqueNames(
    Array.from({ length: width }, (_, index) => (header ? (filled[0][index] ?? "") : "")),
    unnamed,
  );
  return {
    name,
    columns,
    rows: filled.slice(header ? 1 : 0).map((row, index) => ({ id: index + 1, cells: columns.map((_, column) => cut(row[column] ?? "")) })),
  };
}

/** Comma, semicolon, tab or bar: the one that splits the first lines most evenly. */
export function delimiterOf(text: string): string {
  const signs = [",", ";", "\t", "|"];
  const counts = signs.map(() => [0]);
  let quoted = false;
  for (let at = 0, lines = 1; at < text.length && at < 200_000 && lines <= 12; at += 1) {
    const sign = text[at];
    if (sign === '"') quoted = !quoted;
    else if (!quoted && sign === "\n") {
      if (counts.some((count) => count[count.length - 1])) lines += 1;
      for (const count of counts) count.push(0);
    } else if (!quoted) {
      const index = signs.indexOf(sign);
      if (index >= 0) counts[index][counts[index].length - 1] += 1;
    }
  }
  let best = ",";
  let highest = 0;
  counts.forEach((perLine, index) => {
    const lines = perLine.filter((count) => count > 0);
    if (!lines.length) return;
    const usual = lines.toSorted((a, b) => a - b)[lines.length >> 1];
    const steady = lines.filter((count) => count === usual).length / perLine.filter((_, line) => counts.some((other) => other[line])).length;
    const score = steady * (1 + Math.min(usual, 20) / 20) * (signs[index] === "\t" ? 1.2 : 1);
    if (score > highest) [highest, best] = [score, signs[index]];
  });
  return best;
}

/** Reads CSV or TSV with quoted cells, doubled quotes and line breaks inside cells. */
export function parseText(text: string, known?: string): string[][] {
  const whole = text.replace(/^\uFEFF/, "");
  // Some programs tell Excel in a line of its own which sign stands between the cells.
  const told = known === undefined ? /^sep=(.)[ \t]*(\r\n?|\n)/i.exec(whole) : null;
  const source = told ? whole.slice(told[0].length) : whole;
  const delimiter = known ?? told?.[1] ?? delimiterOf(source);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let fresh = true;
  const endCell = () => {
    row.push(cell);
    cell = "";
    fresh = true;
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };
  for (let at = 0; at < source.length; at += 1) {
    const sign = source[at];
    if (quoted) {
      if (sign !== '"') cell += sign;
      else if (source[at + 1] === '"') {
        cell += '"';
        at += 1;
      } else quoted = false;
    } else if (sign === '"' && fresh) {
      quoted = true;
      fresh = false;
    } else if (sign === delimiter) endCell();
    else if (sign === "\n" || sign === "\r") {
      if (sign === "\r" && source[at + 1] === "\n") at += 1;
      endRow();
    } else {
      cell += sign;
      fresh = false;
    }
  }
  if (cell || row.length || quoted) endRow();
  return rows;
}

/** Writes a table as CSV that every spreadsheet reads. */
export function toCsv({ columns, rows }: Pick<Table, "columns" | "rows">): string {
  const cell = (text: string) => (/[",;\t\n]|^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);
  // The mark at the start tells Excel that the letters are UTF-8.
  return `\uFEFF${[columns, ...rows.map((row) => row.cells)].map((line) => line.map(cell).join(",")).join("\r\n")}\r\n`;
}

/** The usual old encoding where each language is written, for files that are not in UTF-8. */
const old: Record<string, string> = {
  pl: "windows-1250", ru: "windows-1251", uk: "windows-1251", tr: "windows-1254", ar: "windows-1256", ur: "windows-1256",
  vi: "windows-1258", ja: "shift_jis", ko: "euc-kr", zh: "gb18030",
};

/** Text of a file. Says which old encoding it had to guess, so that people can check the letters. */
export function decode(bytes: Uint8Array, language: string): { text: string; guessed?: string } {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: new TextDecoder("utf-16le").decode(bytes) };
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: new TextDecoder("utf-16be").decode(bytes) };
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes) };
  } catch {
    const guessed = old[language] ?? "windows-1252";
    return { text: new TextDecoder(guessed).decode(bytes), guessed };
  }
}

export type Order = {
  query: string;
  /** Index of the column to sort by, or null for the order of the file. */
  sort: number | null;
  reverse: boolean;
  /** Print rows that repeat an earlier one only once. */
  unique: boolean;
};
export const fileOrder: Order = { query: "", sort: null, reverse: false, unique: false };

/** The rows to show, in order. Rows that are switched off stay in the list. */
export function arrange(rows: readonly Row[], { query, sort, reverse, unique }: Order, language?: string): readonly Row[] {
  const wanted = query.trim().toLocaleLowerCase(language);
  let result = rows;
  if (wanted) result = result.filter((row) => row.cells.some((cell) => cell.toLocaleLowerCase(language).includes(wanted)));
  if (unique) {
    const seen = new Set<string>();
    result = result.filter((row) => {
      const all = JSON.stringify(row.cells);
      if (seen.has(all)) return false;
      seen.add(all);
      return true;
    });
  }
  if (sort !== null) {
    const compare = new Intl.Collator(language, { numeric: true, sensitivity: "base" }).compare;
    result = result.toSorted((a, b) => (reverse ? -1 : 1) * compare(a.cells[sort] ?? "", b.cells[sort] ?? ""));
  }
  return result;
}

const nextId = (rows: readonly Row[]) => rows.reduce((highest, row) => Math.max(highest, row.id), 0) + 1;

export function setCell(table: Table, id: number, column: number, text: string): Table {
  return { ...table, rows: table.rows.map((row) => (row.id === id ? { ...row, cells: table.columns.map((_, index) => (index === column ? text.slice(0, most.letters) : (row.cells[index] ?? ""))) } : row)) };
}

/** Adds an empty row after the row `after`, or at the end. */
export function addRow(table: Table, after?: number): { table: Table; id: number } {
  const id = nextId(table.rows);
  const at = after === undefined ? table.rows.length : table.rows.findIndex((row) => row.id === after) + 1;
  return { table: { ...table, rows: table.rows.toSpliced(at, 0, { id, cells: table.columns.map(() => "") }) }, id };
}

export const removeRows = (table: Table, ids: ReadonlySet<number>): Table => ({ ...table, rows: table.rows.filter((row) => !ids.has(row.id)) });

export const switchRows = (table: Table, ids: ReadonlySet<number>, off: boolean): Table => ({
  ...table,
  rows: table.rows.map((row) => {
    if (!ids.has(row.id) || !!row.off === off) return row;
    const { off: _, ...rest } = row;
    return off ? { ...rest, off } : rest;
  }),
});

export function addColumn(table: Table, name: string): Table {
  const columns = uniqueNames([...table.columns, name], (number) => `Column ${number}`);
  return { ...table, columns, rows: table.rows.map((row) => ({ ...row, cells: [...row.cells, ""] })) };
}

export const removeColumn = (table: Table, column: number): Table => ({
  ...table,
  columns: table.columns.toSpliced(column, 1),
  rows: table.rows.map((row) => ({ ...row, cells: row.cells.toSpliced(column, 1) })),
});

export function renameColumn(table: Table, column: number, name: string): Table {
  const others = new Set(table.columns.filter((_, index) => index !== column).map((other) => other.toLocaleLowerCase()));
  const [wanted] = uniqueNames([name], () => table.columns[column]);
  let free = wanted;
  for (let count = 2; others.has(free.toLocaleLowerCase()); count += 1) free = `${wanted} ${count}`;
  return { ...table, columns: table.columns.with(column, free) };
}

const cut = (cell: string) => cell.trim().slice(0, most.letters);
/** Writes a block of cells copied from a spreadsheet, starting at one cell. Grows the table downwards and to the right. */
export function pasteCells(table: Table, id: number, column: number, block: readonly (readonly string[])[], shown: readonly Row[], unnamed: (number: number) => string): Table {
  const width = Math.min(most.columns, Math.max(table.columns.length, column + Math.max(...block.map((row) => row.length))));
  const columns = width > table.columns.length ? uniqueNames([...table.columns, ...Array.from({ length: width - table.columns.length }, () => "")], unnamed) : table.columns;
  const from = shown.findIndex((row) => row.id === id);
  const targets = shown.slice(from).map((row) => row.id);
  let next = nextId(table.rows);
  const spare = Math.max(0, most.rows - table.rows.length);
  const fresh: Row[] = [];
  const changes = new Map<number, readonly string[]>();
  block.forEach((cells, index) => {
    const target = targets[index];
    if (target !== undefined) changes.set(target, cells);
    else if (fresh.length < spare) {
      fresh.push({ id: next, cells: columns.map((_, at) => cut(cells[at - column] ?? "")) });
      next += 1;
    }
  });
  return {
    ...table,
    columns,
    rows: [
      ...table.rows.map((row) => {
        const cells = changes.get(row.id);
        if (!cells && columns === table.columns) return row;
        return { ...row, cells: columns.map((_, at) => (cells && at >= column && at - column < cells.length ? cut(cells[at - column]) : (row.cells[at] ?? ""))) };
      }),
      ...fresh,
    ],
  };
}

/** Addresses, and cells without a single letter, are data. "2026" can still be the name of one column among others. */
const isAddress = (cell: string) => /@.+\.|:\/\//.test(cell) || cell.length > 80;
/** Whether the first row holds column names, as it almost always does, rather than one more record. */
export function hasHeader(raw: readonly (readonly string[])[]): boolean {
  const [first, ...rest] = raw.filter((row) => row.some((cell) => cell.trim()));
  if (!first || !rest.length) return false;
  const names = first.map((cell) => cell.trim()).filter(Boolean);
  // "#" and "€" name a column, "12" and "€ 3.50" are data.
  const figures = names.filter((name) => /\p{N}/u.test(name) && !/\p{L}/u.test(name));
  // A row of years is a row of names: "Name, 2025, 2026".
  const years = figures.length > 0 && figures.every((name) => /^(19|20)\d\d$/.test(name)) && new Set(figures).size === figures.length;
  return !names.some(isAddress) && (years ? figures.length < names.length : figures.length * 2 < names.length);
}
