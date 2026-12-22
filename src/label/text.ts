// Sets a text into its box: breaks lines, and makes long texts smaller until they fit.
import type { FontId } from "./design";

/** For a type size of 1: how far letters stand above the baseline, how far they hang below it, and the way to the next line. */
type Shape = { cap: number; line: number; drop: number };
/** The typefaces that draw: those to choose from, and three that step in for them. */
export type Face = FontId | "plainToo" | "narrowToo" | "handToo";
/** Latin letters in each typeface. */
export const shapes: Record<Face, Shape> = {
  plain: { cap: 0.655, line: 1.16, drop: 0.21 },
  narrow: { cap: 0.655, line: 0.9, drop: 0.2 },
  serif: { cap: 0.708, line: 1.1, drop: 0.24 },
  hand: { cap: 0.61, line: 1, drop: 0.28 },
  mono: { cap: 0.73, line: 1.24, drop: 0.24 },
  stencil: { cap: 0.8, line: 1, drop: 0.1 },
  plainToo: { cap: 0.715, line: 1.16, drop: 0.21 },
  narrowToo: { cap: 0.8, line: 1, drop: 0.21 },
  handToo: { cap: 0.72, line: 1, drop: 0.28 },
};
const standIns: Partial<Record<FontId, Face>> = { plain: "plainToo", narrow: "narrowToo", hand: "handToo" };
/** Latin letters that Sofia Sans and Caveat do not have, above all those of Vietnamese. */
const rare = /[ĈĉĔĕĜĝĤĥĨĩĬĭĴĵŎŏŜŝŨũŬŭƠơƯưǍ-ǜḀ-ṿẆ-ẛẠ-ựỴ-ỹ]/;
/** Among Vietnamese names, those without such a letter change over too, or the labels would not match. */
const everywhere = () => typeof document !== "undefined" && document.documentElement.lang === "vi";
/** The typeface for a text. One strange letter in the middle of a name looks like an accident, so the whole text changes over. */
export const faceFor = (font: FontId, text: string): Face => ((everywhere() || rare.test(text.normalize("NFC"))) && standIns[font]) || font;
/** How high accents reach that stand on accents. On capitals they stand higher still. */
const peak = (font: Face, text: string): number => (/[ẤẦẨẪẮẰẲẴẾỀỂỄỐỒỔỖ]/.test(text) ? 1.15 : font.endsWith("Too") || rare.test(text) ? 0.95 : 0);

/** Other scripts have proportions of their own, whatever the typeface is called. Measured on the typefaces that draw them. */
const scripts: readonly (Shape & { signs: RegExp })[] = [
  { signs: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u, cap: 0.85, line: 1.2, drop: 0.1 },
  { signs: /\p{Script=Arabic}/u, cap: 0.74, line: 1.5, drop: 0.42 },
  { signs: /[\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Thai}]/u, cap: 0.9, line: 1.45, drop: 0.28 },
];
function scriptIn(text: string): Shape | undefined {
  const found = scripts.filter(({ signs }) => signs.test(text));
  if (!found.length) return undefined;
  const most = (key: keyof Shape) => Math.max(...found.map((one) => one[key]));
  return { cap: most("cap"), line: most("line"), drop: most("drop") };
}
const tallness = ({ cap, line }: Shape, lines: number) => cap + (lines - 1) * line;

/** The width of a text set at size 1. */
export type Measure = (text: string) => number;

// Chinese and Japanese break between almost any two signs, other languages between words.
const pieces = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー、。！？）」』]|[^\s\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー、。！？）」』]+|\s+/gu;
const noStart = /^[ー、。！？）」』]$/;

/** Breaks one paragraph so that no line is wider than `room`, unless a single word is. */
export function wrapLine(text: string, room: number, measure: Measure): string[] {
  const lines: string[] = [];
  let line = "";
  /** Where the last piece of the line begins. */
  let last = 0;
  const begin = (piece: string) => {
    line = piece;
    last = 0;
  };
  for (const [piece] of text.matchAll(pieces)) {
    if (!line) {
      if (piece.trim()) begin(piece);
    } else if (!piece.trim() || measure(line + piece) <= room) {
      if (piece.trim() && !noStart.test(piece)) last = line.length;
      line += piece;
    } else if (!noStart.test(piece)) {
      lines.push(line.trimEnd());
      begin(piece);
    } else {
      // A full stop never begins a line. The sign before it comes along, unless it is all there is.
      const rest = line.slice(0, last).trimEnd();
      if (rest) lines.push(rest);
      begin(`${rest ? line.slice(last) : line}${piece}`);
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

type Wish = { text: string; font: Face; size: number; w: number; h: number; wrap: boolean; stand: "top" | "middle" | "bottom" };

/** `smallest` is the size below which nobody can read it, in the unit of the box. */
export function setText({ text, font, size, w, h, wrap, stand }: Wish, measure: Measure, smallest: number): Setting {
  const latin = shapes[font];
  const script = scriptIn(text);
  /** What stands above the capitals. */
  const over = script ? 0 : Math.max(0, peak(font, text) - latin.cap);
  const shape = script ?? { ...latin, line: latin.line + over };
  const paragraphs = text.split("\n");
  const longest = (lines: readonly string[]) => Math.max(0, ...lines.map(measure));
  /** The largest size at which so many lines fit into the height. */
  const largest = (count: number) => {
    const at = h / (over + tallness(shape, count));
    if (!script) return at;
    // Latin capitals may fill the whole box, and the few letters that hang down reach out of it. Designs leave room
    // for that. Scripts in which most letters hang down get half of that room, or they would crowd the next line.
    const reach = Math.max(h, (tallness(latin, count) + latin.drop / 2) * Math.min(size, h / tallness(latin, count)));
    return Math.min(at, reach / (tallness(script, count) + script.drop));
  };
  const fits = (lines: readonly string[], at: number) => longest(lines) * at <= w + 0.001 && at <= largest(lines.length) + 0.001;
  const floor = Math.min(size, smallest);

  let at = size;
  let lines = paragraphs;
  if (!wrap) {
    const wide = longest(paragraphs);
    at = Math.max(floor, Math.min(size, wide > 0 ? w / wide : size, largest(paragraphs.length)));
  } else {
    const broken = (tried: number) => paragraphs.flatMap((paragraph) => wrapLine(paragraph, w / tried, measure));
    lines = broken(size);
    if (!fits(lines, size) && floor < size) {
      // Every step is a little smaller than the one before. What fits at one size fits at all smaller ones, so each try rules out half of the steps.
      const sizeAt = (step: number) => Math.max(floor, size * 0.965 ** step);
      let [low, high] = [1, Math.ceil(Math.log(floor / size) / Math.log(0.965))];
      while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (fits(broken(sizeAt(middle)), sizeAt(middle))) high = middle;
        else low = middle + 1;
      }
      at = sizeAt(low);
      lines = broken(at);
    }
  }
  const height = tallness(shape, lines.length) * at;
  const below = shape.drop * at;
  // In the middle stand the capitals, or everything where most letters hang down.
  const least = over * at;
  const top = stand === "top" ? least : stand === "middle" ? Math.max(least, (h - height - (script ? below : 0)) / 2) : h - height - Math.min(below, Math.max(0, h - height - least));
  return { size: at, lines, top, first: top + shape.cap * at, step: shape.line * at, shrunk: at < size - 0.001, spills: !fits(lines, at) };
}

/** Whether a text reads from right to left, by its first letter. */
export function readsLeftwards(text: string, otherwise = false): boolean {
  const first = /\p{L}/u.exec(text)?.[0];
  return first ? /[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(first) : otherwise;
}
