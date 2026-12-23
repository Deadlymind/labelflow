// Looks at one label the way a scanner and a printer will, and says what will not come out right.
import { finest, problemOf } from "./codes";
import { isShortened, shortened } from "./codes/ean13";
import type { CodePart, Design, Part, Rect, ShapePart } from "./design";
import { codeLayout, inner, type Ready, type Ruler, settingOf, textIn, type Values } from "./draw";
import { missingFields } from "./fields";
import type { Problem } from "./problem";

/** What it would mean on the paper: a crossed-out code, a text that is cut or not to be seen, a code that scanners have trouble with, a gap for a picture, tiny letters. */
export type About = "crossed" | "text" | "scan" | "picture" | "small";
export type Finding = Problem & {
  part: string;
  /** "stop" cannot be printed as it is, "look" prints but deserves a look. */
  weight: "stop" | "look";
  about: About;
};
/** Letters below this size, in points, are hard to read on paper. */
const legible = 5;

const mm = (value: number) => Number(value.toFixed(value < 1 ? 2 : 1));
const short = (text: string) => (text.length > 40 ? `${text.slice(0, 38)}…` : text.replace(/\n/g, " "));

const channels = (colour: string) => [1, 3, 5].map((at) => Number.parseInt(colour.slice(at, at + 2), 16) / 255);
/** How bright a colour is, from 0 to 1. */
const bright = (colour: string) => {
  const [red, green, blue] = channels(colour);
  return 0.3 * red + 0.59 * green + 0.11 * blue;
};
/** Scanners in shops see with red light, where red ink looks like white paper. Phones only need it to be dark. */
const scanned = (code: CodePart["code"], colour: string) => (code === "qr" ? bright(colour) : channels(colour)[0]);
export const tooPale = (code: CodePart["code"], colour: string): boolean => scanned(code, colour) > 0.5;

/** What stands where on one label: the words of each part, how they are set, and where they leave ink. */
type Look = { text: string; spills?: boolean; /** The size of the letters, in points. */ points?: number; ink?: Rect };
/** The size of a picture, or undefined when it is not there. */
type Pictures = (key: string) => { w: number; h: number } | undefined;

function lookAt(ready: Ready, part: Part, values: Values, ruler: Ruler, pictures: Pictures): Look {
  const { w, h } = inner(part);
  const text = textIn(ready, part, values);
  if (part.kind === "text") {
    if (!text.trim()) return { text };
    const { font, lines, size, top, first, step, spills, points } = settingOf(part, text, ruler);
    const wide = Math.max(...lines.map(ruler(font, part.weight))) * size;
    return { text, spills, points, ink: turned(part, { x: part.align === "left" ? 0 : part.align === "center" ? (w - wide) / 2 : w - wide, y: top, w: wide, h: first - top + (lines.length - 1) * step }) };
  }
  if (part.kind === "code") return part.optional && !text.trim() ? { text } : { text, ink: turned(part, codeBox(part)) };
  if (part.kind === "picture") {
    const picture = pictures(part.from ? text : part.picture);
    if (!picture) return { text };
    // Shown whole, a picture leaves two sides of its frame empty.
    const scale = part.fit === "contain" ? Math.min(w / picture.w, h / picture.h) : 0;
    const [pw, ph] = scale ? [picture.w * scale, picture.h * scale] : [w, h];
    return { text, ink: turned(part, { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph }) };
  }
  if (part.kind === "box" && !part.fill && !(part.colour && part.thick)) return { text };
  return { text, ink: turned(part, { x: 0, y: 0, w, h }) };
}

/** What a code fills of its box: all of it, or the largest square. */
function codeBox(part: CodePart): Rect {
  const { w, h } = inner(part);
  const side = Math.min(w, h);
  return part.code === "qr" ? { x: (w - side) / 2, y: (h - side) / 2, w: side, h: side } : { x: 0, y: 0, w, h };
}

