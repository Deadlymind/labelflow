import { describe, expect, it } from "vitest";
import { correctionFrom, plausible, targetFor } from "./calibrate";
import { bind, change, columnsOf, type Design, duplicate, line, mirrored, readDesign, renameIn, resize, restack, spread } from "./design";
import { codeLayout, inspect, prepare, strangers, tooPale } from "./draw";
import { moveBox, sizeBox } from "./snap";
import { stockFor, template, templateFor, templates, titleFrom } from "./templates";

const design = template("product");
const at = (one: Design, id: string) => one.parts.find((part) => part.id === id);
/** A pretend typeface: every letter is half as wide as it is tall. */
const ruler = () => (text: string) => text.length / 2;

describe("templates", () => {
  it("stay inside their label, on A4 and on US Letter", () => {
    for (const id of templates) {
      for (const paper of ["a4", "letter"] as const) {
        const { w, h } = stockFor(id, paper);
        const fitted = template(id, { w, h });
        expect([id, fitted.w, fitted.h]).toEqual([id, w, h]);
        for (const part of fitted.parts) {
          expect([id, part.id, part.x >= -0.01, part.y >= -0.01, part.x + part.w <= w + 0.01, part.y + part.h <= h + 0.01]).toEqual([id, part.id, true, true, true, true]);
        }
      }
    }
  });

  it("ask only for columns of the sample", () => {
    for (const id of templates) expect(strangers(template(id), ["Name", "Jam", "Award", "Weight", "Code"])).toEqual([]);
  });

  it("fit themselves to somebody else's table", () => {
    const rows = (...lines: string[][]) => lines.map((cells, index) => ({ id: index + 1, cells }));
    const size = { w: 99.1, h: 57 };
    const guests = templateFor("product", size, { name: "Spring_fair.xlsx", columns: ["Name", "City"], rows: rows(["Rae", "Oslo"], ["Dia", "Lima"]) });
    // No codes and no third column: the bars, the weight and the red patch behind it are gone.
    expect(guests.parts.map((part) => part.id)).toEqual(["event", "number", "rule", "name", "jam"]);
    expect(at(guests, "event")).toMatchObject({ text: "Spring fair" });
    expect(at(guests, "jam")).toMatchObject({ text: "{City}" });
    const shop = templateFor("product", size, { name: "", columns: ["Article", "SKU", "Price"], rows: rows(["Pencil", "P-100", "1.20"], ["Rubber", "R-200", "0.80"]) });
    expect(at(shop, "event")).toBeUndefined();
    expect(at(shop, "code")).toMatchObject({ code: "code128", text: "{SKU}" });
    expect(at(shop, "weight")).toMatchObject({ text: "{Price}" });
    expect(at(templateFor("price", size, { name: "", columns: ["EAN", "Item"], rows: rows(["4006381333931", "Pencil"]) }), "code")).toMatchObject({ code: "ean13", text: "{EAN}" });
    expect(at(templateFor("inventory", size, { name: "", columns: ["Room"], rows: rows(["Kitchen"]) }), "code")).toMatchObject({ code: "qr", text: "{Room}" });
    // Nothing of the jam fair is left on anybody's certificate.
    const certificate = templateFor("certificate", { w: 297, h: 210 }, { name: "Course 7.csv", columns: ["Name", "Course"], rows: rows(["Rae", "First aid"]) });
    expect(JSON.stringify(certificate.parts)).not.toMatch(/jam fair|sticky|jar/i);
    expect(at(certificate, "award")).toMatchObject({ text: "Certificate" });
    expect(titleFrom("Guest_list 2026.csv")).toBe("Guest list 2026");
  });

  it("come back unchanged after a trip through a file", () => {
    for (const id of templates) {
      const read = readDesign(JSON.parse(JSON.stringify(template(id))));
      expect(read?.parts.map(({ id: _, turn: __, ...part }) => part)).toEqual(template(id).parts.map(({ id: _, ...part }) => (part.kind === "box" ? { oval: false, ...part } : part)));
    }
  });
});

