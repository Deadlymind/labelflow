// EAN-13 (ISO/IEC 15420): thirteen digits, the last of which checks the others.
// A UPC is the same code for a number that begins with 0, written without that 0.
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

const whole = (digits: string) => digits.padStart(13, "0");
/** What the last digit of a complete number has to be. */
const lastOf = (digits: string) => checkDigit(whole(digits).slice(0, 12));
const fits = (digits: string) => digits.endsWith(String(lastOf(digits)));

/** The thirteen digits of an EAN or the twelve of a UPC. */
export function readEan13(text: string): { digits: string } | { problem: Problem } {
  const digits = tidy(text);
  if (!digits) return { problem: { text: "This code is empty." } };
  if (!/^[0-9]+$/.test(digits)) return { problem: { text: "An EAN or UPC can only hold digits." } };
  if (digits.length !== 12 && digits.length !== 13) return { problem: { text: "An EAN has 13 digits and a UPC has 12. This has {count}.", values: { count: digits.length } } };
  if (fits(digits)) return { digits };
  if (digits.length === 13) return { problem: { text: "The last digit does not match: it should be {digit}.", values: { digit: lastOf(digits) } } };
  // A UPC with a slip of the finger, or an EAN without its check digit? Only the owner knows.
  return { problem: { text: "As a UPC, the last digit should be {last}. As an EAN, a 13th digit is missing: {digit}.", values: { last: lastOf(digits), digit: checkDigit(digits) } } };
}

/** Whether most of these are EANs or UPCs. The odd slip of the finger in between is for the check to find. */
export const mostlyEan = (texts: readonly string[]): boolean => texts.filter((text) => "digits" in readEan13(text)).length * 2 > texts.length;

/**
 * A column of numbers the way their owner meant them: with the right last digit, with the missing one,
 * or with the zeros in front that a spreadsheet has cut off. Undefined where there is nothing to do.
 */
export function mend(texts: readonly string[]): (string | undefined)[] {
  const numbers = texts.map(tidy).map((digits) => (/^[0-9]{9,13}$/.test(digits) ? digits : undefined));
  const twelve = numbers.flatMap((digits) => (digits?.length === 12 ? [digits] : []));
  // Nearly every number in a list of UPCs is right. Without check digits, one in ten is right by accident.
  const unchecked = twelve.filter(fits).length * 2 < twelve.length;
  return numbers.map((digits) => {
    if (!digits) return undefined;
    if (digits.length === 12 && unchecked) return digits + checkDigit(digits);
    if (digits.length < 12) return fits(digits) ? digits.padStart(12, "0") : undefined;
    return fits(digits) ? undefined : digits.slice(0, -1) + lastOf(digits);
  });
}

/** The 95 modules of a complete number, 1 for black. */
export function modulesOf(digits: string): string {
  const [first, ...rest] = whole(digits);
  const left = rest.slice(0, 6).map((digit, index) => (parity[Number(first)][index] === "O" ? odd : even)[Number(digit)]);
  return `101${left.join("")}01010${rest.slice(6).map((digit) => right[Number(digit)]).join("")}101`;
}

export function ean13(digits: string): Bars {
  const upc = digits.length === 12;
  // The first and the last digit of a UPC stand beside its bars, so theirs are as long as the guards.
  const edge = upc ? 10 : 3;
  const isLong = (at: number) => at < edge || (at >= 45 && at < 50) || at >= 95 - edge;
  const bars: { at: number; width: number; long?: boolean }[] = [];
  const modules = modulesOf(digits);
  for (const run of modules.matchAll(/1+/g)) bars.push({ at: run.index, width: run[0].length, ...(isLong(run.index) ? { long: true } : {}) });
  return { bars, width: modules.length, quiet: upc ? [9, 9] : [11, 7] };
}