/** From the inside of a part to its place on the label. */
function turned(part: Part, ink: Rect): Rect {
  if (part.turn === 90) return { x: part.x + part.w - ink.y - ink.h, y: part.y + ink.x, w: ink.h, h: ink.w };
  if (part.turn === 180) return { x: part.x + part.w - ink.x - ink.w, y: part.y + part.h - ink.y - ink.h, w: ink.w, h: ink.h };
  if (part.turn === 270) return { x: part.x + ink.y, y: part.y + part.h - ink.x - ink.w, w: ink.h, h: ink.w };
  return { ...ink, x: part.x + ink.x, y: part.y + ink.y };
}

const holds = (outer: Rect, { x, y, w, h }: Rect) => x >= outer.x - 0.05 && y >= outer.y - 0.05 && x + w <= outer.x + outer.w + 0.05 && y + h <= outer.y + outer.h + 0.05;
const meets = (a: Rect, b: Rect) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.05 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.05;

/** Whether something lies wholly within the area that the outline of a box leaves free. */
function within({ x, y, w, h }: Rect, box: ShapePart): boolean {
  const edge = box.colour ? box.thick : 0;
  if (!box.oval) return x >= box.x + edge && y >= box.y + edge && x + w <= box.x + box.w - edge && y + h <= box.y + box.h - edge;
  const [a, b] = [box.w / 2 - edge, box.h / 2 - edge];
  const [dx, dy] = [Math.max(Math.abs(x - box.x - box.w / 2), Math.abs(x + w - box.x - box.w / 2)), Math.max(Math.abs(y - box.y - box.h / 2), Math.abs(y + h - box.y - box.h / 2))];
  return a > 0 && b > 0 && (dx / a) ** 2 + (dy / b) ** 2 <= 1;
}

type Quiet = Pick<ReturnType<typeof codeLayout>, "module" | "quiet">;
/** A code with the empty space that scanners need, or a part of it: at the sides of bars, and all around a QR code. */
function zoneOf(code: CodePart, { module, quiet }: Quiet, part = 1): Rect {
  const box = codeBox(code);
  const [left, right] = quiet.map((count) => count * module * part);
  const above = code.code === "qr" ? left : 0;
  return turned(code, { x: box.x - left, y: box.y - above, w: box.w + left + right, h: box.h + 2 * above });
}
const roomBeside = ({ module, quiet }: Quiet) => ({ width: mm(Math.max(...quiet) * module) });

type Looks = ReadonlyMap<Part, Look>;
const covered: Problem = { text: "Something else lies on this code. Scanners need its place for themselves." };
/** What keeps a scanner from seeing a code that is right in itself. */
function disturbance(parts: readonly Part[], code: CodePart, layout: Quiet, looks: Looks): Problem | undefined {
  const own = turned(code, codeBox(code));
  const free = zoneOf(code, layout);
  const light = (colour: string) => scanned(code.code, colour) - scanned(code.code, code.colour) >= 0.4;
  const layer = parts.indexOf(code);
  let tight = false;
  /** A light area right behind the code. It hides what lies below it. */
  let patch: ShapePart | undefined;
  // From the nearest layer down to the paper.
  for (let at = parts.length - 1; at >= 0; at -= 1) {
    const other = parts[at];
    const ink = looks.get(other)?.ink;
    if (at === layer || !ink || !meets(free, ink) || (patch && within(ink, patch))) continue;
    // Nobody can say how light a picture is where the code lies on it.
    if (other.kind === "picture" && at < layer && holds(ink, own)) break;
    const area = other.kind === "box" ? other : undefined;
    if (!area || !within(own, area)) {
      if (!patch && meets(own, ink)) return covered;
    } else if (area.fill && !patch) {
      if (at > layer) return covered;
      if (!light(area.fill)) return { text: "The ground behind this code is too dark. Scanners need dark bars on a light ground." };
      if (within(free, area)) break;
      patch = area;
    }
    // A light area is as good as paper, and a frame may stand around the empty space.
    const pale = area?.fill && light(area.fill) && !(area.colour && area.thick && !light(area.colour));
    const frame = area && !area.fill && within(free, area);
    if (!pale && !frame) tight = true;
  }
  return tight ? { text: "Something is too close to this code. Scanners need {width} mm of empty space beside it.", values: roomBeside(layout) } : undefined;
}

