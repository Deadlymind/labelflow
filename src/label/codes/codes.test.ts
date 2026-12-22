import { describe, expect, it } from "vitest";
import { code128, patterns, problemOf128, symbolsOf } from "./code128";
import { checkDigit, ean13, modulesOf, readEan13, mend } from "./ean13";
import { encode, problemOf } from "./index";
import { correctionOf, type Grid, levels, qr, runsOf } from "./qr";

const picture = ({ size, cells }: Grid) => Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => (cells[y * size + x] ? "#" : ".")).join(""));

describe("Code 128", () => {
  it("has 107 different patterns of eleven modules, and a longer stop", () => {
    expect(patterns).toHaveLength(107);
    expect(new Set(patterns).size).toBe(107);
    const widths = patterns.map((pattern) => [...pattern].reduce((sum, digit) => sum + Number(digit), 0));
    expect(widths.slice(0, 106).every((width) => width === 11)).toBe(true);
    expect(widths[106]).toBe(13);
  });

  it("writes the example that everybody checks against", () => {
    // Start B, W i k i p e d i a, check symbol 88, stop.
    expect(symbolsOf("Wikipedia")).toEqual([104, 55, 73, 75, 73, 80, 69, 68, 73, 65, 88, 106]);
  });

  it("packs pairs of digits and goes back to letters when that is shorter", () => {
    expect(symbolsOf("1234567890")).toEqual([105, 12, 34, 56, 78, 90, 85, 106]);
    expect(symbolsOf("x12345678y").slice(0, 8)).toEqual([104, 88, 99, 12, 34, 56, 78, 100]);
  });

  it("is as wide as its symbols, with ten empty modules on both sides", () => {
    const code = code128("AB-1204");
    expect(code.width).toBe((symbolsOf("AB-1204").length - 1) * 11 + 13);
    expect(code.quiet).toEqual([10, 10]);
    expect(code.bars[0]).toMatchObject({ at: 0 });
  });

  it("says what is wrong with a text", () => {
    expect(problemOf128("")).toBeDefined();
    expect(problemOf128("Größe")?.values).toEqual({ sign: "ö" });
    expect(problemOf128("x".repeat(81))).toBeDefined();
    expect(problemOf128("LOT 7/12")).toBeUndefined();
  });
});

describe("EAN-13 and UPC", () => {
  it("computes the check digit", () => {
    expect(checkDigit("590123412345")).toBe(7);
    expect(checkDigit("400638133393")).toBe(1);
  });

  it("draws the published pattern of 5901234123457", () => {
    expect(modulesOf("5901234123457")).toBe("10100010110100111011001100100110111101001110101010110011011011001000010101110010011101000100101");
    const code = ean13("5901234123457");
    expect(code.width).toBe(95);
    expect(code.bars).toHaveLength(30);
    expect(code.bars.filter((bar) => bar.long)).toHaveLength(6);
  });

  it("draws a UPC with long bars for its first and last digit", () => {
    // 0 36000 29145 2, put together from the table in the standard: guard, six digits, centre, six digits, guard.
    const left = ["0001101", "0111101", "0101111", "0001101", "0001101", "0001101"];
    const right = ["1101100", "1110100", "1100110", "1011100", "1001110", "1101100"];
    expect(modulesOf("036000291452")).toBe(`101${left.join("")}01010${right.join("")}101`);
    expect(modulesOf("036000291452")).toBe(modulesOf("0036000291452"));
    expect(ean13("036000291452").bars.filter((bar) => bar.long)).toHaveLength(10);
  });

  it("refuses a number whose last digit does not fit", () => {
    expect(readEan13("400-6381 333931")).toEqual({ digits: "4006381333931" });
    expect(readEan13("4006381333930")).toMatchObject({ problem: { values: { digit: 1 } } });
    expect(readEan13("12345")).toMatchObject({ problem: { values: { count: 5 } } });
    expect(readEan13("40063813339AB")).toHaveProperty("problem");
  });

  it("takes twelve digits as a UPC and never guesses", () => {
    expect(readEan13("0 36000 29145 2")).toEqual({ digits: "036000291452" });
    // An EAN without its check digit, or a UPC with a wrong one: both ways out are named.
    expect(readEan13("400638133393")).toMatchObject({ problem: { values: { last: 0, digit: 1 } } });
  });

  it("puts a column of numbers right", () => {
    expect(mend(["4006381333930", "400 6381 33393-0", "4006381333931", "JAR-0003", ""])).toEqual(["4006381333931", "4006381333931", undefined, undefined, undefined]);
    // UPCs, one of them with a slip of the finger, and one that has lost its zero in a spreadsheet.
    expect(mend(["036000291452", "012345678905", "036000291453", "36000291452"])).toEqual([undefined, undefined, "036000291452", "036000291452"]);
    // Numbers without check digits. The third fits as a UPC by accident and is completed like the others.
    expect(mend(["200000000001", "200000000002", "200000000004"])).toEqual(["2000000000015", "2000000000022", "2000000000046"]);
    expect(mend(["400638133393"])).toEqual(["4006381333931"]);
  });
});

