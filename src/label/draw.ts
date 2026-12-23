// Draws one label. The same steps go to the screen and into the PDF, so what
// people see is what they print. Everything is in mm.
import { encode, problemOf } from "./codes";
import { runsOf } from "./codes/qr";
import { type Over, overEdge } from "./cutting";
import { type CodePart, type Design, type Part, point, type Rect, type TextPart } from "./design";
import { compile, type Filled } from "./fields";
import { type Face, faceFor, type Measure, readsLeftwards, setText, shapes } from "./text";

type Lettering = { font: Face; weight: number; colour: string };
/** Something that can draw: a canvas on the screen, or a page of a PDF. */
export type Pen = {
  /** Many rectangles as one shape, such as the bars of a code. */
  rects: (list: readonly Rect[], colour: string) => void;
  box: (rect: Rect, look: { fill: string | null; colour: string | null; thick: number; round: number; oval: boolean }) => void;
  stroke: (from: [number, number], to: [number, number], look: { colour: string; thick: number; dash: "solid" | "dashed" | "dotted" }) => void;
  /** One line of text. `x` is its left end, middle or right end, `y` the baseline. */
  text: (text: string, x: number, y: number, size: number, look: Lettering & { align: "left" | "center" | "right"; leftwards: boolean }) => void;
  picture: (id: string, rect: Rect, fit: "contain" | "cover") => void;
  /** Draws with the origin moved to a point and turned by quarter turns. */
  turned: (x: number, y: number, turn: number, draw: () => void) => void;
  /** Leaves out whatever lies outside a rectangle at the origin. */
  within: (w: number, h: number, draw: () => void) => void;
};

/** Measures a text set at size 1. */
export type Ruler = (font: Face, weight: number) => Measure;

/** A design made ready for a table: the texts know their columns. */
export type Ready = { design: Design; /** As they are drawn, from back to front. */ parts: readonly Part[]; texts: ReadonlyMap<string, Filled> };
/** `cut`: the label is cut out of plain paper along marks, so its colours run over the edge. */
export function prepare(design: Design, columns: readonly string[], cut = false): Ready {
  const texts = new Map<string, Filled>();
  for (const part of design.parts) {
    if (part.kind === "text" || part.kind === "code") texts.set(part.id, compile(part.text, columns));
    if (part.kind === "picture" && part.from) texts.set(part.id, compile(`{${part.from}}`, columns));
  }
  return { design, parts: cut ? overEdge(design) : design.parts, texts };
}

const nothing: Filled = () => "";
export type Values = { cells: readonly string[]; number: string };
export const textIn = (ready: Ready, part: Part, { cells, number }: Values): string => (ready.texts.get(part.id) ?? nothing)(cells, number);

/** Text gets no smaller than this, in points. Below it, no printer keeps the letters apart. */
const smallestType = 4;

/** The size of the contents of a part, before it is turned. */
export const inner = (part: Part) => (part.turn === 90 || part.turn === 270 ? { w: part.h, h: part.w } : { w: part.w, h: part.h });

export function settingOf(part: TextPart, words: string, ruler: Ruler) {
  // Some files write a letter and its accent as two signs. Typefaces know the two better as one.
  const text = words.normalize("NFC");
  const font = faceFor(part.font, text);
  // A typeface that steps in for another is set as tall as that one.
  const even = (shapes[part.font].cap / shapes[font].cap) * point;
  const setting = setText({ text, font, size: part.size * even, wrap: part.wrap, stand: part.stand, ...inner(part) }, ruler(font, part.weight), smallestType * even);
  return { ...setting, font, /** The size in the typeface that was chosen. */ points: setting.size / even };
}

