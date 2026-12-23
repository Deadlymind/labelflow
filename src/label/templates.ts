// Designs to start from. The words come in the language of the page.
import { rtl, t } from "@/i18n";
import { mostlyEan } from "./codes/ean13";
import { bind, type CodePart, columnsOf, type Design, mirrored, type Part, renameIn, resize, type ShapePart, type TextPart } from "./design";
import { compile, field, missingFields, numberField } from "./fields";
import type { Paper, Stock } from "./stock";
import { stockOf } from "./stock";
import type { Table } from "./table";

const ink = "#1e1808";
const red = "#c5321c";
const white = "#ffffff";

type Box = [x: number, y: number, w: number, h: number];
const place = ([x, y, w, h]: Box) => ({ x, y, w, h });
const text = (id: string, box: Box, words: string, size: number, more: Partial<TextPart> = {}): TextPart => ({ id, kind: "text", ...place(box), text: words, font: "plain", size, weight: 500, colour: ink, align: "left", stand: "top", wrap: false, ...more });
const code = (id: string, box: Box, kind: CodePart["code"], words: string, more: Partial<CodePart> = {}): CodePart => ({ id, kind: "code", ...place(box), code: kind, text: words, colour: ink, readable: true, level: "M", ...more });
const shape = (id: string, box: Box, more: Partial<ShapePart>): ShapePart => ({ id, kind: "box", ...place(box), fill: null, colour: null, thick: 0.3, round: 0, ...more });
const rule = (id: string, box: Box, colour = ink): Part => ({ id, kind: "line", ...place(box), colour, dash: "solid" });

const column = (name: string) => field(t(name));
const number = () => t("No. {number}", { number: field(numberField) });

/** The words of the sample, or plain ones for a table of the visitor's own with this title. */
type Words = { title?: string; own?: boolean };
const event = ({ title, own }: Words) => (own ? (title ?? "") : t("The little jam fair"));

