// Which part of a label is meant by a point or by a frame drawn around it. Lengths in mm.
import type { Design, Part, Rect } from "./design";

const holds = ({ x, y, w, h }: Rect, px: number, py: number, by = 0) => px >= x - by && px <= x + w + by && py >= y - by && py <= y + h + by;

function covers(part: Part, x: number, y: number, by: number, rim: number): boolean {
  if (!holds(part, x, y, by)) return false;
  if (part.kind !== "box" || part.fill) return true;
  // A frame without a filling is only there where its line is. What lies inside it stays in reach.
  const edge = part.thick + rim;
  return !(part.w > 2 * edge && part.h > 2 * edge && holds({ x: part.x + edge, y: part.y + edge, w: part.w - 2 * edge, h: part.h - 2 * edge }, x, y));
}

/** The uppermost part at a place. `reach` helps with thin lines, and what is chosen already goes first. */
export function partAt({ parts }: Design, x: number, y: number, reach: number, chosen: ReadonlySet<string> = new Set()): Part | undefined {
  for (const by of [0, reach]) {
    const hits = parts.filter((part) => covers(part, x, y, by, reach));
    if (hits.length) return hits.findLast((part) => chosen.has(part.id)) ?? hits.at(-1);
  }
  return undefined;
}

/** The parts a frame drawn with the pointer catches. Boxes have to lie inside it, or every background would come along. */
export const partsIn = ({ parts }: Design, frame: Rect): Part[] =>
  parts.filter((part) =>
    part.kind === "box"
      ? part.x >= frame.x && part.y >= frame.y && part.x + part.w <= frame.x + frame.w && part.y + part.h <= frame.y + frame.h
      : part.x < frame.x + frame.w && part.x + part.w > frame.x && part.y < frame.y + frame.h && part.y + part.h > frame.y,
  );