describe("designs", () => {
  it("scale evenly and keep bands at the edges", () => {
    const badge = resize(template("badge"), 120, 66.25);
    expect(at(badge, "band")).toMatchObject({ x: 0, y: 0, w: 120 });
    const small = resize(design, design.w / 2, design.h / 2);
    expect(at(small, "code")).toMatchObject({ w: 26, h: 7.1 });
    expect(at(small, "name")).toMatchObject({ size: 30 });
  });

  it("keep one margin for everything on a wider label", () => {
    const wide = resize(design, 101.6, 50.8);
    const left = (id: string) => Number(at(wide, id)?.x.toFixed(2));
    const right = (id: string) => Number(((at(wide, id)?.x ?? 0) + (at(wide, id)?.w ?? 0)).toFixed(2));
    expect(["event", "rule", "name", "jam", "code"].map(left)).toEqual([4.46, 4.46, 4.46, 4.46, 4.46]);
    expect(["number", "rule", "name", "jam", "patch"].map(right)).toEqual([97.14, 97.14, 97.14, 97.14, 97.14]);
    // The words beside a QR code stay beside it, and get the room that is free.
    const tag = resize(template("inventory"), 101.6, 33.9);
    expect([at(tag, "number")?.x, at(tag, "rule")?.x, at(tag, "name")?.x]).toEqual([34, 34, 34]);
    expect(at(tag, "rule")?.w).toBeCloseTo(101.6 - 34 - 3.5, 5);
    // What stands in the middle stays in the middle.
    const jar = resize(template("jar"), 120, 72);
    for (const part of jar.parts) expect(part.x + part.w / 2).toBeCloseTo(60, 5);
  });

  it("share out the height of a taller label and leave words on their band", () => {
    const badge = resize(template("badge"), 93, 120);
    expect(at(badge, "band")).toMatchObject({ y: 0, h: 17 });
    expect(at(badge, "event")).toMatchObject({ y: 0, h: 17 });
    const tall = resize(design, 99.1, 99.1);
    const order = ["event", "rule", "name", "jam", "code"].map((id) => at(tall, id)?.y ?? 0);
    expect(order).toEqual(order.toSorted((a, b) => a - b));
    expect(at(tall, "number")?.y).toBe(at(tall, "event")?.y);
    expect(at(tall, "patch")?.y).toBe(at(tall, "code")?.y);
    expect((at(tall, "code")?.y ?? 0) + 14.2).toBeLessThan(99.1 - 3.5);
    const certificate = resize(template("certificate"), 210, 297);
    expect(at(certificate, "frame")).toMatchObject({ x: expect.closeTo(7.78, 1), y: expect.closeTo(7.78, 1), h: expect.closeTo(297 - 2 * 7.78, 1) });
  });

  it("swap sides for right-to-left languages, and back again", () => {
    expect(at(mirrored(design), "event")).toMatchObject({ align: "right", x: expect.closeTo(34.1, 5) });
    const back = mirrored(mirrored(design));
    back.parts.forEach((part, index) => {
      expect(part.x).toBeCloseTo(design.parts[index].x, 6);
    });
  });

  it("move parts through the layers", () => {
    const order = (one: Design) => one.parts.slice(-3).map((part) => part.id);
    expect(order(design)).toEqual(["code", "patch", "weight"]);
    expect(order(restack(design, new Set(["code"]), "forward"))).toEqual(["patch", "code", "weight"]);
    expect(order(restack(design, new Set(["code"]), "front"))).toEqual(["patch", "weight", "code"]);
    expect(restack(design, new Set(["weight"]), "back").parts[0].id).toBe("weight");
    expect(order(restack(design, new Set(["patch", "weight"]), "backward"))).toEqual(["patch", "weight", "code"]);
  });

  it("line up one part with the label and several with each other", () => {
    expect(at(line(design, new Set(["code"]), "centre"), "code")?.x).toBeCloseTo((99.1 - 52) / 2, 5);
    const both = line(design, new Set(["code", "patch"]), "bottom");
    expect(at(both, "patch")?.y).toBeCloseTo(39.6, 5);
  });

  it("gives three parts the same gaps", () => {
    const box = (id: string, x: number, w: number) => ({ id, kind: "box", x, y: 0, w, h: 5, fill: null, colour: null, thick: 0, round: 0 }) as const;
    const three: Design = { name: "", w: 100, h: 50, parts: [box("c", 60, 20), box("a", 0, 10), box("b", 11, 30)] };
    const even = spread(three, new Set(["a", "b", "c"]), "x");
    expect(["a", "b", "c"].map((id) => at(even, id)?.x)).toEqual([0, 20, 60]);
    expect(spread(three, new Set(["a", "b"]), "x")).toBe(three);
  });

  it("copy parts with names of their own", () => {
    const { design: next, ids } = duplicate(design, new Set(["code", "patch"]));
    expect(next.parts).toHaveLength(design.parts.length + 2);
    expect(new Set(next.parts.map((part) => part.id)).size).toBe(next.parts.length);
    expect(ids).toHaveLength(2);
  });

  it("follow a renamed column and bind to a new table", () => {
    expect(columnsOf(renameIn(design, "name", "Guest"))).toContain("Guest");
    const { design: bound, moved } = bind(design, ["SKU", "Product", "Size", "Price"], [["4006381333931", "Pencil", "HB", "1.20"]]);
    expect(moved).toEqual([
      { from: "Code", to: "SKU" },
      { from: "Name", to: "Product" },
      { from: "Jam", to: "Size" },
      { from: "Weight", to: "Price" },
    ]);
    expect(columnsOf(bound)).toEqual(["Product", "Size", "SKU", "Price"]);
    expect(bind(design, ["Name", "Jam", "Weight", "Code"], []).moved).toEqual([]);
  });

  it("refuse a file that is something else and mend odd values", () => {
    expect(readDesign({ hello: 1 })).toBeUndefined();
    expect(readDesign({ w: 50, h: 30, parts: [{ kind: "text", text: 5, size: 9999, colour: "red" }, { kind: "rocket" }, null] })?.parts).toEqual([expect.objectContaining({ kind: "text", text: "", size: 400, colour: "#1e1808" })]);
  });
});

