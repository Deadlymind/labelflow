// Puts labels on sheets and writes the PDF. Letters become black and white
// pictures at 600 dots per inch, which is as sharp as label printers get; codes,
// lines and boxes stay shapes. The work is cut into slices, so the page stays alive.
import { fontAt, fontsFor, ruler as screenRuler } from "./canvas";
import { type Correction, isStraight, targetFor } from "./calibrate";
import type { FontId } from "./design";
import { drawLabel, type Ready, type Ruler, textIn, type Values } from "./draw";
import { packInk } from "./fax";
import { numberAt, type Numbering } from "./fields";
import { pause } from "./pause";
import { PdfFile, pdfPen, type Stamps } from "./pdf";
import { pictureOf } from "./pictures";
import { type Job, onSheet, sheetsFor } from "./place";
import { LabelError } from "./problem";
import { cornerOf, type Stock } from "./stock";
import { readsLeftwards, wrapLine } from "./text";

export type PrintJob = {
  ready: Ready;
  stock: Stock;
  jobs: readonly Job[];
  free: readonly number[];
  numbering: Numbering;
  correction: Correction;
  cutLines: boolean;
  title: string;
  language: string;
  leftwards: boolean;
};

const dots = 600 / 25.4;
const mostDots = 16_000_000;
const emoji = /\p{Emoji_Presentation}|\uFE0F/u;

/** Lets the page draw and answer clicks when a slice of work has taken long enough. */
function slicer(signal?: AbortSignal) {
  let last = performance.now();
  return async () => {
    if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
    if (performance.now() - last < 12) return;
    await pause();
    if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
    last = performance.now();
  };
}

/** The number of an object in the file, now or as soon as it is packed. */
type Id = number | Promise<number>;
type Stamp = { name: string; id: Id; left: number; top: number; w: number; h: number };

/** Turns texts and pictures into objects of the file. The same text is written once. */
function press(file: PdfFile) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new LabelError("This browser does not let the page draw. Try another browser.");
  const texts = new Map<string, Stamp | null>();
  const pictures = new Map<string, { name: string; id: Id; w: number; h: number }>();
  let count = 0;

  /** An empty area to draw on. A canvas that only ever grows is quicker than one that gets a new size for every text. */
  const clean = (w: number, h: number) => {
    const [wide, high] = [Math.max(canvas.width, w), Math.max(canvas.height, h)];
    if (w > canvas.width || h > canvas.height) {
      const roomy = wide * high <= mostDots;
      canvas.width = roomy ? wide : w;
      canvas.height = roomy ? high : h;
      return;
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, w, h);
  };
  const draw = (text: string, size: number, font: FontId, weight: number, align: CanvasTextAlign, leftwards: boolean): Stamp | null => {
    const set = () => {
      context.font = fontAt(font, weight, 100);
      context.direction = leftwards ? "rtl" : "ltr";
      context.textAlign = align;
      context.textBaseline = "alphabetic";
    };
    set();
    const box = context.measureText(text);
    const [left, right, up, down] = [box.actualBoundingBoxLeft, box.actualBoundingBoxRight, box.actualBoundingBoxAscent, box.actualBoundingBoxDescent].map((value) => (value * size) / 100);
    if (!(left + right > 0 && up + down > 0)) return null;
    const coloured = emoji.test(text);
    const wanted = coloured ? dots / 2 : dots;
    const scale = Math.min(wanted, wanted * Math.sqrt(mostDots / Math.max(1, (left + right) * (up + down) * wanted * wanted)));
    // One dot of air on every side, because letters can reach a little further than they say.
    const [w, h] = [Math.ceil((left + right) * scale) + 4, Math.ceil((up + down) * scale) + 4];
    clean(w, h);
    set();
    const grown = (size / 100) * scale;
    context.setTransform(grown, 0, 0, grown, left * scale + 2, up * scale + 2);
    context.fillText(text, 0, 0);
    const { data } = context.getImageData(0, 0, w, h);
    count += 1;
    const place = { name: `T${count}`, left: -left - 2 / scale, top: -up - 2 / scale, w: w / scale, h: h / scale };
    return { ...place, id: coloured ? file.picture(w, h, ...split(data)) : file.mask(w, h, packInk(new Int32Array(data.buffer), w, h)) };
  };

  const stamps: Stamps & { used: Map<string, Id> } = {
    used: new Map(),
    text: (text, x, y, size, { font, weight, align, leftwards }) => {
      const key = JSON.stringify([text, Math.round(size * 1000), font, weight, align, leftwards]);
      let stamp = texts.get(key);
      if (stamp === undefined) {
        stamp = draw(text, size, font, weight, align, leftwards);
        texts.set(key, stamp);
      }
      if (!stamp) return undefined;
      stamps.used.set(stamp.name, stamp.id);
      return { name: stamp.name, x: x + stamp.left, y: y + stamp.top, w: stamp.w, h: stamp.h };
    },
    picture: (key) => {
      const picture = pictureOf(key);
      if (!picture) return undefined;
      let known = pictures.get(picture.id);
      if (!known) {
        canvas.width = picture.w;
        canvas.height = picture.h;
        context.drawImage(picture.image, 0, 0);
        const [colours, alpha] = split(context.getImageData(0, 0, picture.w, picture.h).data);
        count += 1;
        const photo = !alpha && picture.blob.type !== "image/png";
        const id = photo ? asPhoto(file, picture.image) : file.picture(picture.w, picture.h, colours, alpha);
        known = { name: `P${count}`, id, w: picture.w, h: picture.h };
        pictures.set(picture.id, known);
      }
      stamps.used.set(known.name, known.id);
      return known;
    },
  };
  return stamps;
}

