import { describe, expect, it } from "vitest";
import { packInk } from "./fax";

/** Rows drawn with signs: `#` is ink. */
const drawn = (...rows: string[]) => {
  const width = rows[0].length;
  return [Int32Array.from(rows.join(""), (sign) => (sign === "#" ? -1 : 0)), width, rows.length] as const;
};
const bits = (bytes: Uint8Array) => [...bytes].map((byte) => byte.toString(2).padStart(8, "0")).join("");
/** The standard ends every picture with this. */
const end = "000000000001000000000001";

describe("pictures in black and white", () => {
  it("need one bit for each empty row", () => {
    expect(bits(packInk(...drawn(...Array<string>(8).fill(" ".repeat(100)))))).toBe(`11111111${end}`);
  });

  it("spell out what is new and point to what the row above has as well", () => {
    // 10 white dots are 00111, 5 black ones 0011. The second row has the same edges as the first.
    const row = `${" ".repeat(10)}#####${" ".repeat(5)}`;
    expect(bits(packInk(...drawn(row, row)))).toBe(`0010011100111111${end}`);
  });

  it("follow edges that move by up to three dots", () => {
    const [first, second] = ["    ######          ", "  ###########       "];
    // Two to the left is 000010, three to the right 0000011, and the end of the row is where it was.
    expect(bits(packInk(...drawn(first, second)))).toBe(`00110110010100001000000111${end}`.padEnd(56, "0"));
  });

  it("skip a patch that has come to its end", () => {
    // Four white dots, six black ones, the end of the row. Then the row below has nothing there.
    expect(bits(packInk(...drawn("    ######          ", " ".repeat(20))))).toBe(`00110110010100011${end}`.padEnd(48, "0"));
  });

  it("hold runs of every length", () => {
    // Every run from 0 to 2700 dots, in black and in white. PDFium read all of it back, dot by dot.
    const width = 2800;
    let sum = 0x811c9dc5;
    let length = 0;
    for (const colour of [0, -1])
      for (let run = 0; run <= 2700; run += 1) {
        const picture = new Int32Array(width * 2).fill(-1 - colour);
        picture.fill(colour, 10, 10 + run);
        const packed = packInk(picture, width, 2);
        length += packed.length;
        for (const byte of packed) sum = Math.imul(sum ^ byte, 0x01000193) >>> 0;
      }
    expect({ length, sum }).toEqual({ length: 53019, sum: 790829922 });
  });
});
