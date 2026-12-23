// One door to the kinds of code a label can carry.
import type { Problem } from "../problem";
import type { Bars } from "./bars";
import { code128, problemOf128 } from "./code128";
import { ean13, readEan13 } from "./ean13";
import { itf14, readItf14, spaced } from "./itf14";
import { type Grid, type Level, problemOfQr, qr } from "./qr";

export type { Bars } from "./bars";
export { type Grid, type Level, levels, runsOf, survives } from "./qr";
export type CodeKind = "code128" | "ean13" | "itf14" | "qr";
export const codeKinds: readonly CodeKind[] = ["code128", "ean13", "itf14", "qr"];
export const codeNames: Record<CodeKind, string> = { code128: "Code 128", ean13: "EAN/UPC", itf14: "ITF-14", qr: "QR" };

/** `text` is what a scanner reads. `shown` stands below the bars where that looks another way. */
type Code = { kind: "bars"; bars: Bars; text: string; shown?: string } | { kind: "grid"; grid: Grid; text: string };
/** Nobody sees a blank at the end of a cell, but a scanner would. */
const clean = (text: string) => text.trim();

/** What stops this text from becoming a code, or undefined. Quick enough to ask for every row of a table. */
export function problemOf(kind: CodeKind, given: string, level: Level = "M"): Problem | undefined {
  const text = clean(given);
  if (kind === "code128") return problemOf128(text);
  if (kind === "qr") return problemOfQr(text, level);
  const read = (kind === "itf14" ? readItf14 : readEan13)(text);
  return "problem" in read ? read.problem : undefined;
}

const kept = new Map<string, Code>();
/** The code for a text that `problemOf` has nothing against. */
export function encode(kind: CodeKind, given: string, level: Level = "M"): Code {
  const text = clean(given);
  const key = `${kind} ${level} ${text}`;
  const known = kept.get(key);
  if (known) return known;
  let code: Code;
  if (kind === "qr") code = { kind: "grid", grid: qr(text, level), text };
  else if (kind === "code128") code = { kind: "bars", bars: code128(text), text };
  else {
    const read = (kind === "itf14" ? readItf14 : readEan13)(text);
    if ("problem" in read) throw new RangeError(read.problem.text);
    const { digits } = read;
    code = kind === "itf14" ? { kind: "bars", bars: itf14(digits), text: digits, shown: spaced(digits) } : { kind: "bars", bars: ean13(digits), text: digits };
  }
  // Leafing back and forth asks for the same few codes again and again.
  if (kept.size > 400) kept.clear();
  kept.set(key, code);
  return code;
}

/** The thinnest bar or module that everyday scanners and phones still read, in mm. */
export const finest: Record<CodeKind, number> = { code128: 0.19, ean13: 0.264, itf14: 0.25, qr: 0.33 };
