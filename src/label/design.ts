// A label design: a size and the parts on it, from back to front. Lengths in mm, type in points.
import type { CodeKind, Level } from "./codes";
import { codeKinds, levels } from "./codes";
import { mostlyEan } from "./codes/ean13";
import { fieldsOf, missingFields, numberField, renameField } from "./fields";

export const fonts = ["plain", "narrow", "serif", "hand", "mono", "stencil"] as const;
export type FontId = (typeof fonts)[number];
export type Turn = 0 | 90 | 180 | 270;
type Align = "left" | "center" | "right";

type Box = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Quarter turns of the contents inside the box. */
  turn?: Turn;
};
export type TextPart = Box & {
  kind: "text";
  text: string;
  font: FontId;
  /** Points. Long texts are set smaller until they fit. */
  size: number;
  weight: number;
  colour: string;
  align: Align;
  stand: "top" | "middle" | "bottom";
  /** Break into lines, or stay on one line. */
  wrap: boolean;
};
export type CodePart = Box & { kind: "code"; code: CodeKind; text: string; colour: string; /** Print the text below the bars. */ readable: boolean; level: Level; /** Where its text is empty, there is no code. Otherwise a crossed-out box says that one is missing. */ optional?: boolean };
export type PicturePart = Box & { kind: "picture"; picture: string; fit: "contain" | "cover"; /** A column with file names, for a picture on each label. */ from?: string };
export type LinePart = Box & { kind: "line"; colour: string; dash: "solid" | "dashed" | "dotted" };
export type ShapePart = Box & { kind: "box"; fill: string | null; colour: string | null; thick: number; round: number; oval?: boolean };
export type Part = TextPart | CodePart | PicturePart | LinePart | ShapePart;

export type Design = {
  name: string;
  w: number;
  h: number;
  parts: readonly Part[];
};

export const point = 25.4 / 72;

