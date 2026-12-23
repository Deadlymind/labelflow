import { describe, expect, it } from "vitest";
import { askedFor, inOrder, type Picture } from "./pictures";

const picture = (id: string, name: string): Picture => ({ id, name, blob: new Blob(), w: 10, h: 10 });

describe("pictures that a design asks for", () => {
  const all = [picture("p1", "Plum.png"), picture("p2", "Rae Chen.JPG"), picture("p3", "Fig.webp")];
  const ids = (keys: string[]) => askedFor(all, keys).map(({ id }) => id);

  it("finds them by their own name and by the name of their file", () => {
    expect(ids(["p1"])).toEqual(["p1"]);
    expect(ids(["rae chen", "photos/fig.jpg", "nobody"])).toEqual(["p2", "p3"]);
  });

  it("leaves the others behind", () => {
    expect(ids([])).toEqual([]);
    expect(ids(["", "p9"])).toEqual([]);
  });

  it("puts the later one of two files with the same name last, whatever the order in the storage", () => {
    // Ids as addPicture makes them on 1 and 2 December 2026, and one from 2025 with a longer tail.
    const id = (day: string, tail: string) => `${Date.parse(day).toString(36)}${tail}`;
    const [old, first, second] = [picture(id("2025-06-01", "zzzzz"), "logo.png"), picture(id("2026-12-01", "zz"), "logo.png"), picture(id("2026-12-02", "aa"), "Logo.PNG")];
    for (const list of [[old, first, second], [second, first, old], [first, second, old]]) expect(inOrder(list)).toEqual([old, first, second]);
  });
});
