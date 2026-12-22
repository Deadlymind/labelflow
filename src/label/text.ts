// Sets a text into its box: breaks lines, and makes long texts smaller until they fit.
import type { FontId } from "./design";

/** Proportions of each typeface, for a type size of 1. */
export const shapes: Record<FontId, { cap: number; line: number; drop: number }> = {
  plain: { cap: 0.655, line: 1.16, drop: 0.21 },
  narrow: { cap: 0.655, line: 0.9, drop: 0.2 },
  serif: { cap: 0.708, line: 1.1, drop: 0.24 },
  hand: { cap: 0.61, line: 1, drop: 0.28 },
  mono: { cap: 0.73, line: 1.24, drop: 0.24 },
  stencil: { cap: 0.8, line: 1, drop: 0.1 },
};
/** Scripts with marks above and below the letters need more room. */
const tall = /[\p{Script=Arabic}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Thai}\p{Script=Hebrew}]/u;
const shapeOf = (font: FontId, text: string) => (tall.test(text) ? { cap: 0.86, line: 1.5, drop: 0.4 } : shapes[font]);

/** The width of a text set at size 1. */
export type Measure = (text: string) => number;

// Chinese and Japanese break between almost any two signs, other languages between words.
const pieces = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー、。！？）」』]|[^\s\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー、。！？）」』]+|\s+/gu;
const noStart = /^[ー、。！？）」』]$/;

/** Breaks one paragraph so that no line is wider than `room`, unless a single word is. */
export function wrapLine(text: string, room: number, measure: Measure): string[] {
  const lines: string[] = [];
  let line = "";
  for (const [piece] of text.matchAll(pieces)) {
    if (!line) {
      if (piece.trim()) line = piece;
      continue;
    }
    if (!piece.trim() || measure(line + piece) <= room || noStart.test(piece)) line += piece;
    else {
      lines.push(line.trimEnd());
      line = piece;
    }
  }
  if (line.trim() || !lines.length) lines.push(line.trimEnd());
  return lines;
}

type Setting = {
  /** The size the text ended up with, in the unit of the box. */
  size: number;
  lines: string[];
  /** The upper edge of the capitals, the baseline of the first line, both from the top of the box, and the distance to the next line. */
  top: number;
  first: number;
  step: number;
  /** Set smaller than asked for. */
  shrunk: boolean;
  /** Too long even at the smallest size: it runs out of the box. */
  spills: boolean;
};

type Wish = { text: string; font: FontId; size: number; w: number; h: number; wrap: boolean; stand: "top" | "middle" | "bottom" };

/** `smallest` is the size below which nobody can read it, in the unit of the box. */
export function setText({ text, font, size, w, h, wrap, stand }: Wish, measure: Measure, smallest: number): Setting {
  const { cap, line, drop } = shapeOf(font, text);
  const paragraphs = text.split("\n");
  const longest = (lines: readonly string[]) => Math.max(0, ...lines.map(measure));
  const tallness = (count: number) => cap + (count - 1) * line;
  // A line of capitals may use its whole box, because the room for descenders is only needed by some texts.
  const fits = (lines: readonly string[], at: number) => longest(lines) * at <= w + 0.001 && tallness(lines.length) * at <= h + 0.001;
  const floor = Math.min(size, smallest);

  let at = size;
  let lines = paragraphs;
  if (!wrap) {
    const wide = longest(paragraphs);
    at = Math.max(floor, Math.min(size, wide > 0 ? w / wide : size, h / tallness(paragraphs.length)));
  } else {
    for (;;) {
      lines = paragraphs.flatMap((paragraph) => wrapLine(paragraph, w / at, measure));
      if (fits(lines, at) || at <= floor) break;
      at = Math.max(floor, at * 0.965);
    }
  }
  const height = tallness(lines.length) * at;
  const top = stand === "top" ? 0 : stand === "middle" ? (h - height) / 2 : h - height - Math.min(drop * at, Math.max(0, h - height));
  return { size: at, lines, top, first: top + cap * at, step: line * at, shrunk: at < size - 0.001, spills: !fits(lines, at) };
}

/** Whether a text reads from right to left, by its first letter. */
export function readsLeftwards(text: string, otherwise = false): boolean {
  const first = /\p{L}/u.exec(text)?.[0];
  return first ? /[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(first) : otherwise;
}