/** Every part keeps a fixed name, so that a template drawn twice is the same twice. */
const builders = {
  product: (words: Words) => ({
    name: t("Product label"),
    w: 99.1,
    h: 57,
    parts: [
      text("event", [5, 4.2, 60, 4.6], event(words), 11, { weight: 700 }),
      text("number", [66, 4.2, 28.1, 4.6], number(), 11, { weight: 700, align: "right" }),
      rule("rule", [5, 9.7, 89.1, 0.8]),
      text("name", [5, 12.8, 89.1, 13.9], column("Name"), 60, { font: "narrow", weight: 900 }),
      text("jam", [5, 31.4, 89.1, 4.4], column("Jam"), 15.5, { weight: 500 }),
      code("code", [5, 39.2, 52, 14.2], "ean13", column("Code")),
      shape("patch", [63.6, 39.2, 30.5, 13.8], { fill: red }),
      text("weight", [65.6, 39.2, 26.5, 13.8], column("Weight"), 30, { font: "narrow", weight: 900, colour: white, align: "center", stand: "middle" }),
    ],
  }),
  jar: ({ own }: Words) => ({
    name: t("Jar label"),
    w: 63.5,
    h: 72,
    parts: [
      shape("frame", [2.6, 2.6, 58.3, 66.8], { colour: ink, thick: 0.9, round: 3.4 }),
      shape("hairline", [4.4, 4.4, 54.7, 63.2], { colour: ink, thick: 0.2, round: 1.9 }),
      text("number", [9, 9, 45.5, 3.6], number(), 9, { font: "serif", weight: 500, align: "center" }),
      text("jam", [8, 15.4, 47.5, 24], column("Jam"), 25, { font: "serif", weight: 900, align: "center", stand: "middle", wrap: true }),
      rule("rule", [25.75, 43, 12, 0.9], red),
      text("name", [8, 47.4, 47.5, 8], own ? column("Name") : t("by {name}", { name: column("Name") }), 21, { font: "hand", weight: 700, align: "center", stand: "middle" }),
      text("weight", [9, 59.8, 45.5, 3.6], column("Weight"), 10, { font: "serif", weight: 700, align: "center" }),
    ],
  }),
  badge: (words: Words) => ({
    name: t("Name badge"),
    w: 93,
    h: 66.25,
    parts: [
      shape("band", [0, 0, 93, 17], { fill: red }),
      text("event", [6, 0, 55, 17], event(words), 15, { weight: 800, colour: white, stand: "middle" }),
      text("number", [62, 0, 25, 17], number(), 15, { weight: 800, colour: white, align: "right", stand: "middle" }),
      text("name", [6, 21.5, 81, 27], column("Name"), 92, { font: "narrow", weight: 900, stand: "middle" }),
      text("jam", [6, 54, 81, 6], words.own ? column("Jam") : t("Ask me about {jam}", { jam: column("Jam") }), 15, { weight: 500 }),
    ],
  }),
  certificate: (words: Words) => ({
    name: t("Certificate"),
    w: 297,
    h: 210,
    parts: [
      shape("frame", [11, 11, 275, 188], { colour: ink, thick: 2.4 }),
      shape("hairline", [15.5, 15.5, 266, 179], { colour: ink, thick: 0.5 }),
      text("event", [40, 30, 217, 8], event(words), 20, { weight: 700, align: "center" }),
      text("award", [30, 46, 237, 34], words.own ? t("Certificate") : column("Award"), 132, { font: "narrow", weight: 900, align: "center", stand: "middle" }),
      text("goes", [40, 87, 217, 8], words.own ? t("Presented to") : t("goes to"), 20, { align: "center" }),
      text("name", [30, 100, 237, 30], column("Name"), 88, { font: "hand", weight: 700, align: "center", stand: "middle", colour: red }),
      text("jam", [40, 137, 217, 8], words.own ? column("Jam") : t("for a jar of {jam}", { jam: column("Jam") }), 20, { align: "center" }),
      rule("line", [104, 176, 89, 0.5]),
      text("jury", [104, 179, 89, 5], words.own ? t("Signature") : t("The jury, still sticky"), 12, { align: "center" }),
      shape("seal", [223, 144, 40, 40], { fill: red, oval: true }),
      text("number", [227, 144, 32, 40], number(), 26, { font: "narrow", weight: 900, colour: white, align: "center", stand: "middle" }),
    ],
  }),
  price: () => ({
    name: t("Price tag"),
    w: 38.1,
    h: 21.2,
    parts: [
      text("jam", [2.5, 2.4, 33.1, 3.8], column("Jam"), 16, { font: "narrow", weight: 800 }),
      code("code", [2.5, 7.6, 33.1, 11.6], "ean13", column("Code")),
    ],
  }),
  inventory: () => ({
    name: t("Inventory tag"),
    w: 63.5,
    h: 33.9,
    parts: [
      code("code", [3.5, 3.5, 26.9, 26.9], "qr", column("Code"), { readable: false }),
      text("number", [34, 4, 26, 10], number(), 42, { font: "narrow", weight: 900 }),
      rule("rule", [34, 17, 26, 0.6]),
      text("name", [34, 19.6, 26, 3.4], column("Name"), 9, { weight: 700 }),
      text("digits", [34, 26.6, 26, 3], column("Code"), 8.5, { font: "mono" }),
    ],
  }),
  plain: () => ({
    name: t("Three lines"),
    w: 63.5,
    h: 38.1,
    parts: [
      text("name", [4.5, 7, 54.5, 6], column("Name"), 17, { weight: 800 }),
      text("jam", [4.5, 16, 54.5, 9.6], column("Jam"), 11, { wrap: true }),
      text("award", [4.5, 28, 54.5, 4], column("Award"), 11),
    ],
  }),
  empty: () => ({ name: t("Empty label"), w: 99.1, h: 57, parts: [] }),
} satisfies Record<string, (words: Words) => Design>;