/** Separates colours from transparency. Without any transparency there is no second part. */
function split(pixels: Uint8ClampedArray): [colours: Uint8Array<ArrayBuffer>, alpha?: Uint8Array<ArrayBuffer>] {
  const count = pixels.length / 4;
  const colours = new Uint8Array(count * 3);
  const alpha = new Uint8Array(count);
  let clear = false;
  for (let index = 0; index < count; index += 1) {
    const [from, to] = [index * 4, index * 3];
    alpha[index] = pixels[from + 3];
    if (alpha[index] < 255) clear = true;
    // White behind what cannot be seen keeps viewers that ignore transparency presentable.
    colours[to] = alpha[index] ? pixels[from] : 255;
    colours[to + 1] = alpha[index] ? pixels[from + 1] : 255;
    colours[to + 2] = alpha[index] ? pixels[from + 2] : 255;
  }
  return clear ? [colours, alpha] : [colours];
}

async function asPhoto(file: PdfFile, image: ImageBitmap): Promise<number> {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext("2d")?.drawImage(image, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.93));
  if (!blob) throw new Error("No picture");
  return file.photo(image.width, image.height, new Uint8Array(await blob.arrayBuffer()));
}

export const valuesOf = (job: Job, index: number, numbering: Numbering): Values => ({ cells: job.row.cells, number: numberAt(numbering, index) });

type Watch = {
  /** Only this sheet. */
  sheet?: number;
  signal?: AbortSignal;
  onProgress?: (done: number, all: number) => void;
};

/** The finished PDF. `ruler` measures texts the same way the screen does. */
export async function makePdf(job: PrintJob, ruler: Ruler, { sheet, signal, onProgress }: Watch = {}): Promise<Blob> {
  const { ready, stock, jobs, free, numbering, correction, cutLines } = job;
  const all = sheetsFor(jobs.length, stock, free);
  if (!all) throw new LabelError("There is no label to print. Switch on at least one row.");
  const sheets = sheet === undefined ? Array.from({ length: all }, (_, index) => index) : [sheet];

  // A letter that only one name has may lie in its own piece of a typeface, so every row is asked, but none twice.
  const rows = [...new Map(jobs.map((one, index) => [one.row, index])).values()];
  await fontsFor(
    ready.design.parts.flatMap((part) => {
      if (part.kind === "text") return rows.map((index) => ({ font: part.font, weight: part.weight, text: textIn(ready, part, valuesOf(jobs[index], index, numbering)) }));
      return part.kind === "code" && part.readable ? [{ font: "plain" as const, weight: 500, text: "0123456789 ABCxyz" }] : [];
    }),
  );
  const file = new PdfFile();
  const stamps = press(file);
  const rest = slicer(signal);
  const count = sheets.reduce((sum, page) => sum + onSheet(page, jobs.length, stock, free).length, 0);
  let done = 0;
  for (const page of sheets) {
    stamps.used = new Map();
    const { pen, content, move } = pdfPen(stamps);
    for (const { place, index } of onSheet(page, jobs.length, stock, free)) {
      const { x, y } = cornerOf(stock, place);
      move([1, 0, 0, 1, x, y], () => {
        drawLabel(pen, ready, valuesOf(jobs[index], index, numbering), ruler, job.leftwards);
        if (cutLines) pen.box({ x: 0, y: 0, w: stock.w, h: stock.h }, { fill: null, colour: "#a0a0a0", thick: 0.1, round: stock.round, oval: false });
      });
      done += 1;
      onProgress?.(done, count);
      await rest();
    }
    const { sx, sy, dx, dy } = correction;
    const body = isStraight(correction) ? content() : `q ${sx.toFixed(6)} 0 0 ${sy.toFixed(6)} ${dx.toFixed(4)} ${dy.toFixed(4)} cm\n${content()}Q\n`;
    const names = new Map<string, number>();
    for (const [name, id] of stamps.used) names.set(name, await id);
    await file.page(stock.page.w, stock.page.h, body, names);
  }
  return file.finish({ title: job.title, language: job.language });
}

