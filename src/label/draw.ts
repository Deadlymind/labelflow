// Draws one label. The same steps go to the screen and into the PDF, so what
// people see is what they print. Everything is in mm.
import { encode, finest, problemOf } from "./codes";
import { runsOf } from "./codes/qr";
import { type CodePart, type Design, type FontId, type Part, point, type Rect, type TextPart } from "./design";
import { compile, type Filled, missingFields } from "./fields";
import type { Problem } from "./problem";
import { type Measure, readsLeftwards, setText } from "./text";

export type Lettering = { font: FontId; weight: number; colour: string };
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
};

/** Measures a text set at size 1. */
export type Ruler = (font: FontId, weight: number) => Measure;

/** A design made ready for a table: the texts know their columns. */
export type Ready = { design: Design; texts: ReadonlyMap<string, Filled> };
export function prepare(design: Design, columns: readonly string[]): Ready {
  const texts = new Map<string, Filled>();
  for (const part of design.parts) {
    if (part.kind === "text" || part.kind === "code") texts.set(part.id, compile(part.text, columns));
    if (part.kind === "picture" && part.from) texts.set(part.id, compile(`{${part.from}}`, columns));
  }
  return { design, texts };
}

const nothing: Filled = () => "";
export type Values = { cells: readonly string[]; number: string };
export const textIn = (ready: Ready, part: Part, { cells, number }: Values): string => (ready.texts.get(part.id) ?? nothing)(cells, number);

/** Text gets no smaller than this. Below it, no printer keeps the letters apart. */
export const smallestType = 4 * point;

/** The size of the contents of a part, before it is turned. */
const inner = (part: Part) => (part.turn === 90 || part.turn === 270 ? { w: part.h, h: part.w } : { w: part.w, h: part.h });

export const settingOf = (part: TextPart, text: string, ruler: Ruler) => setText({ text, font: part.font, size: part.size * point, wrap: part.wrap, stand: part.stand, ...inner(part) }, ruler(part.font, part.weight), smallestType);

/** Where the bars, the digits and the modules of a code go inside its box. */
export function codeLayout(part: Pick<CodePart, "code" | "text" | "level" | "readable" | "turn" | "w" | "h">, text: string) {
  const { w, h } = part.turn === 90 || part.turn === 270 ? { w: part.h, h: part.w } : { w: part.w, h: part.h };
  const code = encode(part.code, text, part.level);
  if (code.kind === "grid") {
    const side = Math.min(w, h);
    const module = side / code.grid.size;
    const [left, top] = [(w - side) / 2, (h - side) / 2];
    return { module, digits: [], rects: runsOf(code.grid).map((run) => ({ x: left + run.x * module, y: top + run.y * module, w: run.width * module, h: run.height * module })) };
  }
  // The first digit of an EAN stands to the left of its bars.
  const lead = part.code === "ean13" && part.readable ? 9 : 0;
  const module = w / (code.bars.width + lead);
  const size = part.readable ? Math.min(h * 0.3, part.code === "ean13" ? module * 9.6 : 3.6) : 0;
  const tall = part.readable ? h - size * 1.02 : h;
  const rects = code.bars.bars.map((bar) => ({ x: (lead + bar.at) * module, y: 0, w: bar.width * module, h: bar.long && part.readable ? Math.min(h, tall + size * 0.45) : tall }));
  const digits: { text: string; x: number; y: number; size: number }[] = [];
  if (part.readable) {
    const y = h - size * 0.12;
    if (part.code === "ean13") {
      // One digit below each pattern of seven modules.
      [...code.text].forEach((digit, index) => {
        const at = index === 0 ? lead / 2 - 1 : lead + (index < 7 ? 3 + (index - 1) * 7 : 50 + (index - 7) * 7) + 3.5;
        digits.push({ text: digit, x: at * module, y, size });
      });
    } else digits.push({ text: code.text.replace(/[^ -~]/g, "·"), x: w / 2, y, size });
  }
  return { module, rects, digits };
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
      if (line.trim()) pen.text(line, x, setting.first + index * setting.step, setting.size, { ...part, leftwards: readsLeftwards(line, leftwards) });
    });
  } else if (part.kind === "code") {
    const text = textIn(ready, part, values);
    if (problemOf(part.code, text, part.level)) {
      drawBroken(pen, w, h);
      return;
    }
    const { rects, digits } = codeLayout(part, text);
    pen.rects(rects, part.colour);
    for (const digit of digits) pen.text(digit.text, digit.x, digit.y, digit.size, { font: "plain", weight: 500, colour: part.colour, align: "center", leftwards: false });
  } else if (part.kind === "picture") pen.picture(part.from ? textIn(ready, part, values) : part.picture, { x: 0, y: 0, w, h }, part.fit);
  else if (part.kind === "line") {
    const flat = w >= h;
    const thick = flat ? h : w;
    pen.stroke(flat ? [0, h / 2] : [w / 2, 0], flat ? [w, h / 2] : [w / 2, h], { colour: part.colour, thick, dash: part.dash });
  } else pen.box({ x: 0, y: 0, w, h }, { ...part, oval: part.oval === true });
}

