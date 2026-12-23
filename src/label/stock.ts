// Label sheets and rolls: where each label sits on the paper. All lengths in mm.
import type { Problem } from "./problem";

export type Stock = {
  id: string;
  /** A name the visitor gave it. Built-in sizes are described by their numbers. */
  name?: string;
  /** On a roll every label is a page of its own. */
  kind: "sheet" | "roll";
  page: { w: number; h: number };
  cols: number;
  rows: number;
  /** One label, and the radius of its corners. */
  w: number;
  h: number;
  round: number;
  /** The first label from the left and upper edge of the paper. */
  left: number;
  top: number;
  /** From one label to the next, edge to same edge. */
  across: number;
  down: number;
  /** Paper without cut-outs, where cut lines help. */
  plain?: boolean;
  /** Order numbers of common label sheets with this grid. */
  codes?: string;
};

export const papers = {
  a4: { w: 210, h: 297 },
  letter: { w: 215.9, h: 279.4 },
} as const;
export type Paper = keyof typeof papers;
const inch = 25.4;
/** Hundredths of a millimetre are finer than any printer. */
export const round = (value: number, digits = 2): number => Number(value.toFixed(digits));

type Grid = { cols: number; rows: number; w: number; h: number; gapX?: number; gapY?: number; round?: number };
/** A sheet whose grid is centred on the paper, as almost all are. */
function centred(id: string, page: { w: number; h: number }, { cols, rows, w, h, gapX = 0, gapY = 0, round: corner = 1.5 }: Grid, more: Partial<Stock> = {}): Stock {
  return {
    id,
    kind: "sheet",
    page,
    cols,
    rows,
    w,
    h,
    round: corner,
    left: (page.w - cols * w - (cols - 1) * gapX) / 2,
    top: (page.h - rows * h - (rows - 1) * gapY) / 2,
    across: w + gapX,
    down: h + gapY,
    ...more,
  };
}
const a4 = (id: string, grid: Grid, more?: Partial<Stock>) => centred(id, papers.a4, grid, more);
const us = (id: string, grid: Grid, more?: Partial<Stock>) => centred(id, papers.letter, grid, more);
const full = (id: string, grid: Grid, codes: string) => a4(id, { ...grid, round: 0 }, { codes });
const roll = (w: number, h: number, corner = 2): Stock => ({ id: `roll-${w}x${h}`, kind: "roll", page: { w, h }, cols: 1, rows: 1, w, h, round: corner, left: 0, top: 0, across: w, down: h });

/** Divides plain paper evenly, for cutting by hand. */
export function divided(id: string, page: { w: number; h: number }, cols: number, rows: number, margin: number, gap: number): Stock {
  return centred(id, page, { cols, rows, w: (page.w - 2 * margin - (cols - 1) * gap) / cols, h: (page.h - 2 * margin - (rows - 1) * gap) / rows, gapX: gap, gapY: gap, round: 0 }, { plain: true });
}
const across = ({ w, h }: { w: number; h: number }) => ({ w: h, h: w });

