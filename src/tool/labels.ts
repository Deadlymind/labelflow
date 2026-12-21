export const sizes = {
  Badges: [2, 4],
  Labels: [3, 8],
  Certificates: [1, 1],
} as const;
export type Style = keyof typeof sizes;
export class SheetError extends Error {}

export function sheet(rows: string[][]) {
  const cleaned = rows.filter((row) => row.some((s) => s.trim()));
  if (cleaned.length < 2)
    throw new SheetError("Include a header row followed by at least one record.");
  const width = Math.max(...cleaned.map((r) => r.length));
  if (cleaned.length > 501 || width > 80)
    throw new SheetError("Use up to 500 records and 80 columns.");
  // Track generated names separately. A supplied header such as "Column 2"
  // must stay exactly as imported, even when the interface language changes.
  const generated = Array.from(
    { length: width },
    (_, i) => !cleaned[0][i]?.trim(),
  );
  const headers = Array.from(
    { length: width },
    (_, i) => cleaned[0][i]?.trim() || "Column " + (i + 1),
  );
  if (cleaned.some((r) => r.some((s) => s.length > 250)))
    throw new SheetError(
      "Shorten cells to 250 characters or fewer before printing.",
    );
  return {
    headers,
    generated,
    rows: cleaned.slice(1).map((row) => headers.map((_, i) => row[i] || "")),
  };
}

function matchesQuery(row: string[], query: string, lang?: string) {
  return row.some((value) => value.toLocaleLowerCase(lang).includes(query));
}

export function searchFilter(query: string, lang?: string, sample?: string[][]) {
  // Only the sample changes its text on a locale switch. Keep its matching
  // source positions until the next search, before sorting or deduplication.
  const needle = query.trim().toLocaleLowerCase(lang);
  return {
    query,
    sampleMatches: needle
      ? sample?.map((row) => matchesQuery(row, needle, lang))
      : undefined,
  };
}

export const sourceOrder = {
  ...searchFilter(""),
  sort: -1,
  unique: false,
  reverse: false,
};
export function printRows(
  rows: string[][],
  options: typeof sourceOrder,
  lang?: string,
) {
  const query = options.query.trim().toLocaleLowerCase(lang);
  const seen = new Set<string>();
  const filtered = rows.filter((row, index) => {
    if (query) {
      const matches =
        options.sampleMatches?.[index] ?? matchesQuery(row, query, lang);
      if (!matches) return false;
    }
    if (options.unique) {
      const key = JSON.stringify(row);
      if (seen.has(key)) return false;
      seen.add(key);
    }
    return true;
  });
  if (options.sort >= 0) {
    const collator = new Intl.Collator(lang, { numeric: true });
    const key = options.sort;
    filtered.sort(
      (a, b) => (options.reverse ? -1 : 1) * collator.compare(a[key], b[key]),
    );
  }
  return filtered;
}

export function mergeLine(pattern: string, row: string[]) {
  return pattern.replace(/\{(\d+)\}/g, (_, col) => row[Number(col) - 1] ?? "");
}

// Physical dimensions in mm. Centre the entire grid, including gutters.
export const stock = {
  a4: { letter: false, cols: 3, rows: 7, w: 63.5, h: 38.1, gutter: 2.5 },
  letter: {
    letter: true,
    cols: 3,
    rows: 10,
    w: 66.675,
    h: 25.4,
    gutter: 3.175,
  },
  shipping: {
    letter: true,
    cols: 2,
    rows: 5,
    w: 101.6,
    h: 50.8,
    gutter: 4.7625,
  },
};
export type Stock = keyof typeof stock | "free";
export function layout(
  kind: Style,
  letter: boolean,
  margin: number,
  gap: number,
  format: Stock = "free",
) {
  const fixed =
    kind === "Labels" && format !== "free" ? stock[format] : undefined;
  const [cols, rows] = fixed ? [fixed.cols, fixed.rows] : sizes[kind],
    landscape = kind === "Certificates";
  const [w, h] = (fixed?.letter ?? letter) ? [215.9, 279.4] : [210, 297],
    width = landscape ? h : w,
    height = landscape ? w : h;
  const cellW = fixed?.w ?? (width - margin * 2 - gap * (cols - 1)) / cols,
    cellH = fixed?.h ?? (height - margin * 2 - gap * (rows - 1)) / rows,
    pitchX = cellW + (fixed?.gutter ?? gap),
    pitchY = cellH + (fixed ? 0 : gap),
    left = (width - cellW - pitchX * (cols - 1)) / 2,
    top = (height - cellH - pitchY * (rows - 1)) / 2;
  return {
    width,
    height,
    cols,
    rows,
    cellW,
    cellH,
    count: cols * rows,
    xy: (i: number) => ({
      x: left + (i % cols) * pitchX,
      y: top + Math.floor(i / cols) * pitchY,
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
