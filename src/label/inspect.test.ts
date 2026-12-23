import { describe, expect, it } from "vitest";
import { add, change, type Design, type Part, restack, resize } from "./design";
import { codeLayout, prepare } from "./draw";
import { inspect, tooPale } from "./inspect";
import { stocks } from "./stock";
import { template, templates } from "./templates";

const design = template("product");
/** A pretend typeface: every letter is half as wide as it is tall. */
const ruler = () => (text: string) => text.length / 2;

describe("checking a label", () => {
  const columns = ["Name", "Jam", "Award", "Weight", "Code"];
  const values = (code: string, name = "Rae") => ({ cells: [name, "Quince", "", "250 g", code], number: "1" });

  it("stops at a code that cannot be right", () => {
    expect(inspect(prepare(design, columns), values("2000000000015"), ruler)).toEqual([]);
    expect(inspect(prepare(design, columns), values("2000000000016"), ruler)).toEqual([expect.objectContaining({ part: "code", weight: "stop" })]);
  });

  it("lets an empty code pass only where it may be left out", () => {
    const optional = change(design, "code", (part) => ({ ...part, optional: true }) as typeof part);
    expect(inspect(prepare(design, columns), values(""), ruler)).toEqual([expect.objectContaining({ part: "code", weight: "stop" })]);
    expect(inspect(prepare(optional, columns), values(" "), ruler)).toEqual([]);
    expect(inspect(prepare(optional, columns), values("2000000000016"), ruler)).toEqual([expect.objectContaining({ part: "code", weight: "stop" })]);
  });

  it("warns about bars that are too thin and text that spills", () => {
    const thin = change(design, "code", (part) => ({ ...part, w: 20 }));
    expect(inspect(prepare(thin, columns), values("2000000000015"), ruler)).toEqual([expect.objectContaining({ part: "code", weight: "look", values: { width: 0.19, needed: 0.264 } })]);
    expect(inspect(prepare(design, columns), values("2000000000015", "x".repeat(200)), ruler)).toEqual([expect.objectContaining({ part: "name", weight: "look" })]);
  });

  it("knows which colours a scanner cannot see", () => {
    expect(["#1e1808", "#1d4f91", "#1f6f4a", "#c5321c", "#f2c36b", "#ffffff"].map((colour) => tooPale("ean13", colour))).toEqual([false, false, false, true, true, true]);
    // A phone reads red squares, but not amber ones.
    expect(["#1e1808", "#c5321c", "#f2c36b"].map((colour) => tooPale("qr", colour))).toEqual([false, false, true]);
    const red = change(design, "code", (part) => ({ ...part, colour: "#c5321c" }) as typeof part);
    expect(inspect(prepare(red, columns), values("2000000000015"), ruler)).toEqual([expect.objectContaining({ part: "code", weight: "look" })]);
  });

  it("puts the first and the last digit of a UPC beside the bars", () => {
    const { digits, module, rects, quiet } = codeLayout({ code: "ean13", text: "", level: "M", readable: true, w: 113, h: 30 }, "036000291452", ruler);
    expect(module).toBe(1);
    expect(quiet).toEqual([0, 0]);
    expect(digits.map((digit) => digit.text).join("")).toBe("036000291452");
    expect(digits.map((digit) => digit.x)).toEqual([3.5, 22.5, 29.5, 36.5, 43.5, 50.5, 62.5, 69.5, 76.5, 83.5, 90.5, 109.5]);
    expect([Math.min(...rects.map((bar) => bar.x)), Math.max(...rects.map((bar) => bar.x + bar.w))]).toEqual([9, 104]);
  });

  it("puts the digits of an EAN below their bars", () => {
    const { digits, module, rects } = codeLayout({ code: "ean13", text: "", level: "M", readable: true, w: 104, h: 30 }, "2000000000015", ruler);
    expect(module).toBe(1);
    expect(rects[0].x).toBe(9);
    expect(digits.map((digit) => digit.text).join("")).toBe("2000000000015");
    expect(digits[1].x).toBe(9 + 3 + 3.5);
    expect(digits[12].x).toBe(9 + 50 + 35 + 3.5);
  });
});

