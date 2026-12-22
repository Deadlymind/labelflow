import { describe, expect, it } from "vitest";
import { askedFor, type Picture } from "./pictures";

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
});