/** Draws a label with its upper left corner at the origin of the pen. */
export function drawLabel(pen: Pen, ready: Ready, values: Values, ruler: Ruler, leftwards = false): void {
  for (const part of ready.design.parts) {
    const turn = part.turn ?? 0;
    const x = part.x + (turn === 90 || turn === 180 ? part.w : 0);
    const y = part.y + (turn === 180 || turn === 270 ? part.h : 0);
    pen.turned(x, y, turn, () => drawPart(pen, part, ready, values, ruler, leftwards));
  }
}

export type Finding = Problem & {
  part: string;
  /** "stop" cannot be printed as it is, "look" prints but deserves a look. */
  weight: "stop" | "look";
};

const mm = (value: number) => Number(value.toFixed(value < 1 ? 2 : 1));

/** Scanners in shops see with red light, where red ink looks like white paper. Phones only need it to be dark. */
export function tooPale(code: CodePart["code"], colour: string): boolean {
  const [red, green, blue] = [1, 3, 5].map((at) => Number.parseInt(colour.slice(at, at + 2), 16) / 255);
  return code === "qr" ? 0.3 * red + 0.59 * green + 0.11 * blue > 0.5 : red > 0.5;
}

/** Everything about one label that will not come out right. */
export function inspect(ready: Ready, values: Values, ruler: Ruler, hasPicture?: (key: string) => boolean): Finding[] {
  const found: Finding[] = [];
  for (const part of ready.design.parts) {
    if (part.kind === "code") {
      const text = textIn(ready, part, values);
      const problem = problemOf(part.code, text, part.level);
      if (problem) {
        found.push({ ...problem, part: part.id, weight: "stop" });
        continue;
      }
      if (tooPale(part.code, part.colour)) found.push({ part: part.id, weight: "look", text: part.code === "qr" ? "This colour is too light for a code. Choose a darker one." : "Shop scanners see with red light, so they cannot read bars in this colour. Black, blue and green work." });
      const { module } = codeLayout(part, text);
      if (module < finest[part.code] - 0.001) found.push({ part: part.id, weight: "look", text: "The bars are {width} mm thin. Scanners like {needed} mm or more: make the code larger.", values: { width: mm(module), needed: finest[part.code] } });
    } else if (part.kind === "text") {
      const text = textIn(ready, part, values);
      if (!text.trim()) continue;
      if (settingOf(part, text, ruler).spills) found.push({ part: part.id, weight: "look", text: "“{text}” does not fit into its place.", values: { text: text.length > 40 ? `${text.slice(0, 38)}…` : text.replace(/\n/g, " ") } });
    } else if (part.kind === "picture" && hasPicture) {
      const id = part.from ? textIn(ready, part, values) : part.picture;
      if (part.from && !id.trim()) continue;
      if (!hasPicture(id)) found.push({ part: part.id, weight: "look", text: part.from ? "There is no picture called “{name}”." : "This picture is missing. Choose it again.", values: { name: id } });
    }
  }
  return found;
}

/** Columns that the design asks for and the table does not have. They print as {Name}. */
export function strangers(design: Design, columns: readonly string[]): { part: string; name: string }[] {
  return design.parts.flatMap((part) => (part.kind === "text" || part.kind === "code" ? missingFields(part.text, columns).map((name) => ({ part: part.id, name })) : part.kind === "picture" && part.from ? missingFields(`{${part.from}}`, columns).map((name) => ({ part: part.id, name })) : []));
}
