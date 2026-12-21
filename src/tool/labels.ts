export const sizes = {
  Badges: [2, 4],
  Labels: [3, 8],
  Certificates: [1, 1],
} as const;
export type Style = keyof typeof sizes;
export function sheet(rows: string[][]) {
  const cleaned = rows.filter((row) => row.some((s) => s.trim()));
  if (cleaned.length < 2)
    throw Error("Include a header row followed by at least one record.");
  if (cleaned.length > 501 || cleaned[0].length > 80)
    throw Error("Use up to 500 records and 80 columns.");
  const headers = cleaned[0].map((s, i) => s.trim() || "Column " + (i + 1));
  return {
    headers,
    rows: cleaned
      .slice(1)
      .map((row) => headers.map((_, i) => (row[i] || "").slice(0, 250))),
  };
}
export function layout(
  kind: Style,
  letter: boolean,
  margin: number,
  gap: number,
) {
  const [cols, rows] = sizes[kind],
    landscape = kind === "Certificates";
  const [w, h] = letter ? [215.9, 279.4] : [210, 297],
    width = landscape ? h : w,
    height = landscape ? w : h;
  const cellW = (width - margin * 2 - gap * (cols - 1)) / cols,
    cellH = (height - margin * 2 - gap * (rows - 1)) / rows;
  return {
    width,
    height,
    cols,
    rows,
    cellW,
    cellH,
    count: cols * rows,
    xy: (i: number) => ({
      x: margin + (i % cols) * (cellW + gap),
      y: margin + Math.floor(i / cols) * (cellH + gap),
    }),
  };
}
export const example = sheet([
  ["Name", "Company", "Role"],
  ...[
    "Leila Santos",
    "Julian Park",
    "Rae Chen",
    "Sami Belhadj",
    "Mina Ito",
    "Robin Wilder",
    "Erin Powell",
    "Luca Novak",
    "Dia Lind",
    "Tom Lee",
    "Mara Silva",
    "Dante Rossi",
  ].map((name, i) => [
    name,
    [
      "Studio North",
      "Horizon Labs",
      "Studio Yoko",
      "Arc Works",
      "Arbor & Co.",
      "Blank Canvas",
    ][i % 6],
    ["Speaker", "Guest", "Host", "Guest"][i % 4],
  ]),
]);