let count = 0;
/** A name for a new part that no other part has. */
export function newId(): string {
  count += 1;
  return `${Date.now().toString(36)}${count.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

export const partOf = (design: Design, id: string): Part | undefined => design.parts.find((part) => part.id === id);

/** Changes some parts and leaves the others untouched. */
export const change = (design: Design, ids: ReadonlySet<string> | string, how: (part: Part) => Part): Design => ({
  ...design,
  parts: design.parts.map((part) => ((typeof ids === "string" ? part.id === ids : ids.has(part.id)) ? how(part) : part)),
});

export const remove = (design: Design, ids: ReadonlySet<string>): Design => ({ ...design, parts: design.parts.filter((part) => !ids.has(part.id)) });
export const add = (design: Design, ...parts: Part[]): Design => ({ ...design, parts: [...design.parts, ...parts] });

/** Copies parts a little to the side, as a new layer on top. */
export function duplicate(design: Design, ids: ReadonlySet<string>, by = 2): { design: Design; ids: string[] } {
  const copies = design.parts.filter((part) => ids.has(part.id)).map((part) => ({ ...part, id: newId(), x: part.x + by, y: part.y + by }));
  return { design: add(design, ...copies), ids: copies.map((part) => part.id) };
}

/** Moves parts one step towards the front or the back, or all the way. */
export function restack(design: Design, ids: ReadonlySet<string>, to: "front" | "back" | "forward" | "backward"): Design {
  const parts = [...design.parts];
  if (to === "front" || to === "back") {
    const [moved, rest] = [parts.filter((part) => ids.has(part.id)), parts.filter((part) => !ids.has(part.id))];
    return { ...design, parts: to === "front" ? [...rest, ...moved] : [...moved, ...rest] };
  }
  const step = to === "forward" ? -1 : 1;
  for (let at = to === "forward" ? parts.length - 2 : 1; at >= 0 && at < parts.length; at += step) {
    const other = at - step;
    if (ids.has(parts[at].id) && !ids.has(parts[other].id)) [parts[at], parts[other]] = [parts[other], parts[at]];
  }
  return { ...design, parts };
}

export type Rect = { x: number; y: number; w: number; h: number };
/** The smallest box around some parts. */
export function around(parts: readonly Rect[]): Rect {
  const x = Math.min(...parts.map((part) => part.x));
  const y = Math.min(...parts.map((part) => part.y));
  return { x, y, w: Math.max(...parts.map((part) => part.x + part.w)) - x, h: Math.max(...parts.map((part) => part.y + part.h)) - y };
}

export type Edge = "left" | "centre" | "right" | "top" | "middle" | "bottom";
/** Lines parts up with each other, or a single one with the label. */
export function line(design: Design, ids: ReadonlySet<string>, edge: Edge): Design {
  const chosen = design.parts.filter((part) => ids.has(part.id));
  if (!chosen.length) return design;
  const frame = chosen.length > 1 ? around(chosen) : { x: 0, y: 0, w: design.w, h: design.h };
  return change(design, ids, (part) => {
    if (edge === "left") return { ...part, x: frame.x };
    if (edge === "centre") return { ...part, x: frame.x + (frame.w - part.w) / 2 };
    if (edge === "right") return { ...part, x: frame.x + frame.w - part.w };
    if (edge === "top") return { ...part, y: frame.y };
    if (edge === "middle") return { ...part, y: frame.y + (frame.h - part.h) / 2 };
    return { ...part, y: frame.y + frame.h - part.h };
  });
}

/** Gives three or more parts the same distance from each other. The outer two stay where they are. */
export function spread(design: Design, ids: ReadonlySet<string>, axis: "x" | "y"): Design {
  const size = axis === "x" ? "w" : "h";
  const chosen = design.parts.filter((part) => ids.has(part.id)).toSorted((a, b) => a[axis] + a[size] / 2 - b[axis] - b[size] / 2);
  if (chosen.length < 3) return design;
  const [first, last] = [chosen[0], chosen[chosen.length - 1]];
  const inner = chosen.slice(1, -1);
  const gap = (last[axis] - first[axis] - first[size] - inner.reduce((sum, part) => sum + part[size], 0)) / (chosen.length - 1);
  const places = new Map<string, number>();
  let at = first[axis] + first[size] + gap;
  for (const part of inner) {
    places.set(part.id, Number(at.toFixed(2)));
    at += part[size] + gap;
  }
  return change(design, new Set(places.keys()), (part) => ({ ...part, [axis]: places.get(part.id) }));
}

/** What holds on to a side of the label when the label becomes wider. */
type Hold = "start" | "end" | "both" | "middle";
function holdsOf(design: Design): (part: Part) => Hold {
  const right = (part: Part) => design.w - part.x - part.w;
  const wide = (part: Part) => part.w >= design.w * 0.8;
  // Bands and boxes that touch the edge say nothing about the margin of the words.
  const inner = design.parts.filter((part) => part.x > 0.05 && right(part) > 0.05);
  const margin = { start: Math.min(...inner.map((part) => part.x)) + 0.5, end: Math.min(...inner.map(right)) + 0.5 };
  const texts = design.parts.filter((part) => part.kind === "text");
  const besideText = (part: Part, align: Align) => texts.some((text) => text.align === align && !text.turn && Math.abs(align === "right" ? right(text) - right(part) : text.x - part.x) < 0.2);
  return (part) => {
    const even = Math.abs(part.x - right(part)) <= design.w * 0.02;
    const nearest = part.x <= right(part) ? "start" : "end";
    if (part.kind === "picture" || part.kind === "code") {
      if (!even) return nearest;
      return besideText(part, "left") ? "start" : besideText(part, "right") ? "end" : "middle";
    }
    if (wide(part)) return "both";
    // Words grow towards the free side: what starts somewhere keeps its start, and its end if that was the margin.
    const flows = part.turn ? undefined : part.kind === "text" ? part.align : part.kind === "line" && part.w >= part.h ? (besideText(part, "left") ? "left" : besideText(part, "right") ? "right" : undefined) : undefined;
    if (flows === "left") return right(part) <= margin.end ? "both" : "start";
    if (flows === "right") return part.x <= margin.start ? "both" : "end";
    return even ? "middle" : nearest;
  };
}

/** Shares extra height out between the rows of a design. Large gaps take more of it than small ones, so groups stay together. */
function sharedOut(design: Design, extra: number, tall: (part: Part) => boolean): (part: Part) => number {
  const rows: { from: number; to: number }[] = [];
  for (const part of design.parts.filter((one) => !tall(one)).toSorted((a, b) => a.y - b.y)) {
    const last = rows[rows.length - 1];
    if (last && part.y < last.to + 0.05) last.to = Math.max(last.to, part.y + part.h);
    else rows.push({ from: part.y, to: part.y + part.h });
  }
  const gaps = [...rows, { from: design.h, to: design.h }].map((row, index) => Math.max(0, row.from - (index ? rows[index - 1].to : 0)) ** 2);
  const all = gaps.reduce((sum, gap) => sum + gap, 0);
  let shift = 0;
  const shifts = rows.map((_, index) => {
    shift += all ? (gaps[index] / all) * extra : 0;
    return shift;
  });
  return (part) => shifts[rows.findIndex((row) => part.y >= row.from - 0.01 && part.y <= row.to + 0.01)] ?? 0;
}

/**
 * Fits a design to another label. Letters and codes keep their proportions. What stood
 * at a margin stays there, and bands and frames follow the edges.
 */
export function resize(design: Design, w: number, h: number): Design {
  if (!design.parts.length || (Math.abs(design.w - w) < 0.05 && Math.abs(design.h - h) < 0.05)) return { ...design, w, h };
  const scale = Math.min(w / design.w, h / design.h);
  const holds = holdsOf(design);
  const tall = (part: Part) => (part.kind === "box" || part.kind === "line") && part.h >= design.h * 0.8;
  const down = sharedOut(design, h - design.h * scale, tall);
  return {
    ...design,
    w,
    h,
    parts: design.parts.map((part) => {
      const [left, right, below] = [part.x * scale, (design.w - part.x - part.w) * scale, (design.h - part.y - part.h) * scale];
      const hold = holds(part);
      const box = { x: left, y: part.y * scale + down(part), w: part.w * scale, h: part.h * scale };
      if (hold === "both") box.w = w - left - right;
      if (hold === "end") box.x = w - right - box.w;
      if (hold === "middle") box.x = (w - box.w + left - right) / 2;
      if (tall(part)) [box.y, box.h] = [part.y * scale, h - part.y * scale - below];
      if (part.kind === "text") return { ...part, ...box, size: Math.max(3, Math.round(part.size * scale * 2) / 2) };
      if (part.kind === "box") return { ...part, ...box, thick: part.thick * scale, round: part.round * scale };
      if (part.kind === "line") return part.w >= part.h ? { ...part, ...box, h: part.h } : { ...part, ...box, w: part.w };
      return { ...part, ...box };
    }),
  };
}

/** Swaps left and right, for languages that are written from right to left. */
export const mirrored = (design: Design): Design => ({
  ...design,
  parts: design.parts.map((part) => {
    const x = design.w - part.x - part.w;
    if (part.kind !== "text") return { ...part, x };
    return { ...part, x, align: part.align === "left" ? "right" : part.align === "right" ? "left" : "center" };
  }),
});

/** Every text of a design that can hold columns. */
const textsOf = (design: Design): string[] => design.parts.flatMap((part) => (part.kind === "text" || part.kind === "code" ? [part.text] : part.kind === "picture" && part.from ? [`{${part.from}}`] : []));
export const columnsOf = (design: Design): string[] => fieldsOf(textsOf(design).join("\n")).filter((name) => name !== numberField);

const inTexts = (design: Design, how: (text: string) => string): Design => ({
  ...design,
  parts: design.parts.map((part) => {
    if (part.kind === "text" || part.kind === "code") return { ...part, text: how(part.text) };
    if (part.kind === "picture" && part.from) return { ...part, from: how(`{${part.from}}`).slice(1, -1) };
    return part;
  }),
});
export const renameIn = (design: Design, from: string, to: string): Design => inTexts(design, (text) => renameField(text, from, to));

const digits = /^[\d\s-]{8,20}$/;
/**
 * Points a design at the columns of another table: first by name, then codes to
 * columns that hold codes (article numbers before telephone numbers), then in order.
 * Returns what went where.
 */
export function bind(design: Design, columns: readonly string[], sample: readonly (readonly string[])[]): { design: Design; moved: { from: string; to: string }[] } {
  const wanted = missingFields(textsOf(design).join("\n"), columns);
  if (!wanted.length || !columns.length) return { design, moved: [] };
  const taken = new Set(columnsOf(design).filter((name) => !wanted.includes(name)).map((name) => name.toLocaleLowerCase()));
  const free = columns.filter((name) => !taken.has(name.toLocaleLowerCase()));
  const filled = (name: string) => sample.map((cells) => (cells[columns.indexOf(name)] ?? "").trim()).filter(Boolean);
  const holds = (name: string, test: RegExp) => filled(name).length > 0 && filled(name).every((cell) => test.test(cell));
  const inCodes = new Set(design.parts.flatMap((part) => (part.kind === "code" ? fieldsOf(part.text) : [])).map((name) => name.toLocaleLowerCase()));
  const inBars = new Set(design.parts.flatMap((part) => (part.kind === "code" && part.code !== "qr" ? fieldsOf(part.text) : [])).map((name) => name.toLocaleLowerCase()));
  const moved: { from: string; to: string }[] = [];
  const take = (from: string, to: string | undefined) => {
    if (!to) return;
    free.splice(free.indexOf(to), 1);
    moved.push({ from, to });
  };
  for (const name of wanted.filter((one) => inCodes.has(one.toLocaleLowerCase()))) take(name, free.find((one) => mostlyEan(filled(one))) ?? free.find((one) => holds(one, digits)) ?? free.find((one) => /code|sku|ean|upc|gtin|barcode|id\b|no\.?$|nummer|number/i.test(one)));
  for (const name of wanted.filter((one) => !moved.some(({ from }) => from === one) && !inBars.has(one.toLocaleLowerCase()))) take(name, free.find((one) => !holds(one, digits)) ?? free[0]);
  // All at once, so that no column is renamed twice.
  const places = new Map(moved.map(({ from }, index) => [from, `\u0001${index}\u0001`]));
  let next = design;
  for (const [from, place] of places) next = renameIn(next, from, place);
  moved.forEach(({ to }, index) => {
    next = renameIn(next, `\u0001${index}\u0001`, to);
  });
  return { design: next, moved };
}

const number = (value: unknown, low: number, high: number, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback);
const oneOf = <T>(value: unknown, list: readonly T[], fallback: T): T => (list.includes(value as T) ? (value as T) : fallback);
const words = (value: unknown, most: number) => (typeof value === "string" ? value.slice(0, most) : "");
const ink = (value: unknown, fallback: string) => (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback);

/** Reads a design from a file or from storage. Anything that is not a design comes back as undefined, odd values are put right. */
export function readDesign(data: unknown): Design | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  const source = data as Record<string, unknown>;
  const [w, h] = [number(source.w, 5, 1200, 0), number(source.h, 5, 1200, 0)];
  if (!w || !h || !Array.isArray(source.parts)) return undefined;
  const parts = source.parts.slice(0, 200).flatMap((entry: unknown): Part[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const part = entry as Record<string, unknown>;
    const box: Box = {
      id: newId(),
      x: number(part.x, -1200, 1200, 0),
      y: number(part.y, -1200, 1200, 0),
      w: number(part.w, 0.05, 1200, 20),
      h: number(part.h, 0.05, 1200, 10),
      turn: oneOf<Turn>(part.turn, [0, 90, 180, 270], 0),
    };
    if (part.kind === "text") {
      return [{ ...box, kind: "text", text: words(part.text, 4000), font: oneOf(part.font, fonts, "plain"), size: number(part.size, 2, 400, 12), weight: number(part.weight, 100, 1000, 400), colour: ink(part.colour, "#1e1808"), align: oneOf<Align>(part.align, ["left", "center", "right"], "left"), stand: oneOf(part.stand, ["top", "middle", "bottom"] as const, "top"), wrap: part.wrap === true }];
    }
    if (part.kind === "code") return [{ ...box, kind: "code", code: oneOf<CodeKind>(part.code, codeKinds, "code128"), text: words(part.text, 4000), colour: ink(part.colour, "#1e1808"), readable: part.readable !== false, level: oneOf(part.level, levels, "M"), ...(part.optional === true ? { optional: true } : {}) }];
    if (part.kind === "picture") return [{ ...box, kind: "picture", picture: words(part.picture, 80), fit: oneOf(part.fit, ["contain", "cover"] as const, "contain"), ...(part.from ? { from: words(part.from, 120) } : {}) }];
    if (part.kind === "line") return [{ ...box, kind: "line", colour: ink(part.colour, "#1e1808"), dash: oneOf(part.dash, ["solid", "dashed", "dotted"] as const, "solid") }];
    if (part.kind === "box") return [{ ...box, kind: "box", fill: part.fill === null ? null : ink(part.fill, "#ffffff"), colour: part.colour === null ? null : ink(part.colour, "#1e1808"), thick: number(part.thick, 0, 50, 0.3), round: number(part.round, 0, 600, 0), oval: part.oval === true }];
    return [];
  });
  return { name: words(source.name, 80), w, h, parts };
}
