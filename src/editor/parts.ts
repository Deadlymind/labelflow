// The things that can be put on a label.
import { Barcode, Image as ImageIcon, type LucideIcon, Minus, QrCode, Square, Type } from "lucide-react";
import { t } from "@/i18n";
import { type CodeKind, problemOf } from "@/label/codes";
import { mostlyEan } from "@/label/codes/ean13";
import { type Design, newId, type Part, point } from "@/label/design";
import { field } from "@/label/fields";
import type { Table } from "@/label/table";

export type Tool = "text" | "bars" | "qr" | "picture" | "line" | "box";
export const tools: Record<Tool, { name: string; icon: LucideIcon }> = {
  text: { name: "Text", icon: Type },
  bars: { name: "Barcode", icon: Barcode },
  qr: { name: "QR code", icon: QrCode },
  picture: { name: "Picture", icon: ImageIcon },
  line: { name: "Line", icon: Minus },
  box: { name: "Box", icon: Square },
};
export const toolOf = (part: Part): Tool => (part.kind === "code" ? (part.code === "qr" ? "qr" : "bars") : part.kind);
export const nameOf = (part: Part): string => tools[toolOf(part)].name;

const ink = "#1e1808";
const bound = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const tidy = (value: number) => Number(value.toFixed(2));

const filled = (table: Table, column: number) => table.rows.slice(0, 60).map((row) => (row.cells[column] ?? "").trim()).filter(Boolean);
/** The column that most likely holds codes, and the kind of code that suits it. */
export function codeColumn(table: Table): { column: string; code: CodeKind } {
  const ean = table.columns.find((_, column) => mostlyEan(filled(table, column)));
  if (ean !== undefined) return { column: ean, code: "ean13" };
  const named = table.columns.find((name) => /code|sku|ean|upc|gtin|barcode|\bid\b|nr\.?$|no\.?$|number/i.test(name));
  const plain = table.columns.find((_, column) => filled(table, column).length > 0 && filled(table, column).every((cell) => !problemOf("code128", cell)));
  return { column: named ?? plain ?? table.columns[0] ?? "", code: "code128" };
}

type Wish = {
  design: Design;
  table: Table;
  /** Where its middle goes, in mm. The middle of the label when nobody says. */
  at?: { x: number; y: number };
  /** Show this column. */
  column?: string;
  /** Show this text. */
  text?: string;
  picture?: { id: string; w: number; h: number };
};

/** A new part in a size that suits the label. */
export function newPart(tool: Tool, { design, table, at, column, text, picture }: Wish): Part {
  const small = Math.min(design.w, design.h);
  const box = (w: number, h: number) => {
    const centre = at ?? { x: design.w / 2, y: design.h / 2 };
    let [x, y] = [bound(centre.x - w / 2, 0, Math.max(0, design.w - w)), bound(centre.y - h / 2, 0, Math.max(0, design.h - h))];
    // Two parts at exactly the same place would look like one.
    while (!at && design.parts.some((part) => Math.abs(part.x - x) < 0.5 && Math.abs(part.y - y) < 0.5) && x + 2 < design.w) [x, y] = [x + 2, y + 2];
    return { id: newId(), x: tidy(x), y: tidy(y), w: tidy(w), h: tidy(h) };
  };
  if (tool === "text") {
    const h = bound(small * 0.13, 2.6, 14);
    return { ...box(design.w * 0.56, h), kind: "text", text: text ?? (column === undefined ? t("New text") : field(column)), font: "plain", size: Math.max(5, Math.round(h / 0.655 / point)), weight: 700, colour: ink, align: "left", stand: "middle", wrap: (text ?? "").length > 40 };
  }
  if (tool === "bars") {
    const guess = codeColumn(table);
    return { ...box(bound(design.w * 0.6, 20, 46), bound(design.h * 0.3, 7, 20)), kind: "code", code: guess.code, text: text ?? field(column ?? guess.column), colour: ink, readable: true, level: "M" };
  }
  if (tool === "qr") {
    const link = table.columns.find((_, index) => filled(table, index).some((cell) => /^https?:\/\//i.test(cell)));
    const side = bound(small * 0.5, 10, 40);
    return { ...box(side, side), kind: "code", code: "qr", text: text ?? field(column ?? link ?? codeColumn(table).column), colour: ink, readable: false, level: "M" };
  }
  if (tool === "picture") {
    const [w, h] = picture ? [picture.w, picture.h] : [1, 1];
    const scale = Math.min((design.w * 0.42) / w, (design.h * 0.42) / h);
    return { ...box(w * scale, h * scale), kind: "picture", picture: picture?.id ?? "", fit: "contain", ...(column === undefined ? {} : { from: column }) };
  }
  if (tool === "line") return { ...box(design.w * 0.6, 0.5), kind: "line", colour: ink, dash: "solid" };
  return { ...box(design.w * 0.45, design.h * 0.35), kind: "box", fill: null, colour: ink, thick: 0.5, round: 0 };
}

/** Several pictures at once, spread over the label so that each of them can be seen. */
export function newPictures(pictures: readonly NonNullable<Wish["picture"]>[], { design, table }: Pick<Wish, "design" | "table">): Part[] {
  const { length } = pictures;
  const across = Math.min(length, Math.ceil(Math.sqrt((length * design.w) / design.h)));
  const [w, h] = [design.w / across, design.h / Math.ceil(length / across)];
  return pictures.map((picture, index) => {
    const at = { x: ((index % across) + 0.5) * w, y: (Math.floor(index / across) + 0.5) * h };
    const part = newPart("picture", { design, table, picture, at });
    const scale = Math.min(1, (w * 0.86) / part.w, (h * 0.86) / part.h);
    return { ...part, x: tidy(at.x - (part.w * scale) / 2), y: tidy(at.y - (part.h * scale) / 2), w: tidy(part.w * scale), h: tidy(part.h * scale) };
  });
}
