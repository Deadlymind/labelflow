// Designs to start from. The words come in the language of the page.
import { rtl, t } from "@/i18n";
import { type CodePart, type Design, mirrored, type Part, resize, type ShapePart, type TextPart } from "./design";
import { field, numberField } from "./fields";
import type { Paper, Stock } from "./stock";
import { stockOf } from "./stock";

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

/** Every part keeps a fixed name, so that a template drawn twice is the same twice. */
const builders = {
  product: () => ({
    name: t("Product label"),
    w: 99.1,
    h: 57,
    parts: [
      text("event", [5, 4.2, 60, 4.6], t("The little jam fair"), 11, { weight: 700 }),
      text("number", [66, 4.2, 28.1, 4.6], number(), 11, { weight: 700, align: "right" }),
      rule("rule", [5, 9.7, 89.1, 0.8]),
      text("name", [5, 13, 89.1, 14.6], column("Name"), 63, { font: "narrow", weight: 900 }),
      text("jam", [5, 30.6, 89.1, 4.4], column("Jam"), 15.5, { weight: 500 }),
      code("code", [5, 38.4, 52, 14.6], "ean13", column("Code")),
      shape("patch", [63.6, 38.4, 30.5, 14.2], { fill: red }),
      text("weight", [65.6, 38.4, 26.5, 14.2], column("Weight"), 38, { font: "narrow", weight: 900, colour: white, align: "center", stand: "middle" }),
    ],
  }),
  jar: () => ({
    name: t("Jar label"),
    w: 63.5,
    h: 72,
    parts: [
      shape("frame", [2.6, 2.6, 58.3, 66.8], { colour: ink, thick: 0.9, round: 3.4 }),
      shape("hairline", [4.4, 4.4, 54.7, 63.2], { colour: ink, thick: 0.2, round: 1.9 }),
      text("number", [9, 9, 45.5, 3.6], number(), 9, { font: "serif", weight: 500, align: "center" }),
      text("jam", [8, 15.4, 47.5, 24], column("Jam"), 25, { font: "serif", weight: 900, align: "center", stand: "middle", wrap: true }),
      rule("rule", [25.75, 43, 12, 0.9], red),
      text("name", [8, 47.4, 47.5, 8], t("by {name}", { name: column("Name") }), 21, { font: "hand", weight: 700, align: "center", stand: "middle" }),
      text("weight", [9, 59.8, 45.5, 3.6], column("Weight"), 10, { font: "serif", weight: 700, align: "center" }),
    ],
  }),
  badge: () => ({
    name: t("Name badge"),
    w: 93,
    h: 66.25,
    parts: [
      shape("band", [0, 0, 93, 17], { fill: red }),
      text("event", [6, 0, 55, 17], t("The little jam fair"), 15, { weight: 800, colour: white, stand: "middle" }),
      text("number", [62, 0, 25, 17], number(), 15, { weight: 800, colour: white, align: "right", stand: "middle" }),
      text("name", [6, 21.5, 81, 27], column("Name"), 92, { font: "narrow", weight: 900, stand: "middle" }),
      text("jam", [6, 54, 81, 6], t("Ask me about {jam}", { jam: column("Jam") }), 15, { weight: 500 }),
    ],
  }),
  certificate: () => ({
    name: t("Certificate"),
    w: 297,
    h: 210,
    parts: [
      shape("frame", [11, 11, 275, 188], { colour: ink, thick: 2.4 }),
      shape("hairline", [15.5, 15.5, 266, 179], { colour: ink, thick: 0.5 }),
      text("event", [40, 30, 217, 8], t("The little jam fair"), 20, { weight: 700, align: "center" }),
      text("award", [30, 46, 237, 34], column("Award"), 132, { font: "narrow", weight: 900, align: "center", stand: "middle" }),
      text("goes", [40, 87, 217, 8], t("goes to"), 20, { align: "center" }),
      text("name", [30, 100, 237, 30], column("Name"), 88, { font: "hand", weight: 700, align: "center", stand: "middle", colour: red }),
      text("jam", [40, 137, 217, 8], t("for a jar of {jam}", { jam: column("Jam") }), 20, { align: "center" }),
      rule("line", [36, 176, 74, 0.5]),
      text("jury", [36, 179, 74, 5], t("The jury, still sticky"), 12, {}),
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
} satisfies Record<string, () => Design>;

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
export function template(id: TemplateId, size?: { w: number; h: number }): Design {
  const drawn: Design = builders[id]();
  const design = rtl() ? mirrored(drawn) : drawn;
  return size ? resize(design, size.w, size.h) : design;
}
