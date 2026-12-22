// The labels on the page "How it works": the same row on its way from a table to a finished label.
import { rtl, t } from "@/i18n";
import { type CodePart, type Design, mirrored, type Part, type ShapePart, type TextPart } from "@/label/design";
import { prepare, type Ready, type Values } from "@/label/draw";
import { field, numberField } from "@/label/fields";
import { sampleTable } from "@/label/sample";
import { template } from "@/label/templates";

export type Shown = { ready: Ready; values: Values };
type Box = [x: number, y: number, w: number, h: number];
const ink = "#1e1808";
const blue = "#0f5fc2";
const size = { w: 99.1, h: 57 };
const place = ([x, y, w, h]: Box) => ({ x, y, w, h });
const text = (id: string, box: Box, words: string, points: number, more: Partial<TextPart> = {}): TextPart => ({ id, kind: "text", ...place(box), text: words, font: "plain", size: points, weight: 500, colour: ink, align: "left", stand: "middle", wrap: false, ...more });
const code = (id: string, box: Box, kind: CodePart["code"], words: string, readable = true): CodePart => ({ id, kind: "code", ...place(box), code: kind, text: words, colour: ink, readable, level: "M" });
const shape = (id: string, box: Box, more: Partial<ShapePart>): ShapePart => ({ id, kind: "box", ...place(box), fill: null, colour: null, thick: 0.3, round: 0, ...more });
const rule = (id: string, box: Box): Part => ({ id, kind: "line", ...place(box), colour: ink, dash: "solid" });
const made = (parts: Part[], columns: readonly string[]): Ready => {
  const design: Design = { name: "", ...size, parts };
  return prepare(rtl() ? mirrored(design) : design, columns);
};

/** The number of the third row with a slip of the finger at its end. */
export const slip = "2000000000031";

export function guideLabels(): Record<"row" | "columns" | "codes" | "slip" | "done", Shown> {
  const { columns, rows } = sampleTable();
  const [first, , third] = rows;
  const step = 9.8;
  const row = columns.flatMap((name, index): Part[] => {
    const y = 4 + index * step;
    return [...(index ? [rule(`rule-${index}`, [5, y - 0.15, 89.1, 0.3])] : []), text(`name-${index}`, [5, y, 27, step], name, 12), text(`cell-${index}`, [33, y, 61.1, step], field(name), 15, { weight: 800 })];
  });

  // The design before it meets the table, with a part chosen as in the editor.
  const product = template("product");
  const drawn = product.parts.filter((part) => ["event", "number", "rule", "name", "jam"].includes(part.id));
  const name = drawn.find((part) => part.id === "name") ?? drawn[0];
  const frame: Box = [name.x - 0.9, name.y - 0.8, name.w + 1.8, name.h + 1.6];
  const handles = [0, 1].flatMap((right) => [0, 1].map((low) => shape(`handle-${right}${low}`, [frame[0] + right * frame[2] - 1.1, frame[1] + low * frame[3] - 1.1, 2.2, 2.2], { fill: "#ffffff", colour: blue, thick: 0.5 })));
  const columnsDesign: Design = { ...product, parts: [...drawn, shape("frame", frame, { colour: blue, thick: 0.5 }), ...handles] };

  const caption = (id: string, box: Box, words: string) => text(id, box, words, 12, { weight: 700 });
  const codes = [
    caption("qr-name", [5, 4, 40, 6], t("QR code")),
    code("qr", [5, 11.5, 40.5, 40.5], "qr", `${field(columns[0])}: ${field(columns[1])}`, false),
    caption("code-name", [54, 4, 40, 6], "Code 128"),
    code("code", [54, 11.5, 40.1, 14], "code128", `JAM-00${field(numberField)}`),
    caption("ean-name", [54, 30.5, 40, 6], "EAN-13"),
    code("ean", [54, 38, 40.1, 14], "ean13", field(columns[4])),
  ];
  const ready = prepare(product, columns);
  return {
    row: { ready: made(row, columns), values: { cells: first.cells, number: "1" } },
    columns: { ready: prepare(columnsDesign, []), values: { cells: [], number: "1" } },
    codes: { ready: made(codes, columns), values: { cells: first.cells, number: "1" } },
    slip: { ready, values: { cells: third.cells.with(4, slip), number: "3" } },
    done: { ready, values: { cells: first.cells, number: "1" } },
  };
}
