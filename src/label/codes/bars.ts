/** A barcode of upright bars. Everything is counted in modules, the width of the thinnest bar. */
export type Bars = {
  /** Where each bar starts and how wide it is. `long` marks the guard bars that reach down between the digits. */
  bars: readonly { at: number; width: number; long?: boolean }[];
  /** Total width without the empty margins. */
  width: number;
  /** Empty space that scanners need on either side. */
  quiet: readonly [left: number, right: number];
  /** A bar of this thickness above and below, so that a scanner held at a slant never reads only a part. */
  frame?: number;
};

/** Turns "2122…" (bar, space, bar, …) into bars. */
export function barsFrom(widths: string): { bars: { at: number; width: number }[]; width: number } {
  const bars: { at: number; width: number }[] = [];
  let at = 0;
  for (let index = 0; index < widths.length; index += 1) {
    const width = Number(widths[index]);
    if (index % 2 === 0) bars.push({ at, width });
    at += width;
  }
  return { bars, width: at };
}
