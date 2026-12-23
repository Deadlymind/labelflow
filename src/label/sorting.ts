// The order of a column: numbers by their value, dates by their day, everything else like words.
import { type Amount, amountIn, numberReader, plain } from "./read";

type Value = (cell: string) => number | undefined;

/** "31.12.2025", "12/31/25 14:30": the year comes last. With the year in front, the order of the signs is right already. */
const day = /^(\d{1,2})([./-]) ?(\d{1,2})\2 ?(\d{4}|\d{2})(?:,? +(\d{1,2}):(\d{2})(?::(\d{2}))? ?([ap])?\.?m?\.?)?$/i;
/** Reads a column of dates. Whether the day or the month stands first shows in a number beyond twelve, at last in the language. */
function datesIn(cells: readonly string[], language?: string): Value | undefined {
  const parts = (cell: string) => day.exec(plain(cell).trim());
  const all = cells.map(parts);
  if (!all.length || all.some((found) => !found)) return undefined;
  const beyond = (at: 1 | 3) => all.some((found) => Number(found?.[at]) > 12);
  if (beyond(1) && beyond(3)) return undefined;
  const order = new Intl.DateTimeFormat(language).formatToParts(0).map(({ type }) => type);
  const dayFirst = beyond(1) || (!beyond(3) && (all[0]?.[2] === "." || order.indexOf("day") < order.indexOf("month")));
  return (cell) => {
    const found = parts(cell);
    if (!found) return undefined;
    const [, first, , second, year, hour = "0", minute = "0", seconds = "0", half] = found;
    const full = year.length === 4 ? Number(year) : Number(year) + (Number(year) < 70 ? 2000 : 1900);
    const hours = half ? (Number(hour) % 12) + (half.toLowerCase() === "p" ? 12 : 0) : Number(hour);
    return Date.UTC(full, Number(dayFirst ? second : first) - 1, Number(dayFirst ? first : second), hours, Number(minute), Number(seconds));
  };
}

/** Reads a column of amounts: "€ 1,200", "9.50 kg", "-5". A few cells without a number may stand between them. */
function amountsIn(cells: readonly string[]): Value | undefined {
  const around = ({ before, after }: Amount) => `${before}${after}`.replace(/\s/g, "").toLocaleLowerCase();
  const found = cells.flatMap((cell) => amountIn(cell) ?? []);
  if (found.length * 2 <= cells.length || new Set(found.map(around)).size > 1) return undefined;
  // "Box 9" and "Box 10" are names with a number. Among other names they keep to the alphabet.
  if (found.length < cells.length && /\p{L}/u.test(found[0].before)) return undefined;
  return numberReader(cells).read;
}

/** Puts rows into the order of one of their columns. Empty cells come last, whichever way round. */
export function sortBy<T>(rows: readonly T[], cellOf: (row: T) => string, reverse: boolean, language?: string): T[] {
  const cells = rows.map(cellOf);
  const filled = cells.filter((cell) => cell.trim());
  const valueOf = datesIn(filled, language) ?? amountsIn(filled) ?? (() => undefined);
  const { compare } = new Intl.Collator(language, { numeric: true, sensitivity: "base" });
  const turn = reverse ? -1 : 1;
  return rows
    .map((row, index) => ({ row, cell: cells[index], empty: !cells[index].trim(), value: valueOf(cells[index]) }))
    .sort((a, b) => {
      if (a.empty || b.empty) return Number(a.empty) - Number(b.empty);
      if (a.value !== undefined && b.value !== undefined && a.value !== b.value) return turn * (a.value - b.value);
      // Words come after numbers.
      if ((a.value === undefined) !== (b.value === undefined)) return a.value === undefined ? turn : -turn;
      return turn * compare(a.cell, b.cell);
    })
    .map(({ row }) => row);
}
