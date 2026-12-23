// ITF-14 (ISO/IEC 16390): the number of a carton. Its fourteen digits stand in pairs,
// the first of each written in five bars and the second in the five gaps between them.
import type { Problem } from "../problem";
import type { Bars } from "./bars";
import { empty, fits, isShortened, shortened, slipIn, tidy } from "./ean13";

/** Two of the five bars or gaps of a digit are wide. */
const wide = ["00110", "10001", "01001", "11000", "00101", "10100", "01100", "00011", "10010", "01010"];
/** How much wider than the thin ones. The standard asks for 2.25 to 3. */
const ratio = 2.5;

/** The fourteen digits of a carton. An EAN or UPC is one too, with zeros in front. */
export function readItf14(text: string): { digits: string } | { problem: Problem } {
  const digits = tidy(text);
  if (!digits) return { problem: empty };
  if (isShortened(text)) return { problem: shortened };
  if (!/^[0-9]+$/.test(digits)) return { problem: { text: "An ITF-14 can only hold digits." } };
  if ((digits.length === 12 || digits.length === 13) && fits(digits)) return { digits: digits.padStart(14, "0") };
  if (digits.length !== 14) return { problem: { text: "An ITF-14 has 14 digits. This has {count}.", values: { count: digits.length } } };
  return fits(digits) ? { digits } : { problem: slipIn(digits) };
}

export function itf14(digits: string): Bars {
  const pairs = digits.match(/../g) ?? [];
  // Thin and wide in turn, beginning with a bar: four thin ones, the pairs, and a wide bar with two thin ones.
  const runs = `0000${pairs.map(([bar, gap]) => [...wide[Number(bar)]].map((one, index) => one + wide[Number(gap)][index]).join("")).join("")}100`;
  const bars: { at: number; width: number }[] = [];
  let at = 0;
  [...runs].forEach((one, index) => {
    const width = one === "1" ? ratio : 1;
    if (index % 2 === 0) bars.push({ at, width });
    at += width;
  });
  return { bars, width: at, quiet: [10, 10], frame: 2 };
}

/** "1 54 00141 28876 3", the way it stands on cartons. */
export const spaced = (digits: string): string => digits.replace(/^(.)(..)(.{5})(.{5})(.)$/, "$1 $2 $3 $4 $5");