/** The colour below a text, as far as it can be known: a picture may be anything. */
function groundOf(parts: readonly Part[], part: Part, ink: Rect, looks: Looks): string | undefined {
  for (let at = parts.indexOf(part) - 1; at >= 0; at -= 1) {
    const other = parts[at];
    const below = looks.get(other)?.ink;
    if (!below || !meets(ink, below)) continue;
    if (other.kind === "picture") return undefined;
    if (other.kind === "box" && other.fill) return within(ink, { ...other, colour: null }) ? other.fill : undefined;
  }
  return "#ffffff";
}

/** Everything about one label that will not come out right. Without `pictures`, none is missed. */
export function inspect(ready: Ready, values: Values, ruler: Ruler, pictures: Pictures = () => ({ w: 1, h: 1 })): Finding[] {
  const { design } = ready;
  const found: Finding[] = [];
  const looks = new Map(design.parts.map((part) => [part, lookAt(ready, part, values, ruler, pictures)]));
  const beyond = ({ x, y, w, h }: Rect, by: number) => x < -by || y < -by || x + w > design.w + by || y + h > design.h + by;
  const leaves = (ink: Rect) => beyond(ink, 0.3);
  for (const [part, { text, spills, points = legible, ink }] of looks) {
    const look = (about: About, problem: Problem) => found.push({ part: part.id, weight: "look", about, ...problem });
    if (part.kind === "code") {
      if (!ink) continue;
      const problem = problemOf(part.code, text, part.level);
      if (problem) {
        found.push({ ...problem, part: part.id, weight: "stop", about: "crossed" });
        continue;
      }
      if (isShortened(text)) look("scan", shortened);
      if (tooPale(part.code, part.colour)) look("scan", { text: part.code === "qr" ? "This colour is too light for a code. Choose a darker one." : "Shop scanners see with red light, so they cannot read bars in this colour. Black, blue and green work." });
      const layout = codeLayout(part, text, ruler);
      if (layout.module < finest[part.code] - 0.001) look("scan", { text: "The bars are {width} mm thin. Scanners like {needed} mm or more: make the code larger.", values: { width: mm(layout.module), needed: finest[part.code] } });
      const disturbed = disturbance(design.parts, part, layout, looks);
      if (disturbed) look("scan", disturbed);
      if (leaves(ink)) look("scan", { text: "This code sticks out over the edge of the label." });
      // Paper or cardboard often goes on beyond the edge, so a little less is no reason to worry.
      else if (beyond(zoneOf(part, layout, 0.6), 0.05)) look("scan", { text: "This code is too close to the edge of the label. Scanners need {width} mm of empty space beside it.", values: roomBeside(layout) });
    } else if (part.kind === "text" && ink) {
      if (spills) look("text", { text: "“{text}” does not fit into its place.", values: { text: short(text) } });
      else if (leaves(ink)) look("text", { text: "“{text}” sticks out over the edge of the label.", values: { text: short(text) } });
      else if (points < legible - 0.01 && points < part.size - 0.01) look("small", { text: "“{text}” only fits in letters of {size} pt. That is hard to read.", values: { text: short(text), size: mm(points) } });
      const ground = groundOf(design.parts, part, ink, looks);
      if (ground && Math.abs(bright(ground) - bright(part.colour)) < 0.08) look("text", { text: "“{text}” has the colour of its ground, so nobody will see it.", values: { text: short(text) } });
    } else if (part.kind === "picture" && !ink && (!part.from || text.trim())) look("picture", { text: part.from ? "There is no picture called “{name}”." : "This picture is missing. Choose it again.", values: { name: part.from ? text : part.picture } });
  }
  return found;
}

/** Columns that the design asks for and the table does not have. They print as {Name}. */
export function strangers(design: Design, columns: readonly string[]): { part: string; name: string }[] {
  return design.parts.flatMap((part) => (part.kind === "text" || part.kind === "code" ? missingFields(part.text, columns).map((name) => ({ part: part.id, name })) : part.kind === "picture" && part.from ? missingFields(`{${part.from}}`, columns).map((name) => ({ part: part.id, name })) : []));
}