export type TemplateId = keyof typeof builders;
export const templates = Object.keys(builders) as TemplateId[];
export const isTemplate = (id: unknown): id is TemplateId => typeof id === "string" && Object.hasOwn(builders, id);

/** The sheet each design was drawn for. */
const home: Record<TemplateId, Record<Paper, string>> = {
  product: { a4: "a4-10", letter: "us-10" },
  jar: { a4: "a4-12", letter: "us-6" },
  badge: { a4: "a4-badges", letter: "us-badges" },
  certificate: { a4: "a4-whole", letter: "us-whole" },
  price: { a4: "a4-65", letter: "us-30" },
  inventory: { a4: "a4-24", letter: "us-14" },
  plain: { a4: "a4-21", letter: "us-30" },
  empty: { a4: "a4-10", letter: "us-10" },
};
export const stockFor = (id: TemplateId, paper: Paper): Stock => stockOf(home[id][paper]);

/** A template on a label of the given size, mirrored for languages written from right to left. */
export function template(id: TemplateId, size?: { w: number; h: number }, words: Words = {}): Design {
  const drawn: Design = builders[id](words);
  const design = rtl() ? mirrored(drawn) : drawn;
  return size ? resize(design, size.w, size.h) : design;
}

/** "Guest_list 2026.csv" reads "Guest list 2026" on a label. */
export const titleFrom = (name: string): string => name.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_\s]+/g, " ").trim();

/** "€ 1.20", "250 g" or "12", but no article or telephone number. */
const amount = /^[^\p{L}\d]{0,3}\d[\d.,'\s]{0,7}[^\d]{0,4}$/u;
/** A template for somebody's own table: its columns are found, and what the table cannot fill is left out. */
export function templateFor(id: TemplateId, size: { w: number; h: number }, table: Pick<Table, "name" | "columns" | "rows">): Design {
  const sample = table.rows.slice(0, 60).map((row) => row.cells);
  let drawn = template(id, size, { own: true, title: titleFrom(table.name) });
  // Prices, weights and amounts look best where the sample has its weight.
  const [weight, amounts] = [t("Weight"), table.columns.filter((name, index) => {
      const filled = sample.map((cells) => cells[index]?.trim() ?? "").filter(Boolean);
      // The short EANs of small packs have no more digits than an amount can have.
      return !columnsOf(drawn).includes(name) && filled.length > 0 && filled.every((cell) => amount.test(cell)) && !mostlyEan(filled);
    })];
  if (amounts.length && !table.columns.includes(weight)) drawn = renameIn(drawn, weight, amounts[0]);
  const { design } = bind(drawn, table.columns, sample);
  const parts = design.parts.flatMap((part): Part[] => {
    if (part.kind !== "text" && part.kind !== "code") return [part];
    if (!part.text.trim() || missingFields(part.text, table.columns).length) return [];
    if (part.kind === "code" && part.code === "ean13") {
      // Article numbers of a house's own rarely are EANs. Code 128 takes them as they are.
      const fill = compile(part.text, table.columns);
      const texts = sample.map((cells) => fill(cells, "1")).filter((one) => one.trim());
      if (texts.length && !mostlyEan(texts)) return [{ ...part, code: "code128" }];
    }
    return [part];
  });
  // A patch of colour whose text has gone goes with it.
  const within = (inner: Part, outer: Part) => inner !== outer && inner.x >= outer.x - 0.1 && inner.y >= outer.y - 0.1 && inner.x + inner.w <= outer.x + outer.w + 0.1 && inner.y + inner.h <= outer.y + outer.h + 0.1;
  const kept = new Set(parts.map((part) => part.id));
  return {
    ...design,
    parts: parts.filter((part) => part.kind !== "box" || !part.fill || !design.parts.some((one) => !kept.has(one.id) && within(one, part)) || parts.some((one) => within(one, part))),
  };
}
