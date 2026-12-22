import { describe, expect, it } from "vitest";
import { faceFor, readsLeftwards, setText, shapes, wrapLine } from "./text";

/** A pretend typeface: every letter is half as wide as it is tall. */
const measure = (text: string) => text.length / 2;
const wish = { text: "Plum and pepper", font: "plain", size: 10, w: 100, h: 20, wrap: false, stand: "top" } as const;

describe("breaking lines", () => {
  it("breaks between words and keeps long words whole", () => {
    expect(wrapLine("Plum and pepper", 4, measure)).toEqual(["Plum and", "pepper"]);
    expect(wrapLine("Gooseberries are", 2, measure)).toEqual(["Gooseberries", "are"]);
    expect(wrapLine("", 2, measure)).toEqual([""]);
  });

  it("breaks Japanese between signs, but not before a full stop", () => {
    expect(wrapLine("柚子と生姜。", 3, measure)).toEqual(["柚子と生姜。"]);
    // The sign before it comes along, so that nothing sticks out.
    expect(wrapLine("柚子と生姜。", 2.5, measure)).toEqual(["柚子と生", "姜。"]);
    expect(wrapLine("柚子（生姜）。甘い", 3, measure)).toEqual(["柚子（生", "姜）。甘い"]);
    expect(wrapLine("姜。", 0.5, measure)).toEqual(["姜。"]);
    expect(wrapLine("柚子と生姜のジャム", 2, measure)).toEqual(["柚子と生", "姜のジャ", "ム"]);
  });
});

describe("setting text", () => {
  it("keeps the size when there is room", () => {
    const set = setText(wish, measure, 1);
    expect(set).toMatchObject({ size: 10, lines: ["Plum and pepper"], shrunk: false, spills: false });
    expect(set.first).toBeCloseTo(shapes.plain.cap * 10, 5);
  });

  it("makes one line smaller until it fits", () => {
    const set = setText({ ...wish, w: 30 }, measure, 1);
    expect(set.size).toBeCloseTo(4, 5);
    expect(set).toMatchObject({ shrunk: true, spills: false });
  });

  it("stops at the smallest readable size and says so", () => {
    expect(setText({ ...wish, w: 5 }, measure, 1.4)).toMatchObject({ size: 1.4, spills: true });
  });

  it("wraps first and shrinks only when the lines do not fit", () => {
    const roomy = setText({ ...wish, wrap: true, w: 45, h: 30 }, measure, 1);
    expect(roomy).toMatchObject({ size: 10, lines: ["Plum and", "pepper"], spills: false });
    const tight = setText({ ...wish, wrap: true, w: 45, h: 12 }, measure, 1);
    expect(tight.size).toBeLessThan(10);
    expect(tight.spills).toBe(false);
  });

  it("takes the largest size at which a wrapped text fits", () => {
    const words = "Plum and pepper with a long afterthought of gooseberries";
    for (const [w, h] of [[45, 12], [30, 20], [22, 9], [60, 4]]) {
      const { size, spills } = setText({ ...wish, text: words, wrap: true, w, h }, measure, 1);
      expect([spills, size < 10]).toEqual([false, true]);
      // One step larger, and it no longer fits.
      expect(setText({ ...wish, text: words, wrap: true, w, h, size: size / 0.965 }, measure, 1).size).toBeCloseTo(size, 5);
    }
  });

  it("stands at the top, in the middle or at the foot", () => {
    const cap = shapes.plain.cap * 10;
    expect(setText({ ...wish, stand: "middle" }, measure, 1).first).toBeCloseTo((20 - cap) / 2 + cap, 5);
    expect(setText({ ...wish, stand: "bottom" }, measure, 1).first).toBeCloseTo(20 - shapes.plain.drop * 10, 5);
  });
});

