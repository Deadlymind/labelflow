// Helps parts to line up while they are dragged. All lengths in mm.
import type { Rect } from "./design";

export type Guide = { axis: "x" | "y"; at: number; from: number; to: number };
export type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

type Line = { at: number; from: number; to: number };
/** The lines worth sticking to: edges and middle of the label and of the other parts. */
function linesOf(label: { w: number; h: number }, others: readonly Rect[]): { x: Line[]; y: Line[] } {
  const x: Line[] = [0, label.w / 2, label.w].map((at) => ({ at, from: 0, to: label.h }));
  const y: Line[] = [0, label.h / 2, label.h].map((at) => ({ at, from: 0, to: label.w }));
  for (const other of others) {
    for (const at of [other.x, other.x + other.w / 2, other.x + other.w]) x.push({ at, from: other.y, to: other.y + other.h });
    for (const at of [other.y, other.y + other.h / 2, other.y + other.h]) y.push({ at, from: other.x, to: other.x + other.w });
  }
  return { x, y };
}

function nearest(points: readonly number[], lines: readonly Line[], reach: number): { by: number; line: Line; at: number } | undefined {
  let best: { by: number; line: Line; at: number } | undefined;
  for (const point of points) {
    for (const line of lines) {
      const by = line.at - point;
      if (Math.abs(by) <= reach && (!best || Math.abs(by) < Math.abs(best.by) - 1e-6)) best = { by, line, at: line.at };
    }
  }
  return best;
}

const guide = (axis: "x" | "y", hit: { at: number }, lines: readonly Line[], moved: Rect): Guide => {
  // The guide runs along everything that shares the line.
  const along = lines.filter((line) => Math.abs(line.at - hit.at) < 0.02);
  const [from, to] = axis === "x" ? [moved.y, moved.y + moved.h] : [moved.x, moved.x + moved.w];
  return { axis, at: hit.at, from: Math.min(from, ...along.map((line) => line.from)), to: Math.max(to, ...along.map((line) => line.to)) };
};

/** Half millimetres are easy to repeat by hand. */
const even = (value: number) => Math.round(value * 2) / 2;

type Scene = { label: { w: number; h: number }; others: readonly Rect[]; reach: number; free?: boolean };

/** Where a box may go when it is dragged by `dx`, `dy`. */
export function moveBox(box: Rect, dx: number, dy: number, { label, others, reach, free }: Scene): { dx: number; dy: number; guides: Guide[] } {
  if (free) return { dx, dy, guides: [] };
  const moved = { ...box, x: box.x + dx, y: box.y + dy };
  const lines = linesOf(label, others);
  const x = nearest([moved.x, moved.x + moved.w / 2, moved.x + moved.w], lines.x, reach);
  const y = nearest([moved.y, moved.y + moved.h / 2, moved.y + moved.h], lines.y, reach);
  const result = { ...moved, x: x ? moved.x + x.by : even(moved.x), y: y ? moved.y + y.by : even(moved.y) };
  return {
    dx: result.x - box.x,
    dy: result.y - box.y,
    guides: [...(x ? [guide("x", x, lines.x, result)] : []), ...(y ? [guide("y", y, lines.y, result)] : [])],
  };
}

/** The new box when a handle is dragged. `ratio` keeps the proportions, as for pictures and QR codes. */
export function sizeBox(box: Rect, handle: Handle, dx: number, dy: number, { label, others, reach, free }: Scene, ratio = false, least = 1): { box: Rect; guides: Guide[] } {
  const lines = linesOf(label, others);
  const guides: Guide[] = [];
  let [left, top, right, bottom] = [box.x, box.y, box.x + box.w, box.y + box.h];
  const settle = (value: number, axis: "x" | "y"): number => {
    if (free) return value;
    const hit = nearest([value], lines[axis], reach);
    if (!hit) return even(value);
    guides.push(guide(axis, hit, lines[axis], box));
    return value + hit.by;
  };
  if (handle.includes("w")) left = Math.min(settle(left + dx, "x"), right - least);
  if (handle.includes("e")) right = Math.max(settle(right + dx, "x"), left + least);
  if (handle.includes("n")) top = Math.min(settle(top + dy, "y"), bottom - least);
  if (handle.includes("s")) bottom = Math.max(settle(bottom + dy, "y"), top + least);
  if (ratio && box.w > 0 && box.h > 0) {
    const wide = (right - left) / box.w;
    const high = (bottom - top) / box.h;
    const scale = handle === "n" || handle === "s" ? high : handle === "e" || handle === "w" ? wide : Math.max(wide, high);
    const [w, h] = [box.w * scale, box.h * scale];
    if (handle.includes("w")) left = right - w;
    else right = left + w;
    if (handle.includes("n")) top = bottom - h;
    else bottom = top + h;
  }
  return { box: { x: left, y: top, w: right - left, h: bottom - top }, guides };
}
