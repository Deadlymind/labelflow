// QR codes (ISO/IEC 18004), models 1 to 40, for digits, capitals and any other text.
import type { Problem } from "../problem";

export type Level = "L" | "M" | "Q" | "H";
export const levels: readonly Level[] = ["L", "M", "Q", "H"];
/** The share of the code that may be dirty or torn off, in per cent. */
export const survives: Record<Level, number> = { L: 7, M: 15, Q: 25, H: 30 };

export type Grid = {
  /** Modules on each side, without the margin. */
  size: number;
  /** One byte for each module, row by row: 1 is black. */
  cells: Uint8Array;
};
/** Empty modules needed around the code. */
export const quietZone = 4;

/** Correction bytes in each block, for models 1 to 40. */
const correction: Record<Level, readonly number[]> = {
  L: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  M: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  Q: [13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  H: [17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
};
/** Blocks the data is split into, for models 1 to 40. */
const blocks: Record<Level, readonly number[]> = {
  L: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  Q: [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  H: [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
};

/** Modules left for data and correction in a model. */
function room(model: number): number {
  let modules = (16 * model + 128) * model + 64;
  if (model >= 2) {
    const marks = Math.floor(model / 7) + 2;
    modules -= (25 * marks - 10) * marks - 55;
    if (model >= 7) modules -= 36;
  }
  return modules;
}
const dataBytes = (model: number, level: Level) => Math.floor(room(model) / 8) - correction[level][model - 1] * blocks[level][model - 1];

// Arithmetic in the field of 256 elements that the correction uses.
const exp = new Uint8Array(512);
const log = new Uint8Array(256);
for (let power = 0, value = 1; power < 255; power += 1) {
  exp[power] = value;
  exp[power + 255] = value;
  log[value] = power;
  value = (value << 1) ^ (value & 128 ? 0x11d : 0);
}
const times = (a: number, b: number) => (a && b ? exp[log[a] + log[b]] : 0);

function divisorOf(degree: number): Uint8Array {
  const result = new Uint8Array(degree);
  result[degree - 1] = 1;
  for (let step = 0, root = 1; step < degree; step += 1, root = times(root, 2)) {
    for (let index = 0; index < degree; index += 1) result[index] = times(result[index], root) ^ (result[index + 1] ?? 0);
  }
  return result;
}
/** The correction bytes for one block of data. */
export function correctionOf(data: Uint8Array, count: number): Uint8Array {
  const divisor = divisorOf(count);
  const rest = new Uint8Array(count);
  for (const byte of data) {
    const factor = byte ^ rest[0];
    rest.copyWithin(0, 1);
    rest[count - 1] = 0;
    for (let index = 0; index < count; index += 1) rest[index] ^= times(divisor[index], factor);
  }
  return rest;
}

const capitals = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
type Writing = { mode: number; count: number; bits: number[]; lengths: readonly [number, number, number] };
function write(text: string): Writing {
  const bits: number[] = [];
  const push = (value: number, size: number) => {
    for (let bit = size - 1; bit >= 0; bit -= 1) bits.push((value >>> bit) & 1);
  };
  if (/^[0-9]+$/.test(text)) {
    for (let at = 0; at < text.length; at += 3) {
      const group = text.slice(at, at + 3);
      push(Number(group), group.length * 3 + 1);
    }
    return { mode: 1, count: text.length, bits, lengths: [10, 12, 14] };
  }
  if ([...text].every((sign) => capitals.includes(sign))) {
    for (let at = 0; at + 1 < text.length; at += 2) push(capitals.indexOf(text[at]) * 45 + capitals.indexOf(text[at + 1]), 11);
    if (text.length % 2) push(capitals.indexOf(text[text.length - 1]), 6);
    return { mode: 2, count: text.length, bits, lengths: [9, 11, 13] };
  }
  const bytes = new TextEncoder().encode(text);
  for (const byte of bytes) push(byte, 8);
  return { mode: 4, count: bytes.length, bits, lengths: [8, 16, 16] };
}
const lengthBits = (writing: Writing, model: number) => writing.lengths[model < 10 ? 0 : model < 27 ? 1 : 2];
const needed = (writing: Writing, model: number) => 4 + lengthBits(writing, model) + writing.bits.length;

/** The smallest model that holds the text, or 0 when none does. */
function modelFor(writing: Writing, level: Level): number {
  for (let model = 1; model <= 40; model += 1) {
    if (writing.count < 2 ** lengthBits(writing, model) && needed(writing, model) <= dataBytes(model, level) * 8) return model;
  }
  return 0;
}

/** What is wrong with a text for a QR code, or undefined. */
export function problemOfQr(text: string, level: Level): Problem | undefined {
  if (!text) return { text: "This code is empty." };
  if (!modelFor(write(text), level)) return { text: "This text is too long for a QR code." };
  return undefined;
}

/** Data bytes with their header and padding. */
function dataOf(writing: Writing, model: number, level: Level): Uint8Array {
  const bytes = new Uint8Array(dataBytes(model, level));
  const bits = [writing.mode >> 3, (writing.mode >> 2) & 1, (writing.mode >> 1) & 1, writing.mode & 1];
  for (let bit = lengthBits(writing, model) - 1; bit >= 0; bit -= 1) bits.push((writing.count >>> bit) & 1);
  const all = [bits, writing.bits];
  let at = 0;
  for (const part of all) {
    for (const bit of part) {
      if (bit) bytes[at >> 3] |= 128 >> (at & 7);
      at += 1;
    }
  }
  // Four zero bits end the text, then the last byte is filled up.
  const used = Math.ceil(Math.min(bytes.length * 8, at + 4) / 8);
  for (let index = used; index < bytes.length; index += 1) bytes[index] = (index - used) % 2 ? 0x11 : 0xec;
  return bytes;
}

/** Splits the data into blocks, adds the correction and deals the bytes out in turn. */
function codewordsOf(data: Uint8Array, model: number, level: Level): Uint8Array {
  const count = blocks[level][model - 1];
  const extra = correction[level][model - 1];
  const total = Math.floor(room(model) / 8);
  const short = Math.floor(total / count) - extra;
  const long = total % count;
  const parts: { data: Uint8Array; check: Uint8Array }[] = [];
  for (let index = 0, at = 0; index < count; index += 1) {
    const size = short + (index < count - long ? 0 : 1);
    const part = data.subarray(at, at + size);
    at += size;
    parts.push({ data: part, check: correctionOf(part, extra) });
  }
  const result = new Uint8Array(total);
  let at = 0;
  for (let index = 0; index <= short; index += 1) {
    for (const part of parts) {
      if (index < part.data.length) {
        result[at] = part.data[index];
        at += 1;
      }
    }
  }
  for (let index = 0; index < extra; index += 1) {
    for (const part of parts) {
      result[at] = part.check[index];
      at += 1;
    }
  }
  return result;
}

/** Where the small square marks sit, along one side. */
function marksOf(model: number): number[] {
  if (model === 1) return [];
  const count = Math.floor(model / 7) + 2;
  const step = Math.floor((model * 8 + count * 3 + 5) / (count * 4 - 4)) * 2;
  const marks = [6];
  for (let at = model * 4 + 10, index = 1; index < count; index += 1, at -= step) marks.splice(1, 0, at);
  return marks;
}

const masks: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** How hard a pattern is to read, by the four rules of the standard. */
function penalty({ size, cells }: Grid): number {
  let total = 0;
  const line = (cell: (at: number) => number) => {
    let run = 0;
    let colour = -1;
    let window = 0;
    for (let at = 0; at < size; at += 1) {
      const now = cell(at);
      run = now === colour ? run + 1 : 1;
      colour = now;
      if (run === 5) total += 3;
      else if (run > 5) total += 1;
      // Something that looks like a corner mark with four light modules beside it.
      window = ((window << 1) | now) & 0x7ff;
      if (at >= 10 && (window === 0b10111010000 || window === 0b00001011101)) total += 40;
    }
  };
  for (let row = 0; row < size; row += 1) line((at) => cells[row * size + at]);
  for (let column = 0; column < size; column += 1) line((at) => cells[at * size + column]);
  let dark = 0;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const here = cells[y * size + x];
      dark += here;
      if (x + 1 < size && y + 1 < size && here === cells[y * size + x + 1] && here === cells[(y + 1) * size + x] && here === cells[(y + 1) * size + x + 1]) total += 3;
    }
  }
  return total + Math.floor(Math.abs((dark * 20) / (size * size) - 10)) * 10;
}

const levelBits: Record<Level, number> = { L: 1, M: 0, Q: 3, H: 2 };

/**
 * Draws the code. The correction level is raised when the same size has room for it.
 * `fixed` pins the mask and the level, to compare with other encoders.
 */
export function qr(text: string, wanted: Level, fixed?: { mask?: number; exact?: boolean }): Grid & { model: number; level: Level; mask: number } {
  const writing = write(text);
  const model = modelFor(writing, wanted);
  if (!model) throw new RangeError("The text does not fit into a QR code.");
  let level = wanted;
  if (!fixed?.exact) for (const higher of levels.slice(levels.indexOf(wanted) + 1)) if (needed(writing, model) <= dataBytes(model, higher) * 8) level = higher;
  const codewords = codewordsOf(dataOf(writing, model, level), model, level);

  const size = model * 4 + 17;
  const cells = new Uint8Array(size * size);
  const taken = new Uint8Array(size * size);
  const put = (x: number, y: number, dark: boolean | number) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    cells[y * size + x] = dark ? 1 : 0;
    taken[y * size + x] = 1;
  };

  for (let at = 0; at < size; at += 1) {
    put(6, at, at % 2 === 0);
    put(at, 6, at % 2 === 0);
  }
  const corner = (cx: number, cy: number) => {
    for (let y = -4; y <= 4; y += 1) {
      for (let x = -4; x <= 4; x += 1) {
        const ring = Math.max(Math.abs(x), Math.abs(y));
        put(cx + x, cy + y, ring !== 2 && ring !== 4);
      }
    }
  };
  corner(3, 3);
  corner(size - 4, 3);
  corner(3, size - 4);
  const marks = marksOf(model);
  marks.forEach((cy, row) => {
    marks.forEach((cx, column) => {
      const last = marks.length - 1;
      if ((row === 0 && column === 0) || (row === 0 && column === last) || (row === last && column === 0)) return;
      for (let y = -2; y <= 2; y += 1) for (let x = -2; x <= 2; x += 1) put(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
    });
  });

  const format = (mask: number) => {
    const data = (levelBits[level] << 3) | mask;
    let rest = data;
    for (let bit = 0; bit < 10; bit += 1) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
    const bits = ((data << 10) | rest) ^ 0x5412;
    const bit = (at: number) => (bits >>> at) & 1;
    for (let at = 0; at < 6; at += 1) put(8, at, bit(at));
    put(8, 7, bit(6));
    put(8, 8, bit(7));
    put(7, 8, bit(8));
    for (let at = 9; at < 15; at += 1) put(14 - at, 8, bit(at));
    for (let at = 0; at < 8; at += 1) put(size - 1 - at, 8, bit(at));
    for (let at = 8; at < 15; at += 1) put(8, size - 15 + at, bit(at));
    put(8, size - 8, 1);
  };
  format(0);
  if (model >= 7) {
    let rest = model;
    for (let bit = 0; bit < 12; bit += 1) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
    const bits = (model << 12) | rest;
    for (let at = 0; at < 18; at += 1) {
      const dark = (bits >>> at) & 1;
      const far = size - 11 + (at % 3);
      const near = Math.floor(at / 3);
      put(far, near, dark);
      put(near, far, dark);
    }
  }

  // The data snakes up and down in pairs of columns, from the lower right corner.
  let at = 0;
  for (let column = size - 1; column >= 1; column -= 2) {
    if (column === 6) column = 5;
    for (let step = 0; step < size; step += 1) {
      const upward = ((column + 1) & 2) === 0;
      const y = upward ? size - 1 - step : step;
      for (const x of [column, column - 1]) {
        if (taken[y * size + x]) continue;
        if (at < codewords.length * 8) cells[y * size + x] = (codewords[at >> 3] >>> (7 - (at & 7))) & 1;
        at += 1;
      }
    }
  }

  const masked = (mask: number): Grid => {
    format(mask);
    const result = cells.slice();
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) if (!taken[y * size + x] && masks[mask](x, y)) result[y * size + x] ^= 1;
    return { size, cells: result };
  };
  if (fixed?.mask !== undefined) return { ...masked(fixed.mask), model, level, mask: fixed.mask };
  let best = masked(0);
  let mask = 0;
  let lowest = penalty(best);
  for (let next = 1; next < 8; next += 1) {
    const grid = masked(next);
    const score = penalty(grid);
    if (score < lowest) [best, lowest, mask] = [grid, score, next];
  }
  return { ...best, model, level, mask };
}

/** The black modules as few wide rectangles, for drawing. */
export function runsOf({ size, cells }: Grid): { x: number; y: number; width: number; height: number }[] {
  const runs: { x: number; y: number; width: number; height: number }[] = [];
  // Rows that repeat the run above grow it downwards, so no hairline shows between them.
  let above = new Map<string, (typeof runs)[number]>();
  for (let y = 0; y < size; y += 1) {
    const here = new Map<string, (typeof runs)[number]>();
    for (let x = 0; x < size; ) {
      if (!cells[y * size + x]) {
        x += 1;
        continue;
      }
      let width = 1;
      while (x + width < size && cells[y * size + x + width]) width += 1;
      const key = `${x}:${width}`;
      const run = above.get(key);
      if (run) {
        run.height += 1;
        here.set(key, run);
      } else {
        const fresh = { x, y, width, height: 1 };
        runs.push(fresh);
        here.set(key, fresh);
      }
      x += width;
    }
    above = here;
  }
  return runs;
}
