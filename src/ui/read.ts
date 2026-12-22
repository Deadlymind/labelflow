// Numbers and lengths the way people type them.

/** Reads "12,5" and "12.5" alike. */
export function readNumber(text: string): number | undefined {
  const clean = text.trim().replace(/[\s'’]/g, "").replace(",", ".");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(clean)) return undefined;
  return Number(clean);
}
/** A length in mm. "2 in", '2"' and "5 cm" are understood as well. */
export function readLength(text: string): number | undefined {
  const [, amount, unit = ""] = /^\s*(-?[\d.,'’\s]*\d[.,]?)\s*(mm|cm|in|inch|inches|"|”|″|'')?\s*$/i.exec(text) ?? [];
  const value = amount === undefined ? undefined : readNumber(amount);
  if (value === undefined) return undefined;
  if (/^cm$/i.test(unit)) return value * 10;
  return unit && !/^mm$/i.test(unit) ? value * 25.4 : value;
}
