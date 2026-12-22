// EAN-13 (ISO/IEC 15420): thirteen digits, the last of which checks the others.
import type { Problem } from "../problem";
import type { Bars } from "./bars";

/** Seven modules for each digit in the left half with odd parity. The other two sets follow from it. */
const odd = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const right = odd.map((bits) => [...bits].map((bit) => (bit === "0" ? "1" : "0")).join(""));
const even = right.map((bits) => [...bits].reverse().join(""));
/** The first digit has no bars of its own: it is written in the parity of the next six. */
const parity = ["OOOOOO", "OOEOEE", "OOEEOE", "OOEEEO", "OEOOEE", "OEEOOE", "OEEEOO", "OEOEOE", "OEOEEO", "OEEOEO"];

export function checkDigit(twelve: string): number {
  const sum = [...twelve].reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10;
}

/** Digits as people type them, with the odd space or hyphen. */
const tidy = (text: string) => text.replace(/[\s-]+/g, "");

/** The thirteen digits. Twelve are completed with their check digit. */
export function readEan13(text: string): { digits: string } | { problem: Problem } {
  const digits = tidy(text);
  if (!digits) return { problem: { text: "This code is empty." } };
  if (!/^[0-9]+$/.test(digits)) return { problem: { text: "EAN-13 can only hold digits." } };
  if (digits.length !== 12 && digits.length !== 13) return { problem: { text: "EAN-13 needs 12 or 13 digits. This has {count}.", values: { count: digits.length } } };
  const check = checkDigit(digits.slice(0, 12));
  if (digits.length === 13 && Number(digits[12]) !== check) return { problem: { text: "The last digit does not match: it should be {digit}.", values: { digit: check } } };
  return { digits: digits.slice(0, 12) + check };
}

/** The same number with the right check digit, when only the last digit is wrong. */
export function mend(text: string): string | undefined {
  const digits = tidy(text);
  if (!/^\d{13}$/.test(digits)) return undefined;
  const right = digits.slice(0, 12) + checkDigit(digits.slice(0, 12));
  return right === digits ? undefined : right;
}

/** The 95 modules of a complete number, 1 for black. */
export function modulesOf(digits: string): string {
  const [first, ...rest] = digits;
  const left = rest.slice(0, 6).map((digit, index) => (parity[Number(first)][index] === "O" ? odd : even)[Number(digit)]);
  return `101${left.join("")}01010${rest.slice(6).map((digit) => right[Number(digit)]).join("")}101`;
}

const isGuard = (at: number) => at < 3 || (at >= 45 && at < 50) || at >= 92;

export function ean13(digits: string): Bars {
  const bars: { at: number; width: number; long?: boolean }[] = [];
  const modules = modulesOf(digits);
  for (const run of modules.matchAll(/1+/g)) bars.push({ at: run.index, width: run[0].length, ...(isGuard(run.index) ? { long: true } : {}) });
  return { bars, width: modules.length, quiet: [11, 7] };
}