export const stocks: readonly Stock[] = [
  a4("a4-65", { cols: 5, rows: 13, w: 38.1, h: 21.2, gapX: 2.5 }, { codes: "L7651" }),
  a4("a4-40", { cols: 4, rows: 10, w: 45.7, h: 25.4, gapX: 2.5 }, { codes: "L7654" }),
  a4("a4-24", { cols: 3, rows: 8, w: 63.5, h: 33.9, gapX: 2.5 }, { codes: "L7159" }),
  a4("a4-21", { cols: 3, rows: 7, w: 63.5, h: 38.1, gapX: 2.5 }, { codes: "L7160" }),
  a4("a4-18", { cols: 3, rows: 6, w: 63.5, h: 46.6, gapX: 2.5 }, { codes: "L7161" }),
  a4("a4-16", { cols: 2, rows: 8, w: 99.1, h: 33.9, gapX: 2.5 }, { codes: "L7162" }),
  a4("a4-14", { cols: 2, rows: 7, w: 99.1, h: 38.1, gapX: 2.5 }, { codes: "L7163" }),
  a4("a4-12", { cols: 3, rows: 4, w: 63.5, h: 72, gapX: 2.5 }, { codes: "L7164" }),
  a4("a4-10", { cols: 2, rows: 5, w: 99.1, h: 57, gapX: 2.5 }, { codes: "L7173" }),
  a4("a4-8", { cols: 2, rows: 4, w: 99.1, h: 67.7, gapX: 2.5 }, { codes: "L7165" }),
  a4("a4-4", { cols: 2, rows: 2, w: 99.1, h: 139, gapX: 2.5 }, { codes: "L7169" }),
  // These fill the paper from side to side, one label right next to the other.
  full("a4-40-full", { cols: 4, rows: 10, w: 52.5, h: 29.7 }, "3651"),
  full("a4-24-35", { cols: 3, rows: 8, w: 70, h: 35 }, "3422"),
  full("a4-24-36", { cols: 3, rows: 8, w: 70, h: 36 }, "3475"),
  full("a4-24-37", { cols: 3, rows: 8, w: 70, h: 37 }, "3474"),
  full("a4-21-full", { cols: 3, rows: 7, w: 70, h: 42.3 }, "3652"),
  full("a4-12-full", { cols: 2, rows: 6, w: 105, h: 48 }, "3424"),
  full("a4-10-full", { cols: 2, rows: 5, w: 105, h: 57 }, "3425"),
  full("a4-8-full", { cols: 2, rows: 4, w: 105, h: 74 }, "3427"),
  full("a4-4-full", { cols: 2, rows: 2, w: 105, h: 148 }, "3483"),
  divided("a4-badges", papers.a4, 2, 4, 10, 4),
  divided("a4-cards", papers.a4, 3, 8, 10, 4),
  divided("a4-whole", across(papers.a4), 1, 1, 0, 0),
  us("us-80", { cols: 4, rows: 20, w: 1.75 * inch, h: 0.5 * inch, gapX: 0.3125 * inch }, { codes: "5167" }),
  us("us-30", { cols: 3, rows: 10, w: 2.625 * inch, h: inch, gapX: 0.125 * inch }, { codes: "5160" }),
  us("us-20", { cols: 2, rows: 10, w: 4 * inch, h: inch, gapX: 0.1875 * inch }, { codes: "5161" }),
  us("us-14", { cols: 2, rows: 7, w: 4 * inch, h: (4 / 3) * inch, gapX: 0.1875 * inch }, { codes: "5162" }),
  us("us-10", { cols: 2, rows: 5, w: 4 * inch, h: 2 * inch, gapX: 0.1875 * inch }, { codes: "5163" }),
  us("us-6", { cols: 2, rows: 3, w: 4 * inch, h: (10 / 3) * inch, gapX: 0.1875 * inch }, { codes: "5164" }),
  divided("us-badges", papers.letter, 2, 4, 10, 4),
  divided("us-whole", across(papers.letter), 1, 1, 0, 0),
  roll(57, 32),
  roll(62, 29),
  roll(80, 50),
  roll(100, 50),
  roll(100, 150),
];
export const stockOf = (id: string): Stock => stocks.find((stock) => stock.id === id) ?? stocks[3];

export const placesOn = (stock: Stock): number => stock.cols * stock.rows;
/** Sheets with many labels first, as people look for them: by how many there are on a sheet. */
export const byPlaces = (list: readonly Stock[]): Stock[] => list.toSorted((a, b) => placesOn(b) - placesOn(a));
/** How close the labels come to the edge of the paper, where most printers cannot print. */
export const edgeOf = ({ page, left, top, cols, rows, w, h, across, down }: Stock): number => Math.min(left, top, page.w - left - (cols - 1) * across - w, page.h - top - (rows - 1) * down - h);
/** The upper left corner of a place on the sheet. */
export const cornerOf = (stock: Stock, place: number): { x: number; y: number } => ({ x: stock.left + (place % stock.cols) * stock.across, y: stock.top + Math.floor(place / stock.cols) * stock.down });

/** What does not add up in a sheet the visitor described, or an empty list. */
export function problemsOf(stock: Stock): Problem[] {
  const found: Problem[] = [];
  const { page, cols, rows, w, h, left, top, across: stepX, down: stepY } = stock;
  if (![page.w, page.h, w, h].every((length) => Number.isFinite(length) && length >= 5 && length <= 1200)) found.push({ text: "Paper and labels have to be between 5 and 1200 mm." });
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 1 || rows < 1 || cols * rows > 400) found.push({ text: "Give the sheet at least one column and one row, and no more than 400 labels." });
  if (found.length) return found;
  const wide = left + (cols - 1) * stepX + w - page.w;
  const tall = top + (rows - 1) * stepY + h - page.h;
  if (left < 0 || top < 0) found.push({ text: "The first label starts outside the paper." });
  else {
    if (wide > 0.05) found.push({ text: "The labels are {count} mm wider than the paper.", values: { count: round(wide, 1) } });
    if (tall > 0.05) found.push({ text: "The labels are {count} mm taller than the paper.", values: { count: round(tall, 1) } });
  }
  if ((cols > 1 && stepX < w - 0.01) || (rows > 1 && stepY < h - 0.01)) found.push({ text: "The labels overlap. Make them smaller or move them apart." });
  return found;
}
