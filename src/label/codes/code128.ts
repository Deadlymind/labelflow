// Code 128 (ISO/IEC 15417): letters, digits and signs in three code sets.
// A shortest-path search picks the sets, so digits are packed in pairs
// wherever that makes the code shorter.
import type { Problem } from "../problem";
import { type Bars, barsFrom } from "./bars";

/** Widths of bar, space, bar, space, bar, space for the symbols 0 to 105, and the stop pattern. */
export const patterns = (
  "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 " +
  "223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 " +
  "112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 " +
  "311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 " +
  "122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 " +
  "214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112"
).split(" ");

const stop = 106;
const shift = 98;
const sets = ["A", "B", "C"] as const;
type SetName = (typeof sets)[number];
/** The symbol that switches to each set, and the one that starts in it. */
const change: Record<SetName, number> = { A: 101, B: 100, C: 99 };
const start: Record<SetName, number> = { A: 103, B: 104, C: 105 };

/** The symbol for the text at `at` in a set, or undefined when the set cannot write it. */
function symbol(set: SetName, text: string, at: number): number | undefined {
  if (set === "C") {
    const pair = text.slice(at, at + 2);
    return /^[0-9]{2}$/.test(pair) ? Number(pair) : undefined;
  }
  const code = text.charCodeAt(at);
  if (set === "A") return code < 32 ? code + 64 : code < 96 ? code - 32 : undefined;
  return code >= 32 && code < 128 ? code - 32 : undefined;
}

type Step = { symbols: number[]; next: number; set: SetName };

/** All symbols of the code, from the start character to the stop pattern. */
export function symbolsOf(text: string): number[] {
  const { length } = text;
  const none = { A: 0, B: 0, C: 0 };
  // cost[i][set]: how many symbols the rest of the text needs from i on, when `set` is in use.
  const cost: Record<SetName, number>[] = Array.from({ length: length + 1 }, () => ({ ...none }));
  const steps: Partial<Record<SetName, Step>>[] = Array.from({ length }, () => ({}));
  for (let at = length - 1; at >= 0; at -= 1) {
    for (const from of sets) {
      let best = Number.POSITIVE_INFINITY;
      const consider = (step: Step) => {
        const total = step.symbols.length + (cost[step.next]?.[step.set] ?? Number.POSITIVE_INFINITY);
        if (total >= best) return;
        best = total;
        steps[at][from] = step;
      };
      for (const to of sets) {
        const found = symbol(to, text, at);
        if (found === undefined) continue;
        const next = at + (to === "C" ? 2 : 1);
        consider({ symbols: to === from ? [found] : [change[to], found], next, set: to });
        // One lone character from the neighbouring set.
        if (to !== from && to !== "C" && from !== "C") consider({ symbols: [shift, found], next, set: from });
      }
      cost[at][from] = best;
    }
  }
  const first = sets.reduce((a, b) => (cost[0][b] < cost[0][a] ? b : a), "B");
  const symbols = [start[first]];
  let set: SetName = first;
  for (let at = 0; at < length; ) {
    const step = steps[at][set];
    if (!step) throw new RangeError("Code 128 cannot write this text.");
    symbols.push(...step.symbols);
    at = step.next;
    set = step.set;
  }
  const check = symbols.reduce((sum, value, index) => sum + value * Math.max(1, index), 0) % 103;
  return [...symbols, check, stop];
}

/** What is wrong with a text for Code 128, or undefined. */
export function problemOf128(text: string): Problem | undefined {
  if (!text) return { text: "This code is empty." };
  // biome-ignore lint/suspicious/noControlCharactersInRegex: Code 128 can write control characters
  const foreign = /[^\u0000-\u007f]/u.exec(text);
  if (foreign) return { text: "Code 128 cannot write “{sign}”. Use plain letters, digits and signs, or a QR code.", values: { sign: foreign[0] } };
  if (text.length > 80) return { text: "Code 128 is too long here: {count} characters, 80 at most.", values: { count: text.length } };
  return undefined;
}

export function code128(text: string): Bars {
  return { ...barsFrom(symbolsOf(text).map((value) => patterns[value]).join("")), quiet: [10, 10] };
}
