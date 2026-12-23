// EAN and UPC (ISO/IEC 15420): 13 digits, or 8 on small packs, the last of which checks the others.
// A UPC is an EAN-13 for a number that begins with 0, written without that 0.
import type { Problem } from "../problem";
import { plain } from "../read";
import type { Bars } from "./bars";

/** Seven modules for each digit in the left half with odd parity. The other two sets follow from it. */
const odd = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const right = odd.map((bits) => [...bits].map((bit) => (bit === "0" ? "1" : "0")).join(""));
const even = right.map((bits) => [...bits].reverse().join(""));
/** The first digit has no bars of its own: it is written in the parity of the next six. */
const parity = ["OOOOOO", "OOEOEE", "OOEEOE", "OOEEEO", "OEOOEE", "OEEOOE", "OEEEOO", "OEOEOE", "OEOEEO", "OEEOEO"];

/** What follows these digits: every other one counts three times, beginning at the end. */
export function checkDigit(digits: string): number {
  const sum = [...digits].reduce((total, digit, index) => total + Number(digit) * ((digits.length - index) % 2 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10;
}
/** What the last digit has to be if the ones before it are right. */
export const lastOf = (digits: string): number => checkDigit(digits.slice(0, -1));
export const fits = (digits: string): boolean => digits.endsWith(String(lastOf(digits)));

/** Digits from any keyboard, without the blanks and hyphens people put between them. */
export const tidy = (text: string): string => plain(text).replace(/[\s\-\u2010-\u2015]+/g, "");

/** A long number that a spreadsheet has written as "4.00638E+12". Its last digits are gone. */
export const isShortened = (text: string): boolean => /^\d([.,]\d+)?E\+\d{1,3}$/i.test(text.trim());
export const shortened: Problem = { text: "A spreadsheet has cut this number short. Let it show every digit there, then open the table again." };
export const empty: Problem = { text: "This code is empty." };
/** Any of the digits can be the slip. The last one only tells that there is one. */
export const slipIn = (digits: string): Problem => ({ text: "One of these digits is wrong. If the others are right, the last one is {digit}.", values: { digit: lastOf(digits) } });

/** The thirteen or eight digits of an EAN, or the twelve of a UPC. */
export function readEan13(text: string): { digits: string } | { problem: Problem } {
  const digits = tidy(text);
  if (!digits) return { problem: empty };
  if (isShortened(text)) return { problem: shortened };
  if (!/^[0-9]+$/.test(digits)) return { problem: { text: "An EAN or UPC can only hold digits." } };
  if (![8, 12, 13].includes(digits.length)) return { problem: { text: "An EAN has 13 or 8 digits and a UPC has 12. This has {count}.", values: { count: digits.length } } };
  if (fits(digits)) return { digits };
  // A UPC with a slip of the finger, or an EAN without its check digit? Only the owner knows.
  if (digits.length === 12) return { problem: { text: "This is a UPC with a wrong digit, or an EAN without its last one, which is {digit}.", values: { digit: checkDigit(digits) } } };
  return { problem: slipIn(digits) };
}

/** Whether most of these are EANs or UPCs. The odd slip of the finger in between is for the check to find. */
export const mostlyEan = (texts: readonly string[]): boolean => texts.filter((text) => "digits" in readEan13(text)).length * 2 > texts.length;

/** A number put right. `added`: only what was missing came back. Otherwise its last digit is another one now. */
export type Mended = { digits: string; added: boolean };
/**
 * A column of numbers the way their owner most likely meant them: with the missing last digit, with the zeros in front
 * that a spreadsheet has cut off, or with a last digit that fits the others. Undefined where there is nothing to do.
 */
export function mend(texts: readonly string[]): (Mended | undefined)[] {
  const numbers = texts.map(tidy).map((digits) => (/^([0-9]{8}|[0-9]{9,13})$/.test(digits) ? digits : undefined));
  const twelve = numbers.flatMap((digits) => (digits?.length === 12 ? [digits] : []));
  // Among numbers of another length, one with twelve digits may have lost any of them.
  const usual = twelve.length * 2 > numbers.filter((digits) => digits !== undefined).length;
  // Nearly every number in a list of UPCs is right. Without check digits, one in ten is right by accident.
  const unchecked = twelve.filter(fits).length * 2 < twelve.length;
  return numbers.map((digits) => {
    if (!digits || (digits.length === 12 && !usual)) return undefined;
    if (digits.length === 12 && unchecked) return { digits: digits + checkDigit(digits), added: true };
    if (digits.length > 8 && digits.length < 12) return fits(digits) ? { digits: digits.padStart(12, "0"), added: true } : undefined;
    // Eight digits with a 0 in front can be the short form of a UPC, which counts in another way.
    if (fits(digits) || /^0.{7}$/.test(digits)) return undefined;
    return { digits: digits.slice(0, -1) + lastOf(digits), added: false };
  });
}

/** The 95 modules of thirteen digits, or the 67 of eight. 1 is black. */
export function modulesOf(digits: string): string {
  if (digits.length === 8) return `101${[...digits.slice(0, 4)].map((digit) => odd[Number(digit)]).join("")}01010${[...digits.slice(4)].map((digit) => right[Number(digit)]).join("")}101`;
  const [first, ...rest] = digits.padStart(13, "0");
  const left = rest.slice(0, 6).map((digit, index) => (parity[Number(first)][index] === "O" ? odd : even)[Number(digit)]);
  return `101${left.join("")}01010${rest.slice(6).map((digit) => right[Number(digit)]).join("")}101`;
}

export function ean13(digits: string): Bars {
  const upc = digits.length === 12;
  const modules = modulesOf(digits);
  const { length } = modules;
  // The first and the last digit of a UPC stand beside its bars, so theirs are as long as the guards.
  const edge = upc ? 10 : 3;
  const middle = (length - 5) / 2;
  const isLong = (at: number) => at < edge || (at >= middle && at < middle + 5) || at >= length - edge;
  const bars: { at: number; width: number; long?: boolean }[] = [];
  for (const run of modules.matchAll(/1+/g)) bars.push({ at: run.index, width: run[0].length, ...(isLong(run.index) ? { long: true } : {}) });
  return { bars, width: length, quiet: upc ? [9, 9] : length === 67 ? [7, 7] : [11, 7] };
}
