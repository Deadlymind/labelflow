// Which label goes where: copies, sheets that are partly used, and the running number.
import { readNumber } from "./read";
import { placesOn, type Stock } from "./stock";
import type { Row } from "./table";

/** One label to print. */
export type Job = { row: Row; copy: number };

/** Reads a number of copies from a cell, also from "3 pieces" or "3 ×". An empty cell means one, and 0 leaves the row out. */
export function copiesIn(cell: string): number {
  const count = readNumber(/^.*\p{Nd}/su.exec(cell)?.[0] ?? "");
  return count !== undefined && count >= 0 ? Math.min(1000, Math.floor(count)) : 1;
}

/** As many as a PDF made in a browser can hold without trouble. */
export const mostLabels = 20_000;
/** Every label in the order it is printed, and how many are left out beyond the limit. `column` holds the number of copies for each row, if there is one. */
export function jobsFor(rows: readonly Row[], copies: number, column: number | null): { jobs: Job[]; left: number } {
  const jobs: Job[] = [];
  let wanted = 0;
  for (const row of rows) {
    if (row.off) continue;
    const count = column === null ? copies : copiesIn(row.cells[column] ?? "");
    wanted += count;
    for (let copy = 0; copy < count && jobs.length < mostLabels; copy += 1) jobs.push({ row, copy });
  }
  return { jobs, left: wanted - jobs.length };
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
