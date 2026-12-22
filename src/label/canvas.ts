// The pen for the screen.
import { families } from "@/fonts";
import type { Pen, Ruler } from "./draw";
import { pictureOf } from "./pictures";
import type { Face } from "./text";

/** Everything is measured and drawn at 100 pixels, where rounding does not matter, and scaled from there. */
const faceOf = (font: Face, weight: number) => `${weight} 100px ${families[font]}`;
const cyrillic = /\p{Script=Cyrillic}/u;
/**
 * Sets the typeface for a text, and the language with it. A canvas outside the page does not know that of the page,
 * and Sofia Sans writes Cyrillic in its Bulgarian letters unless the text is marked as Russian.
 */
export function setFace(context: CanvasRenderingContext2D, font: Face, weight: number, text: string): void {
  Object.assign(context, { lang: cyrillic.test(text) ? "ru" : document.documentElement.lang });
  context.font = faceOf(font, weight);
}

const widths = new Map<string, Map<string, number>>();
let measuring: CanvasRenderingContext2D | null = null;
const listeners = new Set<() => void>();
let version = 0;

function again(): void {
  widths.clear();
  version += 1;
  for (const listener of listeners) listener();
}
/** Letters change when a typeface arrives, and some do in another language. Then everything is measured and drawn again. */
if (typeof document !== "undefined" && "fonts" in document) {
  document.fonts.addEventListener("loadingdone", again);
  new MutationObserver(again).observe(document.documentElement, { attributeFilter: ["lang"] });
}
export const watchFonts = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const fontsVersion = () => version;

const asked = new Set<string>();
/** Asks for the part of a typeface that holds these letters. */
function want(font: Face, weight: number, text: string): void {
  const key = `${font}${weight}${text}`;
  if (asked.has(key)) return;
  if (asked.size > 20_000) asked.clear();
  asked.add(key);
  const face = faceOf(font, weight);
  if (!document.fonts.check(face, text)) void document.fonts.load(face, text).catch(() => undefined);
}

/** Waits until every letter can be drawn in its own typeface, or gives up after five seconds. */
export async function fontsFor(uses: Iterable<{ font: Face; weight: number; text: string }>): Promise<void> {
  const loads: Promise<unknown>[] = [];
  const together = new Map<string, Set<string>>();
  for (const { font, weight, text } of uses) {
    const face = faceOf(font, weight);
    const signs = together.get(face) ?? new Set<string>();
    for (const sign of text) signs.add(sign);
    together.set(face, signs);
  }
  for (const [face, signs] of together) loads.push(document.fonts.load(face, [...signs].join("") || "a"));
  // A single file that does not come ends its promise at once, and the others are still on their way.
  const here = Promise.allSettled(loads).then(() => document.fonts.ready);
  await Promise.race([here, new Promise((resolve) => setTimeout(resolve, 5000))]);
}

/** Returns the width of a text at size 1. */
export const ruler: Ruler = (font, weight) => {
  const face = faceOf(font, weight);
  let known = widths.get(face);
  if (!known) {
    known = new Map();
    widths.set(face, known);
  }
  const seen = known;
  return (text) => {
    const width = seen.get(text);
    if (width !== undefined) return width;
    // While the page is built there is no canvas, and half a square for each letter is close enough.
    if (typeof document === "undefined") return text.length / 2;
    measuring ??= document.createElement("canvas").getContext("2d");
    if (!measuring) return text.length / 2;
    want(font, weight, text);
    setFace(measuring, font, weight, text);
    const measured = measuring.measureText(text).width / 100;
    if (seen.size > 20_000) seen.clear();
    seen.set(text, measured);
    return measured;
  };
};

/** A pen for a canvas whose scale is already set to millimetres. */
export function canvasPen(context: CanvasRenderingContext2D): Pen {
  return {
    rects: (list, colour) => {
      context.fillStyle = colour;
      context.beginPath();
      for (const { x, y, w, h } of list) context.rect(x, y, w, h);
      context.fill();
    },
    box: ({ x, y, w, h }, { fill, colour, thick, round, oval }) => {
      const drawn = colour && thick > 0;
      const by = drawn ? thick / 2 : 0;
      const [iw, ih] = [Math.max(0, w - 2 * by), Math.max(0, h - 2 * by)];
      context.beginPath();
      if (oval) context.ellipse(x + w / 2, y + h / 2, iw / 2, ih / 2, 0, 0, Math.PI * 2);
      else context.roundRect(x + by, y + by, iw, ih, Math.max(0, Math.min(round - by, iw / 2, ih / 2)));
      if (fill) {
        context.fillStyle = fill;
        context.fill();
      }
      if (drawn) {
        context.strokeStyle = colour;
        context.lineWidth = thick;
        context.stroke();
      }
    },
    stroke: ([x1, y1], [x2, y2], { colour, thick, dash }) => {
      context.save();
      context.strokeStyle = colour;
      context.lineWidth = thick;
      context.lineCap = dash === "dotted" ? "round" : "butt";
      context.setLineDash(dash === "solid" ? [] : dash === "dashed" ? [Math.max(1.5, thick * 4), Math.max(1, thick * 3)] : [0, Math.max(0.8, thick * 2.2)]);
      context.beginPath();
      context.moveTo(x1, y1);
      context.lineTo(x2, y2);
      context.stroke();
      context.restore();
    },
    text: (text, x, y, size, { font, weight, colour, align, leftwards }) => {
      want(font, weight, text);
      context.save();
      context.translate(x, y);
      // Letters are drawn from the size they were measured at, so both agree exactly.
      context.scale(size / 100, size / 100);
      setFace(context, font, weight, text);
      context.direction = leftwards ? "rtl" : "ltr";
      context.textAlign = align;
      context.fillStyle = colour;
      context.fillText(text, 0, 0);
      context.restore();
    },
    picture: (id, { x, y, w, h }, fit) => {
      const picture = pictureOf(id);
      if (!picture) {
        // A quiet frame marks the place of a picture that is not here yet.
        context.save();
        context.strokeStyle = "#1e180866";
        context.fillStyle = "#1e18080f";
        context.lineWidth = 0.25;
        context.setLineDash([1.2, 1]);
        context.fillRect(x, y, w, h);
        context.strokeRect(x + 0.125, y + 0.125, w - 0.25, h - 0.25);
        context.restore();
        return;
      }
      const scale = (fit === "contain" ? Math.min : Math.max)(w / picture.w, h / picture.h);
      const [pw, ph] = [picture.w * scale, picture.h * scale];
      context.save();
      context.beginPath();
      context.rect(x, y, w, h);
      context.clip();
      context.imageSmoothingQuality = "high";
      context.drawImage(picture.image, x + (w - pw) / 2, y + (h - ph) / 2, pw, ph);
      context.restore();
    },
    turned: (x, y, turn, draw) => {
      context.save();
      context.translate(x, y);
      if (turn) context.rotate((turn * Math.PI) / 180);
      draw();
      context.restore();
    },
    within: (w, h, draw) => {
      context.save();
      context.beginPath();
      context.rect(0, 0, w, h);
      context.clip();
      draw();
      context.restore();
    },
  };
}