describe("what lies around a code", () => {
  const columns = ["Name", "Jam", "Award", "Weight", "Code"];
  const cells = ["Rae", "Quince", "Best in show", "250 g", "2000000000015"];
  const texts = (one: Design, only = "code") => inspect(prepare(one, columns), { cells, number: "1" }, ruler).filter((finding) => finding.part === only).map((finding) => finding.text);
  const box = (x: number, y: number, w: number, h: number, more: Partial<Part> = {}) => ({ id: "box", kind: "box", x, y, w, h, fill: "#1e1808", colour: null, thick: 0.3, round: 0, ...more }) as Part;
  const behind = (part: Part) => restack(add(design, part), new Set(["box"]), "back");
  const covered = [expect.stringContaining("Something else lies on this code")];
  const tight = [expect.stringContaining("Something is too close to this code")];
  const dark = [expect.stringContaining("too dark")];

  it("leaves the designs alone on every sheet", () => {
    for (const id of templates) {
      for (const { w, h, id: stock } of stocks) {
        const found = inspect(prepare(template(id, { w, h }), columns), { cells, number: "1" }, ruler).filter(({ text }) => /lies on|too close|too dark|sticks out|colour of its ground/.test(text));
        expect([id, stock, found]).toEqual([id, stock, []]);
      }
    }
  });

  it("notices what covers it", () => {
    expect(texts(add(design, box(20, 45, 10, 5)))).toEqual(covered);
    expect(texts(add(design, box(20, 45, 10, 5, { fill: "#ffffff" })))).toEqual(covered);
    expect(texts(add(design, { id: "box", kind: "picture", picture: "a", fit: "contain", x: 50, y: 30, w: 20, h: 20 }))).toEqual(covered);
    expect(texts(add(design, { id: "box", kind: "line", x: 0, y: 45, w: 90, h: 0.2, colour: "#1e1808", dash: "solid" }))).toEqual(covered);
    // White words over the bars, as after a slip of the hand.
    expect(texts(change(design, "weight", (part) => ({ ...part, x: 5 })))).toEqual(covered);
    // An empty box says nothing.
    expect(texts(add(design, box(20, 45, 10, 5, { fill: null })))).toEqual([]);
  });

  it("keeps the space beside it empty", () => {
    // Bars of half a millimetre, so three and a half millimetres behind them. In front of them stands their first digit.
    expect(texts(add(design, box(58, 45, 5, 5)))).toEqual(tight);
    expect(texts(add(design, box(61, 45, 2, 5)))).toEqual([]);
    expect(texts(add(design, box(2, 45, 2.5, 5)))).toEqual(tight);
    expect(texts(add(design, box(1, 45, 2.5, 5)))).toEqual([]);
    // Turned by half a circle, front and back change places.
    const turned = change(design, "code", (part) => ({ ...part, turn: 180 }) as Part);
    expect(texts(add(turned, box(1, 45, 2.5, 5)))).toEqual(tight);
    expect(texts(add(turned, box(58.2, 45, 2, 5)))).toEqual([]);
    // Above and below there is no need for it, and a light area is as good as paper.
    expect(texts(add(design, box(20, 37, 10, 2)))).toEqual([]);
    expect(texts(add(design, box(58, 45, 5, 5, { fill: "#fff6e0" })))).toEqual([]);
    expect(texts(add(design, box(58, 45, 5, 5, { fill: "#fff6e0", colour: "#1e1808" })))).toEqual(tight);
    // A QR code needs it all around.
    const qr = change(design, "code", (part) => ({ ...part, code: "qr", w: 14 }) as Part);
    expect(texts(qr)).toEqual([]);
    expect(texts(add(qr, box(5, 37.5, 14, 1)))).toEqual(tight);
  });

  it("asks for empty space at the edge of the label too", () => {
    const edge = [expect.stringContaining("too close to the edge of the label")];
    const bars = (x: number, w: number, code: Partial<Part> = {}) => texts({ ...design, parts: [{ ...(design.parts.find((part) => part.id === "code") as Part), x, w, y: 20, h: 14, readable: false, ...code } as Part] });
    // A Code 128 of 5 signs has 90 modules: 0.4 mm each here, so 4 mm on either side. Six modules of the ten may do.
    const code = { code: "code128", text: "ABCDE" } as Partial<Part>;
    expect(bars(2.4, 36, code)).toEqual([]);
    expect(bars(2.2, 36, code)).toEqual(edge);
    expect(bars(99.1 - 36 - 2.2, 36, code)).toEqual(edge);
    expect(bars(0, 99.1, code)).toEqual(edge);
    // Two modules all around a QR code: 21 modules on 21 mm.
    const qr = { code: "qr", text: "A", h: 21 } as Partial<Part>;
    expect(bars(2, 21, { ...qr, y: 2 } as Partial<Part>)).toEqual([]);
    expect(bars(20, 21, { ...qr, y: 1 } as Partial<Part>)).toEqual(edge);
    expect(bars(20, 21, { ...qr, y: 0 } as Partial<Part>)).toEqual(edge);
  });

  it("names a number that has lost its digits in a spreadsheet", () => {
    const sku = change(design, "code", (part) => ({ ...part, code: "code128", x: 20, w: 30 }) as Part);
    const found = (code: string) => inspect(prepare(sku, columns), { cells: [...cells.slice(0, 4), code], number: "1" }, ruler).map(({ text, about }) => [about, text.slice(0, 40)]);
    expect(found("4.00638E+12")).toEqual([["scan", "A spreadsheet has cut this number short."]]);
    for (const fine of ["2E12", "4.00638", "E+12"]) expect(found(fine)).toEqual([]);
  });

  it("names letters that nobody can read any more", () => {
    // Letters half as wide as they are high, on 89.1 mm: 110 of them need 89.1 / 55 = 1.62 mm, which is 4.6 points.
    const about = (name: string) => inspect(prepare(design, columns), { cells: [name, ...cells.slice(1)], number: "1" }, ruler).map((finding) => [finding.part, finding.about]);
    expect(about("x".repeat(100))).toEqual([]);
    expect(about("x".repeat(110))).toEqual([["name", "small"]]);
    expect(about("x".repeat(300))).toEqual([["name", "text"]]);
  });

  it("keeps the digits of a long code below its bars", () => {
    const text = "1234567890".repeat(3);
    const { digits } = codeLayout({ code: "code128", text: "", level: "M", readable: true, w: 40, h: 14 }, text, ruler);
    expect((text.length / 2) * digits[0].size).toBeLessThan(40);
    expect(codeLayout({ code: "code128", text: "", level: "M", readable: true, w: 40, h: 14 }, "ABC", ruler).digits[0].size).toBe(3.6);
  });

  it("puts four digits below each half of a short EAN, and a frame around the bars of a carton", () => {
    const short = codeLayout({ code: "ean13", text: "", level: "M", readable: true, w: 67, h: 20 }, "96385074", ruler);
    expect([short.module, short.quiet, short.digits.map(({ x }) => x)]).toEqual([1, [7, 7], [6.5, 13.5, 20.5, 27.5, 39.5, 46.5, 53.5, 60.5]]);
    const carton = codeLayout({ code: "itf14", text: "", level: "M", readable: false, w: 120.5, h: 40 }, "15400141288763", ruler);
    expect([carton.module, carton.rects.slice(-2)]).toEqual([1, [{ x: 0, y: 0, w: 120.5, h: 2 }, { x: 0, y: 38, w: 120.5, h: 2 }]]);
  });

  it("trusts a picture below it, and only counts what a picture shows", () => {
    const picture = (x: number, y: number, w: number, h: number): Part => ({ id: "box", kind: "picture", picture: "a", fit: "contain", x, y, w, h });
    const full = { w: 99.1, h: 57 };
    const shown = (part: Part, size: { w: number; h: number }, below = false) => {
      const drawn = below ? behind(part) : add(design, part);
      return inspect(prepare(drawn, columns), { cells, number: "1" }, ruler, () => size).filter((finding) => finding.part === "code").map((finding) => finding.text);
    };
    expect(shown(picture(0, 0, 99.1, 57), full, true)).toEqual([]);
    expect(shown(picture(0, 0, 99.1, 57), full)).toEqual(covered);
    // A tall picture in a wide frame leaves the sides of the frame empty.
    expect(shown(picture(40, 40, 54, 12), { w: 1, h: 1 })).toEqual([]);
    expect(shown(picture(40, 40, 54, 12), { w: 5, h: 1 })).toEqual(covered);
  });

  it("knows a frame around it from a line through it", () => {
    const frame = { fill: null, colour: "#1e1808", thick: 1 };
    expect(texts(add(design, box(0, 37, 62, 18, frame)))).toEqual([]);
    expect(texts(add(design, box(3, 37, 56, 18, frame)))).toEqual(tight);
    expect(texts(add(design, box(3, 45, 56, 18, frame)))).toEqual(covered);
    expect(texts(add(design, box(-24, 20, 110, 53, { ...frame, oval: true })))).toEqual([]);
    expect(texts(add(design, box(3, 37, 56, 18, { ...frame, oval: true })))).toEqual(covered);
  });

  it("minds the ground behind it", () => {
    expect(texts(behind(box(0, 35, 99, 22)))).toEqual(dark);
    expect(texts(behind(box(0, 35, 99, 22, { fill: "#f2c36b" })))).toEqual([]);
    // Red light turns a red ground white, but a phone sees it as it is.
    expect(texts(behind(box(0, 35, 99, 22, { fill: "#c5321c" })))).toEqual([]);
    const qr = change(behind(box(0, 35, 99, 22, { fill: "#c5321c" })), "code", (part) => ({ ...part, code: "qr", w: 14 }) as Part);
    expect(texts(qr)).toEqual(dark);
    // A white box between them helps, once it leaves room beside the bars.
    const white = (x: number, w: number) => restack(add(behind(box(0, 35, 99, 22)), { ...box(x, 38, w, 17, { fill: "#ffffff" }), id: "white" }), new Set(["code"]), "front");
    expect(texts(white(1, 60))).toEqual([]);
    expect(texts(white(4, 54))).toEqual(tight);
    // Half on the box and half beside it, the bars change their ground halfway.
    expect(texts(behind(box(0, 35, 30, 22, { fill: "#f2c36b" })))).toEqual(covered);
  });

  it("sees what leaves the label and what nobody can see", () => {
    expect(texts(change(design, "code", (part) => ({ ...part, x: 60 })))).toEqual(expect.arrayContaining(["This code sticks out over the edge of the label."]));
    expect(texts(change(design, "name", (part) => ({ ...part, x: -10 })), "name")).toEqual(["“{text}” sticks out over the edge of the label."]);
    // An empty box may stick out, as long as the letters in it do not.
    expect(texts(change(design, "name", (part) => ({ ...part, w: 120 })), "name")).toEqual([]);
    // White words whose red patch has gone.
    expect(texts({ ...design, parts: design.parts.filter((part) => part.id !== "patch") }, "weight")).toEqual(["“{text}” has the colour of its ground, so nobody will see it."]);
  });

  it("follows turned parts", () => {
    // Upright bars at the right edge, with a line through them and beside them.
    const upright = change(resize(design, 99.1, 57), "code", (part) => ({ ...part, x: 80, y: 4, w: 15, h: 49, turn: 90 }) as Part);
    const bare = { ...upright, parts: upright.parts.filter((part) => part.id === "code") };
    expect(texts(bare)).toEqual([]);
    expect(texts(add(bare, box(70, 20, 9, 9)))).toEqual([]);
    expect(texts(add(bare, box(70, 20, 12, 9)))).toEqual(covered);
    // Turned words are where they are read, not where their box is.
    const words = (turn: 0 | 90 | 180 | 270) => ({ ...(design.parts.find((part) => part.id === "name") as Part), id: "box", text: "HHHH", x: 40, y: 0, w: 40, h: 57, turn, size: 28.35, align: "left", stand: "top" }) as Part;
    const at = (turn: 0 | 90 | 180 | 270, code: Partial<Part>) => texts({ ...design, parts: [words(turn), { ...(design.parts.find((part) => part.id === "code") as Part), ...code } as Part] });
    // Ten millimetres high and twenty wide: at the top, at the right side, at the bottom, at the left side.
    const [above, right, below, left] = [{ x: 40, y: 0, w: 15, h: 5 }, { x: 72, y: 5, w: 7, h: 5 }, { x: 64, y: 51, w: 15, h: 5 }, { x: 41, y: 45, w: 5, h: 8 }];
    const hits = [0, 90, 180, 270].map((turn) => [above, right, below, left].map((place) => at(turn as 0 | 90 | 180 | 270, { ...place, code: "qr" } as Partial<Part>).some((text) => text.startsWith("Something"))));
    expect(hits).toEqual([
      [true, false, false, false],
      [false, true, false, false],
      [false, false, true, false],
      [false, false, false, true],
    ]);
  });
});