/** How bold the letters below a code are. */
const digitWeight = 500;
/** Where the bars, the digits and the modules of a code go inside its box, and how many modules beside them have to stay empty. */
export function codeLayout(part: Pick<CodePart, "code" | "text" | "level" | "readable" | "turn" | "w" | "h">, text: string, ruler: Ruler) {
  const { w, h } = part.turn === 90 || part.turn === 270 ? { w: part.h, h: part.w } : { w: part.w, h: part.h };
  const code = encode(part.code, text, part.level);
  if (code.kind === "grid") {
    const side = Math.min(w, h);
    const module = side / code.grid.size;
    const [left, top] = [(w - side) / 2, (h - side) / 2];
    // The standard asks for four, but phones are content with two.
    return { module, quiet: [2, 2], digits: [], rects: runsOf(code.grid).map((run) => ({ x: left + run.x * module, y: top + run.y * module, w: run.width * module, h: run.height * module })) };
  }
  // The first digit of an EAN-13 stands to the left of its bars. A UPC has one on either side, an EAN-8 none.
  const ean = part.code === "ean13";
  const upc = ean && code.text.length === 12;
  const short = ean && code.text.length === 8;
  const lead = ean && !short && part.readable ? 9 : 0;
  const trail = upc && part.readable ? 9 : 0;
  const module = w / (lead + code.bars.width + trail);
  const words = (code.shown ?? code.text).replace(/[^ -~]/g, "·");
  // Letters wider than the bars would run into the empty space beside them, or off the label.
  const size = !part.readable ? 0 : Math.min(h * 0.3, ean ? module * 9.6 : Math.min(3.6, (w * 0.98) / Math.max(0.1, ruler("plain", digitWeight)(words))));
  const tall = part.readable ? h - size * 1.02 : h;
  const frame = (code.bars.frame ?? 0) * module;
  const rects = code.bars.bars.map((bar) => ({ x: (lead + bar.at) * module, y: 0, w: bar.width * module, h: bar.long && part.readable ? Math.min(h, tall + size * 0.45) : tall }));
  if (frame) rects.push({ x: 0, y: 0, w, h: frame }, { x: 0, y: tall - frame, w, h: frame });
  const digits: { text: string; x: number; y: number; size: number }[] = [];
  if (part.readable) {
    const y = h - size * 0.12;
    if (ean) {
      // One digit below each pattern of seven modules.
      const half = short ? 4 : 6;
      const below = (nth: number) => lead + (nth < half ? 3 : 8) + nth * 7 + 3.5;
      [...code.text].forEach((digit, index) => {
        const at = index === 0 && !short ? lead / 2 - 1 : upc && index === 11 ? lead + code.bars.width + trail / 2 + 1 : below(upc || short ? index : index - 1);
        digits.push({ text: digit, x: at * module, y, size });
      });
    } else digits.push({ text: words, x: w / 2, y, size });
  }
  return { module, quiet: [Math.max(0, code.bars.quiet[0] - lead), Math.max(0, code.bars.quiet[1] - trail)], rects, digits };
}
/** A code that cannot be made is shown as an empty frame with a cross, never as bars that lie. */
function drawBroken(pen: Pen, w: number, h: number): void {
  const look = { colour: "#c5321c", thick: 0.3, dash: "solid" } as const;
  pen.box({ x: 0, y: 0, w, h }, { fill: null, colour: look.colour, thick: look.thick, round: 0, oval: false });
  pen.stroke([0, 0], [w, h], look);
  pen.stroke([w, 0], [0, h], look);
}

function drawPart(pen: Pen, part: Part, ready: Ready, values: Values, ruler: Ruler, leftwards: boolean): void {
  const { w, h } = inner(part);
  if (part.kind === "text") {
    const text = textIn(ready, part, values);
    if (!text.trim()) return;
    const setting = settingOf(part, text, ruler);
    const x = part.align === "left" ? 0 : part.align === "center" ? w / 2 : w;
    setting.lines.forEach((line, index) => {
      if (line.trim()) pen.text(line, x, setting.first + index * setting.step, setting.size, { ...part, font: setting.font, leftwards: readsLeftwards(line, leftwards) });
    });
  } else if (part.kind === "code") {
    const text = textIn(ready, part, values);
    if (part.optional && !text.trim()) return;
    if (problemOf(part.code, text, part.level)) {
      drawBroken(pen, w, h);
      return;
    }
    const { rects, digits } = codeLayout(part, text, ruler);
    pen.rects(rects, part.colour);
    for (const digit of digits) pen.text(digit.text, digit.x, digit.y, digit.size, { font: "plain", weight: digitWeight, colour: part.colour, align: "center", leftwards: false });
  } else if (part.kind === "picture") pen.picture(part.from ? textIn(ready, part, values) : part.picture, { x: 0, y: 0, w, h }, part.fit);
  else if (part.kind === "line") {
    const flat = w >= h;
    const thick = flat ? h : w;
    pen.stroke(flat ? [0, h / 2] : [w / 2, 0], flat ? [w, h / 2] : [w / 2, h], { colour: part.colour, thick, dash: part.dash });
  } else pen.box({ x: 0, y: 0, w, h }, { ...part, oval: part.oval === true });
}

/** Draws a label with its upper left corner at the origin of the pen. A text that is too long ends at the edge, or it would be printed on the next label. */
export function drawLabel(pen: Pen, ready: Ready, values: Values, ruler: Ruler, leftwards = false, over?: Over): void {
  const { w, h } = ready.design;
  const draw = () => {
    for (const part of ready.parts) {
      const turn = part.turn ?? 0;
      const x = part.x + (turn === 90 || turn === 180 ? part.w : 0);
      const y = part.y + (turn === 180 || turn === 270 ? part.h : 0);
      pen.turned(x, y, turn, () => drawPart(pen, part, ready, values, ruler, leftwards));
    }
  };
  if (!over) return pen.within(w, h, draw);
  const { left, top, right, bottom } = over;
  pen.turned(-left, -top, 0, () => pen.within(w + left + right, h + top + bottom, () => pen.turned(left, top, 0, draw)));
}