/** A page with a cross and two lines to measure, and the outlines of the labels to hold against the light. */
export async function makeTestSheet(stock: Stock, words: { title: string; lines: readonly string[] }, language: string): Promise<Blob> {
  const file = new PdfFile();
  const stamps = press(file);
  await fontsFor([{ font: "plain", weight: 700, text: words.title }, ...words.lines.map((text) => ({ font: "plain" as const, weight: 500, text }))]);
  const { pen, content } = pdfPen(stamps);
  const { w, h } = stock.page;
  const target = targetFor(stock.page);
  const { left, top, across, down } = target;
  for (let place = 0; place < stock.cols * stock.rows; place += 1) {
    const corner = cornerOf(stock, place);
    pen.box({ ...corner, w: stock.w, h: stock.h }, { fill: null, colour: "#b0b0b0", thick: 0.15, round: stock.round, oval: false });
  }
  const ink = { colour: "#000000", thick: 0.2, dash: "solid" } as const;
  const plain = { font: "plain", colour: "#000000", align: "left", leftwards: false } as const;
  // The arms of the cross end where the measured lines end. Short arms on the other side make it a cross.
  const short = Math.min(8, left, top) * 0.8;
  pen.stroke([left - short, top], [left + across, top], ink);
  pen.stroke([left, top - short], [left, top + down], ink);
  const tick = (mm: number) => (mm % 10 ? (mm % 5 ? 1.2 : 2) : 3.4);
  for (let mm = 0; mm <= across; mm += 1) pen.stroke([left + mm, top], [left + mm, top + tick(mm)], { ...ink, thick: 0.15 });
  for (let mm = 0; mm <= down; mm += 1) pen.stroke([left, top + mm], [left + tick(mm), top + mm], { ...ink, thick: 0.15 });
  for (let mm = 10; mm <= across; mm += 10) pen.text(String(mm), left + mm, top + 6.2, 2.4, { ...plain, weight: 500, align: "center" });
  for (let mm = 10; mm <= down; mm += 10) pen.text(String(mm), left + 4.4, top + mm + 0.85, 2.4, { ...plain, weight: 500 });
  if (across >= 100) {
    const wide = Math.min(w - 44, 150);
    const lines = words.lines.flatMap((text) => wrapLine(text, (wide - 8) / 4, screenRuler("plain", 500)));
    const box = { x: 34, y: 42, w: wide, h: 14 + lines.length * 6.4 };
    pen.rects([box], "#ffffff");
    [words.title, ...lines].forEach((line, index) => {
      const leftwards = readsLeftwards(line);
      pen.text(line, leftwards ? box.x + box.w - 4 : box.x + 4, index ? 52 + index * 6.4 : 50, index ? 4 : 6, { ...plain, weight: index ? 500 : 800, leftwards, align: leftwards ? "right" : "left" });
    });
  }
  const names = new Map<string, number>();
  for (const [name, id] of stamps.used) names.set(name, await id);
  await file.page(w, h, content(), names);
  return file.finish({ title: words.title, language });
}