describe("QR", () => {
  it("computes the correction bytes of the example in the standard", () => {
    const data = Uint8Array.from([0x10, 0x20, 0x0c, 0x56, 0x61, 0x80, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11]);
    expect([...correctionOf(data, 10)]).toEqual([0xa5, 0x24, 0xd4, 0xc1, 0xed, 0x36, 0xc7, 0x87, 0x2c, 0x55]);
  });

  it("draws the same squares as another encoder", () => {
    // HELLO WORLD at level Q with mask 6, as drawn by the npm package qrcode 1.5.
    expect(picture(qr("HELLO WORLD", "Q", { mask: 6, exact: true }))).toEqual([
      "#######....#..#######",
      "#.....#.##..#.#.....#",
      "#.###.#..#.##.#.###.#",
      "#.###.#.#####.#.###.#",
      "#.###.#.##.#..#.###.#",
      "#.....#..#..#.#.....#",
      "#######.#.#.#.#######",
      "........##.##........",
      ".#.####.##..###.##.#.",
      "#.####.#....####.###.",
      "..#.#.##...#..##.....",
      "#.##.#...#.##...##...",
      "##.########.###.#####",
      "........#...#..#.#...",
      "#######..##..##..####",
      "#.....#.#.#..#..#.###",
      "#.###.#.##.#..#...###",
      "#.###.#.#.###...#.#..",
      "#.###.#..#....#....##",
      "#.....#.###..###..##.",
      "#######..#.#.......#.",
    ]);
  });

  it("chooses the densest way of writing and the smallest size", () => {
    expect(qr("0".repeat(41), "L", { exact: true }).size).toBe(21);
    expect(qr("0".repeat(42), "L", { exact: true }).size).toBe(25);
    expect(qr("A".repeat(25), "L", { exact: true }).size).toBe(21);
    expect(qr("a".repeat(17), "L", { exact: true }).size).toBe(21);
    expect(qr("a".repeat(18), "L", { exact: true }).size).toBe(25);
  });

  it("raises the correction level when the size does not change", () => {
    const code = qr("a", "L");
    expect(code.size).toBe(21);
    expect(code.level).toBe("H");
  });

  it("fills the largest size and refuses one byte more", () => {
    expect(qr("x".repeat(2953), "L").size).toBe(177);
    expect(problemOf("qr", "x".repeat(2954), "L")).toBeDefined();
    expect(problemOf("qr", "", "M")).toBeDefined();
  });

  it("covers exactly the black squares with its rectangles", () => {
    for (const level of levels) {
      const code = qr("https://example.com/jar/2000000000015", level);
      const painted = new Uint8Array(code.cells.length);
      for (const run of runsOf(code)) for (let y = 0; y < run.height; y += 1) for (let x = 0; x < run.width; x += 1) painted[(run.y + y) * code.size + run.x + x] += 1;
      expect([...painted]).toEqual([...code.cells]);
    }
  });
});

describe("encode", () => {
  it("gives the text that people read below the bars", () => {
    expect(encode("ean13", "2000 0000 0001-5").text).toBe("2000000000015");
    expect(encode("code128", "LOT 7").text).toBe("LOT 7");
    expect(encode("qr", "x").kind).toBe("grid");
  });

  it("never draws bars for a wrong number", () => {
    expect(() => encode("ean13", "2000000000010")).toThrow(RangeError);
  });
});
