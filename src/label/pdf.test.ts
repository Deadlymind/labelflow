import { describe, expect, it } from "vitest";
import { type Design } from "./design";
import { drawLabel, prepare } from "./draw";
import { packInk } from "./fax";
import { figure, PdfFile, pdfPen } from "./pdf";

const text = async (blob: Blob) => new TextDecoder("latin1").decode(await blob.arrayBuffer());
const inflate = async (bytes: Uint8Array<ArrayBuffer>) => new TextDecoder().decode(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer());

/** The instructions of every page, unpacked. */
async function pagesOf(blob: Blob): Promise<string[]> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const whole = new TextDecoder("latin1").decode(bytes);
  const pages: string[] = [];
  for (const [, id] of whole.matchAll(/\/Contents (\d+) 0 R/g)) {
    const at = whole.indexOf(`\n${id} 0 obj`);
    const length = Number(/\/Length (\d+)/.exec(whole.slice(at))?.[1]);
    const start = whole.indexOf("stream\n", at) + 7;
    pages.push(await inflate(bytes.slice(start, start + length)));
  }
  return pages;
}

const none = { text: () => undefined, picture: () => undefined };

describe("the PDF file", () => {
  it("has a table of contents that points at every object", async () => {
    const file = new PdfFile();
    const mask = file.mask(8, 1, packInk(Int32Array.from([-1, 0, -1, 0, -1, 0, -1, 0]), 8, 1));
    await file.page(210, 297, "0 g 0 0 1 1 re f\n", new Map([["T1", mask]]));
    await file.page(210, 297, "", new Map());
    const whole = await text(file.finish({ title: "Größe 漢字", language: "de", now: new Date("2026-05-04T03:02:01Z") }));
    expect(whole.startsWith("%PDF-1.7")).toBe(true);
    expect(whole).toContain("/Count 2");
    expect(whole).toContain("/PrintScaling /None");
    expect(whole).toContain("/Lang (de)");
    expect(whole).toContain("/Title <FEFF0047007200F600DF006500206F225B57>");
    expect(whole).toContain("(D:20260504030201Z)");
    const start = Number(/startxref\n(\d+)/.exec(whole)?.[1]);
    expect(whole.slice(start, start + 4)).toBe("xref");
    const offsets = [...whole.slice(start).matchAll(/^(\d{10}) 00000 n $/gm)].map(([, offset]) => Number(offset));
    expect(offsets.length).toBeGreaterThan(5);
    offsets.forEach((offset, index) => {
      expect(whole.slice(offset, offset + `${index + 1} 0 obj`.length)).toBe(`${index + 1} 0 obj`);
    });
  });

  it("measures pages in points and draws in millimetres from the upper left", async () => {
    const file = new PdfFile();
    await file.page(210, 297, "", new Map());
    const blob = file.finish({ title: "", language: "en" });
    expect(await text(blob)).toContain("/MediaBox [0 0 595.2756 841.8898]");
    expect((await pagesOf(blob))[0]).toContain("2.8346 0 0 -2.8346 0 841.8898 cm");
  });

  it("writes short numbers", () => {
    expect([1, 0.5, -0.00001, 1 / 3, 100].map(figure)).toEqual(["1", "0.5", "0", "0.3333", "100"]);
  });
});

describe("the PDF pen", () => {
  const design: Design = {
    name: "",
    w: 60,
    h: 30,
    parts: [
      { id: "a", kind: "box", x: 0, y: 0, w: 60, h: 30, fill: "#c5321c", colour: "#1e1808", thick: 1, round: 0 },
      { id: "b", kind: "code", x: 5, y: 5, w: 47.5, h: 10, code: "ean13", text: "{Code}", colour: "#000000", readable: false, level: "M" },
      { id: "c", kind: "line", x: 5, y: 20, w: 50, h: 0.5, colour: "#000000", dash: "dashed" },
      { id: "d", kind: "code", x: 5, y: 5, w: 10, h: 47.5, turn: 90, code: "ean13", text: "{Code}", colour: "#000000", readable: false, level: "M" },
    ],
  };
  const drawn = (code: string) => {
    const { pen, content } = pdfPen(none);
    drawLabel(pen, prepare(design, ["Code"]), { cells: [code], number: "1" }, () => () => 0);
    return content();
  };

  it("keeps bars, boxes and lines as shapes", () => {
    const content = drawn("5901234123457");
    // Thirty bars, twice, each with a width of 0.5, 1, 1.5 or 2 mm.
    expect(content.match(/ (0\.5|1|1\.5|2) (10) re/g)).toHaveLength(60);
    expect(content).toContain("0.5 0.5 59 29 re");
    expect(content).toContain("[2 1.5] 0 d");
    expect(content).not.toContain("Do");
  });

  it("cuts off what hangs over the edge, so that it is not printed on the next label", () => {
    const content = drawn("5901234123457");
    expect(content.startsWith("q 0 0 60 30 re W n\n")).toBe(true);
    expect(content.endsWith("Q\n")).toBe(true);
    expect(content.match(/^q |\nq /g)?.length).toBe(content.match(/\bQ\b/g)?.length);
  });

  it("turns a part by a quarter around its own corner", () => {
    expect(drawn("5901234123457")).toContain("q 0 1 -1 0 15 5 cm");
  });

  it("crosses out a code that cannot be right instead of printing it", () => {
    const content = drawn("5901234123450");
    expect(content.match(/ re/g)).toHaveLength(4);
    expect(content).toContain("0.7725 0.1961 0.1098 RG");
  });

  it("puts pictures and letters where they belong", () => {
    const { pen, content } = pdfPen({ text: () => ({ name: "T1", x: 1, y: 2, w: 3, h: 4 }), picture: () => ({ name: "P1", w: 200, h: 100 }) });
    pen.text("x", 0, 0, 1, { font: "plain", weight: 400, colour: "#808080", align: "left", leftwards: false });
    pen.picture("p", { x: 0, y: 0, w: 10, h: 10 }, "contain");
    pen.picture("p", { x: 0, y: 0, w: 10, h: 10 }, "cover");
    expect(content()).toContain("0.502 g\nq 3 0 0 -4 1 6 cm /T1 Do Q");
    expect(content()).toContain("W n 10 0 0 -5 0 7.5 cm /P1 Do Q");
    expect(content()).toContain("W n 20 0 0 -10 -5 10 cm /P1 Do Q");
  });
});
