// Numbers and lengths the way people type them.

/** The zeros of Arabic, Urdu, Hindi and Bengali writing. The other nine digits follow them. */
const zeros = [0x660, 0x6f0, 0x966, 0x9e6];
/** Whatever the keyboard writes, as plain digits and signs. */
export const plain = (text: string): string =>
  text
    // Japanese and Chinese keyboards have a wide version of every sign.
    .replace(/[\uff01-\uff5e]/g, (sign) => String.fromCharCode(sign.charCodeAt(0) - 0xfee0))
    .replace(/\p{Nd}/gu, (sign) => {
      const code = sign.codePointAt(0) ?? 0;
      const zero = zeros.find((first) => code >= first && code < first + 10);
      return zero === undefined ? sign : String(code - zero);
    })
    // The decimal sign and the thousands sign of Arabic numbers.
    .replace(/\u066b/g, ".")
    .replace(/\u066c/g, "")
    .replace(/[\u2212\u2013]/g, "-")
    // Pages that run from right to left put a mark without any width before a minus.
    .replace(/[\u200e\u200f\u061c\u2066-\u2069]/g, "");

/** Reads "12,5" and "12.5" alike. */
export function readNumber(text: string): number | undefined {
  const clean = plain(text).replace(/[\s'’]/g, "").replace(",", ".");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(clean)) return undefined;
  return Number(clean);
}

/** Reads a number that has to be a whole one. There, "1,000" and "1.000" are a thousand. */
export function readWhole(text: string): number | undefined {
  const clean = plain(text).replace(/[\s'’]/g, "");
  return /^-?[1-9]\d{0,2}([.,])\d{3}(?:\1\d{3})*$/.test(clean) ? Number(clean.replace(/[.,]/g, "")) : readNumber(text);
}

/** The sizes on American packs: "2 5/8" and "1/2", also with the small ready-made fractions. */
const withFraction = (text: string): number | undefined => {
  const [, whole = "0", over, under] = /^(?:(\d+)[\s-]+)?(\d+)\/(\d+)$/.exec(text.normalize("NFKD").replace(/\u2044/g, "/").trim()) ?? [];
  return over === undefined || !Number(under) ? undefined : Number(whole) + Number(over) / Number(under);
};
/** A length in mm. "2 in", '2 5/8"' and "5 cm" are understood as well. */
export function readLength(text: string): number | undefined {
  // A ready-made ⅝ right after its number needs the blank that the eye sees there.
  const typed = plain(text).replace(/(\d)([\u00bc-\u00be\u2150-\u215e])/g, "$1 $2");
  const [, amount, unit = ""] = /^\s*(-?[\d.,'’\s/\u2044\u00bc-\u00be\u2150-\u215e-]*[\d\u00bc-\u00be\u2150-\u215e][.,]?)\s*(mm|cm|in|inch|inches|"|”|″|'')?\s*$/i.exec(typed) ?? [];
  const value = amount === undefined ? undefined : (readNumber(amount) ?? withFraction(amount));
  if (value === undefined) return undefined;
  if (/^cm$/i.test(unit)) return value * 10;
  return unit && !/^mm$/i.test(unit) ? value * 25.4 : value;
}

/** The one number in a cell, with what stands around it. */
export type Amount = { before: string; digits: string; after: string; minus: boolean };
/** Finds the number in "€ 1,200", "3 pieces" or "x3". Undefined where there is none, or more than one. */
export function amountIn(cell: string): Amount | undefined {
  const found = /^(\D*?)([.,]?\d(?:[\d.,'’\s]*\d)?)(\D*)$/.exec(plain(cell).trim());
  if (!found) return undefined;
  let [, before, digits, after] = found;
  // The point in "No.5" belongs to the word.
  if (/^[.,]/.test(digits) && /\p{L}$/u.test(before)) {
    before += digits[0];
    digits = digits.slice(1);
  }
  // Blanks and apostrophes stand between thousands. Anywhere else they part two numbers.
  if (/[\s'’]/.test(digits)) {
    if (!/^\d{1,3}(?:[\s'’]\d{3})+(?:[.,]\d+)?$/.test(digits)) return undefined;
    digits = digits.replace(/[\s'’]/g, "");
  }
  // "A-5" is a name, "€ -5" and "-€5" are less than nothing.
  const lead = before.trim();
  const minus = lead.startsWith("-") || /[^\p{L}\p{N}]-$/u.test(lead);
  return { before: minus ? lead.replace("-", "").trim() : lead, digits, after: after.trim(), minus };
}

const grouped = /^[1-9]\d{0,2}([.,])\d{3}(?:\1\d{3})*(?:(?!\1)[.,]\d*)?$/;
/**
 * Reads numbers that belong together, such as those of a column. "1.500" alone can be one and a half or
 * fifteen hundred: the other numbers show which. When they do not, `whole` says that only thousands make sense.
 */
export function numberReader(cells: readonly string[], whole = false): { read: (cell: string) => number | undefined; /** Nothing but `whole` spoke for the way this one is read. */ guessed: (cell: string) => boolean } {
  const decimals = new Set<string>();
  const thousands = new Set<string>();
  let short = false;
  /** Three digits after a single sign: either. */
  const open = (digits: string) => /^[1-9]\d{0,2}[.,]\d{3}$/.test(digits);
  for (const cell of cells) {
    const digits = amountIn(cell)?.digits;
    if (digits === undefined || open(digits)) continue;
    if (/^\d{1,3}$/.test(digits)) short = true;
    const signs = digits.match(/[.,]/g) ?? [];
    const [first] = signs;
    const last = signs.at(-1);
    if (!first || !last) continue;
    if (grouped.test(digits)) thousands.add(first);
    if (signs.length === 1 || (first !== last && grouped.test(digits))) decimals.add(last);
  }
  const known = (sign: string): "decimal" | "thousands" | undefined => {
    if (decimals.has(sign)) return "decimal";
    if (thousands.has(sign) || decimals.size) return "thousands";
    return thousands.size ? "decimal" : undefined;
  };
  const read = (cell: string): number | undefined => {
    const amount = amountIn(cell);
    if (!amount) return undefined;
    const { digits, minus } = amount;
    const sign = digits.match(/[.,]/)?.[0] ?? "";
    let clean = digits;
    // Numbers below a thousand without any sign beside it: then the sign stands between thousands.
    if (open(digits)) clean = (known(sign) ?? (whole || short ? "thousands" : "decimal")) === "thousands" ? digits.replace(sign, "") : digits.replace(",", ".");
    else if (grouped.test(digits)) clean = digits.replaceAll(sign, "").replace(",", ".");
    else clean = digits.replace(",", ".");
    if (!/^(?:\d+\.?\d*|\.\d+)$/.test(clean)) return undefined;
    return minus ? -Number(clean) : Number(clean);
  };
  return {
    read,
    guessed: (cell) => {
      const digits = amountIn(cell)?.digits ?? "";
      return open(digits) && !short && known(digits.match(/[.,]/)?.[0] ?? "") === undefined;
    },
  };
}
