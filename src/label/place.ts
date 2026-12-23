// Which label goes where: copies, sheets that are partly used, and the running number.
import { numberReader } from "./read";
import { placesOn, type Stock } from "./stock";
import type { Row } from "./table";

/** One label to print. */
export type Job = { row: Row; copy: number };

/** How many labels a cell asks for. `guess`: it does not hold one whole number, so this is only the best that can be made of it. */
export type Ask = { count: number; guess: boolean; /** "1.500" is read as fifteen hundred, and no other cell shows that this is right. */ thousands: boolean };
/** Reads a column with numbers of copies: "12", "1,000", "3 pieces". An empty cell means one label, and 0 leaves the row out. */
export function copiesIn(cells: readonly string[]): (cell: string) => Ask {
  const { read, guessed } = numberReader(cells, true);
  return (cell) => {
    if (!cell.trim()) return { count: 1, guess: false, thousands: false };
    const value = read(cell);
    // A label too many can be thrown away. A row without any label is only noticed when it is missing.
    if (value === undefined || value < 0) return { count: 1, guess: true, thousands: false };
    return { count: value > 0 ? Math.max(1, Math.floor(value)) : 0, guess: !Number.isInteger(value), thousands: guessed(cell) };
  };
}

/** As many as a PDF made in a browser can hold without trouble. */
export const mostLabels = 20_000;
/** A row and the number of labels that its cell was taken for. */
export type Reading = { row: Row; cell: string; count: number };
export type Run = {
  /** Every label in the order it is printed. */
  jobs: Job[];
  /** Labels beyond the limit. */
  left: number;
  /** Rows whose number of copies had to be guessed. */
  guesses: Reading[];
  /** The first row in which three digits after a point or comma were taken for thousands. */
  thousands?: Reading;
};
/** `column` holds the number of copies for each row, if there is one. `all` are the rows of the whole table: how its numbers are written does not depend on a filter. */
export function jobsFor(rows: readonly Row[], copies: number, column: number | null, all: readonly Row[] = rows): Run {
  const run: Run = { jobs: [], left: 0, guesses: [] };
  const cellOf = (row: Row) => (column === null ? "" : (row.cells[column] ?? ""));
  const ask = column === null ? () => ({ count: copies, guess: false, thousands: false }) : copiesIn(all.map(cellOf));
  let wanted = 0;
  for (const row of rows) {
    if (row.off) continue;
    const cell = cellOf(row);
    const { count, guess, thousands } = ask(cell);
    if (guess) run.guesses.push({ row, cell, count });
    if (thousands) run.thousands ??= { row, cell, count };
    wanted += count;
    for (let copy = 0; copy < count && run.jobs.length < mostLabels; copy += 1) run.jobs.push({ row, copy });
  }
  run.left = wanted - run.jobs.length;
  return run;
}

/** The places still free on the first sheet. A sheet without any free place is simply not used. */
export function freePlaces(stock: Stock, used: readonly number[]): number[] {
  const gone = new Set(used);
  const free = Array.from({ length: placesOn(stock) }, (_, place) => place).filter((place) => !gone.has(place));
  return free.length ? free : Array.from({ length: placesOn(stock) }, (_, place) => place);
}

type Spot = { sheet: number; place: number };
export function spotOf(index: number, stock: Stock, free: readonly number[]): Spot {
  if (index < free.length) return { sheet: 0, place: free[index] };
  const rest = index - free.length;
  const count = placesOn(stock);
  return { sheet: 1 + Math.floor(rest / count), place: rest % count };
}

export const sheetsFor = (count: number, stock: Stock, free: readonly number[]): number => (count === 0 ? 0 : spotOf(count - 1, stock, free).sheet + 1);

/** The labels on one sheet, as places with the index of their job. */
export function onSheet(sheet: number, count: number, stock: Stock, free: readonly number[]): { place: number; index: number }[] {
  if (sheet === 0) return free.slice(0, count).map((place, index) => ({ place, index }));
  const first = free.length + (sheet - 1) * placesOn(stock);
  return Array.from({ length: Math.max(0, Math.min(placesOn(stock), count - first)) }, (_, place) => ({ place, index: first + place }));
}
