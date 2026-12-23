// Texts with columns in them: "Made by {Name}, no. {#}".
const pattern = /\{([^{}\n]{1,120})\}/g;
/** The running number. */
export const numberField = "#";
const key = (name: string) => name.trim().toLocaleLowerCase();

export const field = (name: string): string => `{${name}}`;

/** Where a column stands, or -1. Small and capital letters are the same. */
export const columnAt = (columns: readonly string[], name: string | null | undefined): number => (name === null || name === undefined ? -1 : columns.findIndex((one) => key(one) === key(name)));

/** The names between braces, each one once. */
export function fieldsOf(text: string): string[] {
  const seen = new Map<string, string>();
  for (const [, name] of text.matchAll(pattern)) if (!seen.has(key(name))) seen.set(key(name), name.trim());
  return [...seen.values()];
}

/** The columns a text asks for that the table does not have. */
export function missingFields(text: string, columns: readonly string[]): string[] {
  const known = new Set(columns.map(key));
  return fieldsOf(text).filter((name) => name !== numberField && !known.has(key(name)));
}

export type Filled = (cells: readonly string[], number: string) => string;

/**
 * Prepares a text once, to fill it in for thousands of rows.
 * A line made only of columns disappears when they are all empty, so an address
 * without a second line has no gap. Names the table does not have stay as they are.
 */
export function compile(text: string, columns: readonly string[]): Filled {
  const places = new Map(columns.map((name, index) => [key(name), index]));
  type Piece = string | number | typeof running;
  const lines = text.split("\n").map((line) => {
    const pieces: Piece[] = [];
    let at = 0;
    let fields = 0;
    for (const match of line.matchAll(pattern)) {
      const name = match[1].trim();
      const place = name === numberField ? running : places.get(key(name));
      if (place === undefined) continue;
      if (match.index > at) pieces.push(line.slice(at, match.index));
      pieces.push(place);
      fields += 1;
      at = match.index + match[0].length;
    }
    if (at < line.length) pieces.push(line.slice(at));
    return { pieces, optional: fields > 0 };
  });
  return (cells, number) =>
    lines
      .flatMap(({ pieces, optional }) => {
        const line = pieces.map((piece) => (typeof piece === "string" ? piece : piece === running ? number : (cells[piece] ?? ""))).join("");
        return optional && !line.trim() ? [] : [line];
      })
      .join("\n");
}
const running = Symbol("running number");

/** Follows a column that got a new name. */
export function renameField(text: string, from: string, to: string): string {
  return text.replace(pattern, (whole, name: string) => (key(name) === key(from) ? field(to) : whole));
}

export type Numbering = { start: number; step: number; digits: number };
/** The running number of the label at `index`, with leading zeros. */
export function numberAt({ start, step, digits }: Numbering, index: number): string {
  const value = start + step * index;
  return (value < 0 ? "-" : "") + String(Math.abs(value)).padStart(digits, "0");
}