describe("scripts that reach further than Latin letters", () => {
  /** The highest and the lowest place the letters come to. `up` and `down` are measured on the typefaces. */
  const reach = (text: string, up: number, down: number, more: object = {}) => {
    const set = setText({ text, font: "narrow", size: 21.17, w: 89.1, h: 13.9, wrap: false, stand: "top", ...more }, measure, 1);
    return { from: set.first - up * set.size, to: set.first + (set.lines.length - 1) * set.step + down * set.size, set };
  };
  /** What stands below a name on the product label starts at 18.6 mm, and air belongs between the two. */
  const next = 18.6 - 1.5;

  it.each([
    ["Arabic", "سامي بلحاج", 0.714, 0.421],
    ["Urdu", "پنکی چوہدری", 0.714, 0.305],
    ["Hindi", "स्ट्रॉबेरी", 0.896, 0.207],
    ["Bengali", "চৌধুরী", 0.912, 0.228],
    ["Japanese", "鈴木 聡", 0.85, 0.09],
    ["Korean", "김서연", 0.84, 0.09],
  ])("keeps %s clear of the lines above and below", (_, text, up, down) => {
    const { from, to, set } = reach(text, up, down);
    expect(from).toBeGreaterThan(-0.3);
    expect(to).toBeLessThan(next);
    // Smaller than Latin letters of the same setting, but not lost in the space.
    expect(set.size).toBeGreaterThan(12);
    expect(set.spills).toBe(false);
  });

  it("leaves room for Vietnamese accents that stand on accents", () => {
    const font = faceFor("narrow", "Nguyễn Mai Chi");
    expect(font).toBe("narrowToo");
    const small = reach("Nguyễn Mai Chi", 0.933, 0.211, { font, w: 200 });
    expect(small.from).toBeGreaterThan(0);
    expect(small.to).toBeLessThan(next);
    // Not much smaller than Latin names: 0.655 of 21.17 is how high their capitals stand.
    expect(small.set.size * shapes.narrowToo.cap).toBeGreaterThan(11.5);
    const large = reach("NGUYỄN MAI CHI", 1.133, 0.01, { font, w: 200 });
    expect(large.from).toBeGreaterThan(0);
    expect(large.to).toBeLessThan(next);
    // In the middle stand the capitals, as long as the accents stay inside.
    const { set } = reach("Nguyễn Mai Chi", 0.933, 0.211, { font, stand: "middle", size: 8 });
    expect(set.top + (shapes.narrowToo.cap * set.size) / 2).toBeCloseTo(13.9 / 2, 5);
  });

  it("puts them in the middle with everything that hangs down", () => {
    const { from, to } = reach("سامي بلحاج", 0.74, 0.42, { stand: "middle", size: 6 });
    expect(from).toBeCloseTo(13.9 - to, 5);
  });

  it("leaves Latin letters as they were", () => {
    const { set } = reach("Sami Belhadj", 0.655, 0.2, { w: 200 });
    expect(set.size).toBeCloseTo(21.17, 5);
    expect(set.first).toBeCloseTo(shapes.narrow.cap * 21.17, 5);
  });
});

it("changes the typeface for a whole text when it lacks a letter", () => {
  expect(["Trần Minh Quân", "Vũ Hoàng Nam", "Đỗ Ngọc Lan", "Oluwaṣeun", "Ŝanĝo"].map((name) => faceFor("plain", name))).toEqual(Array(5).fill("plainToo"));
  // The same letters written as a base and its accents.
  expect(faceFor("hand", "Nguyễn".normalize("NFD"))).toBe("handToo");
  // These are complete, or have the letters themselves.
  expect(["Łukasz Żółć", "Çelik Yıldız", "GROẞE Straße", "Ștefan", "Дмитрий", "鈴木 聡"].map((name) => faceFor("narrow", name))).toEqual(Array(6).fill("narrow"));
  expect(faceFor("serif", "Trần")).toBe("serif");
});

it("finds the reading direction by the first letter", () => {
  expect(readsLeftwards("250 غ")).toBe(true);
  expect(readsLeftwards("Quince سفرجل")).toBe(false);
  expect(readsLeftwards("2000", true)).toBe(true);
});
