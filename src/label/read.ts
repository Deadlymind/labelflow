// Numbers and lengths the way people type them.

/** The zeros of Arabic, Urdu, Hindi and Bengali writing. The other nine digits follow them. */
const zeros = [0x660, 0x6f0, 0x966, 0x9e6];
/** Whatever the keyboard writes, as plain digits and signs. */
const plain = (text: string) =>
  text
    // Japanese and Chinese keyboards have a wide version of every sign.
    .replace(/[\uff01-\uff5e]/g, (sign) => String.fromCharCode(sign.charCodeAt(0) - 0xfee0))
    .replace(/\p{Nd}/gu, (sign) => {
      const code = sign.codePointAt(0) ?? 0;
      const zero = zeros.find((first) => code >= first && code < first + 10);
      return zero === undefined ? sign : String(code - zero);
    })
    .replace(/\u066b/g, ".")
    .replace(/[\u2212\u2013]/g, "-")
    // Pages that run from right to left put a mark without any width before a minus.
    .replace(/[\u200e\u200f\u061c\u2066-\u2069]/g, "");

/** Reads "12,5" and "12.5" alike. */
export function readNumber(text: string): number | undefined {
  const clean = plain(text).replace(/[\s'’]/g, "").replace(",", ".");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(clean)) return undefined;
  return Number(clean);
}
/** A length in mm. "2 in", '2"' and "5 cm" are understood as well. */
export function readLength(text: string): number | undefined {
  const [, amount, unit = ""] = /^\s*(-?[\d.,'’\s]*\d[.,]?)\s*(mm|cm|in|inch|inches|"|”|″|'')?\s*$/i.exec(plain(text)) ?? [];
  const value = amount === undefined ? undefined : readNumber(amount);
  if (value === undefined) return undefined;
  if (/^cm$/i.test(unit)) return value * 10;
  return unit && !/^mm$/i.test(unit) ? value * 25.4 : value;
}
