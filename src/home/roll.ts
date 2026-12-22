// The roll seen from above and a little from the front. All lengths in mm, the
// axis is at x = 0 and the strip runs from y = 0 to its thickness.
export const radius = 38;
/** How much of the round end is seen. */
const tip = 0.25;
const steps = 14;

/** A piece of the strip between two lengths along the paper, bent around the roll. */
export function bent(from: number, to: number, top: number, bottom: number): string {
  const quarter = (Math.PI / 2) * radius;
  const [start, end] = [Math.max(0, from), Math.min(quarter, to)];
  if (end - start < 0.05) return "";
  const points = Array.from({ length: steps + 1 }, (_, index) => {
    const angle = (start + ((end - start) * index) / steps) / radius;
    return { x: radius * Math.sin(angle), y: tip * radius * (1 - Math.cos(angle)) };
  });
  const place = (x: number, y: number) => `${x.toFixed(2)} ${y.toFixed(2)}`;
  return `M${points.map(({ x, y }) => place(x, y + top)).join("L")}L${points
    .toReversed()
    .map(({ x, y }) => place(x, y + bottom))
    .join("L")}z`;
}

/** The outline of the whole roll, and the round end by itself. */
export const outline = (thick: number): string => {
  const high = tip * radius;
  return `M${-radius} ${high}A${radius} ${high} 0 0 1 ${radius} ${high}V${thick + high}A${radius} ${high} 0 0 1 ${-radius} ${thick + high}z`;
};
export const endOf = (thick: number, part: number) => ({ cx: 0, cy: thick + tip * radius, rx: radius * part, ry: tip * radius * part });

/** A mark on the core that turns with the paper: where it is after `length` mm. */
export function turned(length: number, thick: number, part: number): { x: number; y: number } {
  const angle = -Math.PI / 2 - length / radius;
  return { x: radius * part * Math.cos(angle), y: thick + tip * radius * (1 + part * Math.sin(angle)) };
}
