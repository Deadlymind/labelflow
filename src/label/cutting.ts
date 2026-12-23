// Paper that is cut by hand: where to cut, and how far colour runs over the edge of a label.
import type { Design, Part } from "./design";
import { cornerOf, type Stock } from "./stock";

export const guideKinds = ["none", "lines", "marks"] as const;
export type Guides = (typeof guideKinds)[number];

/** As far as this colour runs over the edge, in mm, so that no white is left where a cut is not exact. */
export const bleed = 2;
/** The marks begin a little outside of it. */
const [air, long] = [0.5, 5];
/** In a narrower margin, too little of a mark is left. Most printers cannot reach the outer 4 mm. */
const leastMargin = 8;

const marginsOf = ({ page, left, top, cols, rows, w, h, across, down }: Stock) => ({ left, top, right: page.w - left - (cols - 1) * across - w, bottom: page.h - top - (rows - 1) * down - h });

type Point = [x: number, y: number];
/** Short lines in the margins, in line with every edge of the labels, for a ruler to be put on. None where there is no room for them. */
export function marksOn(stock: Stock): [from: Point, to: Point][] {
  const { page, cols, rows, w, h } = stock;
  const { left, top, right, bottom } = marginsOf(stock);
  if (!stock.plain || Math.min(left, top, right, bottom) < leastMargin) return [];
  // Labels without a gap between them share an edge.
  const edges = (all: number[]) => all.toSorted((a, b) => a - b).filter((edge, index, sorted) => !index || edge - sorted[index - 1] > 0.05);
  const columns = edges(Array.from({ length: cols }, (_, col) => cornerOf(stock, col).x).flatMap((x) => [x, x + w]));
  const lines = edges(Array.from({ length: rows }, (_, row) => cornerOf(stock, row * cols).y).flatMap((y) => [y, y + h]));
  const reach = (margin: number) => [Math.max(0, margin - bleed - air - long), margin - bleed - air];
  const [[l0, l1], [t0, t1], [r0, r1], [b0, b1]] = [left, top, right, bottom].map(reach);
  return [
    ...columns.flatMap((x): [Point, Point][] => [
      [[x, t0], [x, t1]],
      [[x, page.h - b1], [x, page.h - b0]],
    ]),
    ...lines.flatMap((y): [Point, Point][] => [
      [[l0, y], [l1, y]],
      [[page.w - r1, y], [page.w - r0, y]],
    ]),
  ];
}

/** What may be printed beyond each side of a label, in mm. */
export type Over = { left: number; top: number; right: number; bottom: number };
/** Two neighbours share the gap between them. */
export function overAt(stock: Stock, place: number): Over {
  const [col, row] = [place % stock.cols, Math.floor(place / stock.cols)];
  const margins = marginsOf(stock);
  const [gapX, gapY] = [(stock.across - stock.w) / 2, (stock.down - stock.h) / 2];
  const most = (room: number) => Math.min(bleed, Math.max(0, room));
  return {
    left: most(col ? gapX : margins.left),
    right: most(col < stock.cols - 1 ? gapX : margins.right),
    top: most(row ? gapY : margins.top),
    bottom: most(row < stock.rows - 1 ? gapY : margins.bottom),
  };
}

/** What can go on beyond the edge without looking any different on the label: plain colour, whole lines, and pictures that fill their frame. */
const goesOn = (part: Part): boolean => {
  if (part.kind === "box") return part.fill !== null && !part.oval && !part.round && !(part.colour && part.thick);
  if (part.kind === "line") return part.dash === "solid";
  return part.kind === "picture" && part.fit === "cover";
};
/** Nobody sees a tenth of a millimetre on the screen. */
const near = 0.3;
/** The parts of a design, and those that reach the edge of the label go over it. */
export function overEdge({ w, h, parts }: Design): Part[] {
  return parts.map((part) => {
    if (!goesOn(part)) return part;
    const [left, top, right, bottom] = [part.x, part.y, w - part.x - part.w, h - part.y - part.h].map((space) => (space <= near ? Math.max(0, space + bleed) : 0));
    return left || top || right || bottom ? { ...part, x: part.x - left, y: part.y - top, w: part.w + left + right, h: part.h + top + bottom } : part;
  });
}
