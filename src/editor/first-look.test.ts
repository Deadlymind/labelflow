import { describe, expect, it } from "vitest";
import { parcelKey } from "@/handover";
import { firstLook } from "./first-look";
import { sizeKey } from "./project";

type Visit = { language?: string; address?: string; parcel?: string; last?: string };
/** Runs the lines the way the page does, in a made-up browser, and returns what the page was told. */
function visit({ language = "en-GB", address = "", parcel, last }: Visit) {
  const sizes: Record<string, string> = {};
  const root = { dataset: {}, style: { setProperty: (name: string, value: string) => Object.assign(sizes, { [name]: value }) } };
  const shelf = (key: string, value = "null") => ({ getItem: (asked: string) => (asked === key ? value : null) });
  const window = { sessionStorage: shelf(parcelKey, parcel), localStorage: shelf(sizeKey, last) };
  new Function("window", "document", "location", "navigator", firstLook)(window, { documentElement: root }, { search: address }, { language });
  return { w: Number(sizes["--label-w"]), h: Number(sizes["--label-h"]), waits: "coming" in root.dataset };
}

describe("the first look at the editor", () => {
  it("shows the sheet that is usual where the visitor lives", () => {
    expect(visit({})).toEqual({ w: 99.1, h: 57, waits: false });
    expect(visit({ language: "en-US" })).toEqual({ w: 101.6, h: 50.8, waits: false });
  });

  it("knows the sheet and the design that somebody picked", () => {
    expect(visit({ address: "?sheet=roll-100x150" })).toEqual({ w: 100, h: 150, waits: true });
    expect(visit({ parcel: JSON.stringify({ stock: "a4-21" }), last: "[50,30]" })).toEqual({ w: 63.5, h: 38.1, waits: true });
    const certificate = visit({ parcel: JSON.stringify({ template: "certificate" }) });
    expect(certificate.w).toBeGreaterThan(200);
    expect(certificate.waits).toBe(true);
  });

  it("keeps the size of last time", () => {
    expect(visit({ language: "en-US", last: "[50,30]" })).toEqual({ w: 50, h: 30, waits: true });
  });

  it("falls back to the usual sheet when it finds rubbish", () => {
    for (const odd of ["{", '"big"', "[0,30]", "[50]", '["a","b"]']) expect(visit({ last: odd })).toMatchObject({ w: 99.1, h: 57 });
    expect(visit({ address: "?sheet=nonsense&design=nothing", parcel: "{" })).toEqual({ w: 99.1, h: 57, waits: false });
  });
});
