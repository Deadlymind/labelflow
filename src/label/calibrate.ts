// Printers feed paper a little off and stretch it a little. The test sheet has a
// cross at a known place and two lines of a known length; what people measure on
// the print tells how to draw so that everything lands where it should.

/** What the ruler says about the test sheet, in mm. */
export type Measured = { left: number; top: number; across: number; down: number };

/** Where the cross is and how long its lines are, on paper from a perfect printer. */
export function targetFor(page: { w: number; h: number }): Measured {
  if (Math.min(page.w, page.h) >= 125) return { left: 20, top: 20, across: 100, down: 100 };
  // Small labels have no room for ten centimetres.
  const tens = (length: number) => Math.max(10, Math.floor((length - 9) / 10) * 10);
  return { left: 5, top: 5, across: tens(page.w), down: tens(page.h) };
}

/** Scale and shift for everything that is drawn: `x * sx + dx`. */
export type Correction = { sx: number; sy: number; dx: number; dy: number };
export const straight: Correction = { sx: 1, sy: 1, dx: 0, dy: 0 };

const axis = (distance: number, length: number, wanted: number, full: number) => {
  // The printer turns a place p into offset + stretch * p. This is the way back.
  const stretch = length / full;
  const offset = distance - stretch * wanted;
  return { scale: 1 / stretch, shift: (0 - offset) / stretch };
};

export function correctionFrom(measured: Measured, target: Measured): Correction {
  const x = axis(measured.left, measured.across, target.left, target.across);
  const y = axis(measured.top, measured.down, target.top, target.down);
  return { sx: x.scale, sy: y.scale, dx: x.shift, dy: y.shift };
}

/** How far a number may be off. Anything beyond is a typing mistake, not a printer. */
export const slack = (key: keyof Measured, target: Measured): number => (key === "left" || key === "top" ? Math.min(15, target[key]) : target[key] * 0.1);
export const plausible = (measured: Measured, target: Measured): boolean =>
  (Object.keys(target) as (keyof Measured)[]).every((key) => Number.isFinite(measured[key]) && measured[key] > 0 && Math.abs(measured[key] - target[key]) <= slack(key, target));
export const isStraight = ({ sx, sy, dx, dy }: Correction): boolean => Math.abs(sx - 1) < 1e-6 && Math.abs(sy - 1) < 1e-6 && Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6;