describe("checking a label", () => {
  const columns = ["Name", "Jam", "Award", "Weight", "Code"];
  const values = (code: string, name = "Rae") => ({ cells: [name, "Quince", "", "250 g", code], number: "1" });

  it("stops at a code that cannot be right", () => {
    expect(inspect(prepare(design, columns), values("2000000000015"), ruler)).toEqual([]);
    expect(inspect(prepare(design, columns), values("2000000000016"), ruler)).toEqual([expect.objectContaining({ part: "code", weight: "stop" })]);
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

  it("puts the digits of an EAN below their bars", () => {
    const { digits, module, rects } = codeLayout({ code: "ean13", text: "", level: "M", readable: true, w: 104, h: 30 }, "2000000000015");
    expect(module).toBe(1);
    expect(rects[0].x).toBe(9);
    expect(digits.map((digit) => digit.text).join("")).toBe("2000000000015");
    expect(digits[1].x).toBe(9 + 3 + 3.5);
    expect(digits[12].x).toBe(9 + 50 + 35 + 3.5);
  });
});

describe("dragging", () => {
  const label = { w: 100, h: 50 };
  const box = { x: 10, y: 10, w: 20, h: 10 };
  const scene = { label, others: [{ x: 60, y: 30, w: 10, h: 10 }], reach: 1 };

  it("sticks to edges and middles and shows why", () => {
    const { dx, dy, guides } = moveBox(box, 29.4, 5.2, scene);
    expect([box.x + dx, box.y + dy]).toEqual([40, 15]);
    expect(guides.map((guide) => [guide.axis, guide.at])).toEqual([
      ["x", 50],
      ["y", 25],
    ]);
    expect(moveBox(box, 30.6, 0, { ...scene, free: true })).toEqual({ dx: 30.6, dy: 0, guides: [] });
  });

  it("rounds to half millimetres where nothing is near", () => {
    const { dx, guides } = moveBox(box, 3.2, 0, { ...scene, others: [] });
    expect(box.x + dx).toBe(13);
    expect(guides).toEqual([]);
  });

  it("keeps the opposite corner still and the proportions when asked", () => {
    expect(sizeBox(box, "nw", -4, -4, { ...scene, free: true }).box).toEqual({ x: 6, y: 6, w: 24, h: 14 });
    expect(sizeBox(box, "se", 20, 0, { ...scene, free: true }, true).box).toEqual({ x: 10, y: 10, w: 40, h: 20 });
    expect(sizeBox(box, "e", -100, 0, { ...scene, free: true }).box.w).toBe(1);
  });
});

describe("calibration", () => {
  const target = targetFor({ w: 210, h: 297 });

  it("undoes what the printer does", () => {
    // A printer that moves everything 1.5 mm to the right and shrinks it by 1 %.
    const printed = (place: number) => 1.5 + 0.99 * place;
    const { sx, dx } = correctionFrom({ ...target, left: printed(20), across: 99 }, target);
    for (const place of [0, 7.25, 105, 203]) expect(printed(place * sx + dx)).toBeCloseTo(place, 6);
  });

  it("changes nothing for a straight printer and spots typing mistakes", () => {
    expect(correctionFrom(target, target)).toEqual({ sx: 1, sy: 1, dx: 0, dy: 0 });
    expect(plausible(target, target)).toBe(true);
    expect(plausible({ ...target, across: 10 }, target)).toBe(false);
  });

  it("fits its cross on the smallest roll", () => {
    const small = targetFor({ w: 57, h: 32 });
    expect(small).toEqual({ left: 5, top: 5, across: 40, down: 20 });
  });
});
