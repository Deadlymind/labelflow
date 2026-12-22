// The editor is built long before anybody opens it, so it cannot know what will lie on the bench: Letter or A4, a sheet
// that was picked on the home page, or the work of last time. A few lines in the page find out before its first picture.
// The label gets its place at once, and nothing moves when the rest arrives.
import { parcelKey } from "@/handover";
import { stocks } from "@/label/stock";
import { stockFor, templates } from "@/label/templates";
import { letterRegions, sizeKey } from "./project";

type Size = readonly number[];
const facts = {
  parcelKey,
  sizeKey,
  letterRegions,
  sheets: Object.fromEntries(stocks.map(({ id, w, h }) => [id, [w, h]])) as Record<string, Size | undefined>,
  /** The sheet of each design, on A4 and on Letter. */
  designs: Object.fromEntries(templates.map((id) => [id, [stockFor(id, "a4").id, stockFor(id, "letter").id]])) as Record<string, readonly string[] | undefined>,
};

/** Goes into the page as text, so it can use nothing but the browser and what it is given. */
function look({ parcelKey, sizeKey, letterRegions, sheets, designs }: typeof facts): void {
  try {
    const kept = (where: "localStorage" | "sessionStorage", key: string): unknown => {
      try {
        return JSON.parse(window[where].getItem(key) ?? "null");
      } catch {
        return null;
      }
    };
    const address = new URLSearchParams(location.search);
    const parcel = kept("sessionStorage", parcelKey) as { stock?: string; template?: string } | null;
    const sheet = sheets[parcel?.stock ?? address.get("sheet") ?? ""];
    const design = designs[parcel?.template ?? address.get("design") ?? ""];
    const coming = Boolean(parcel || sheet || design);
    // What was sent along comes before the work of last time, as in the editor.
    const last = coming ? null : kept("localStorage", sizeKey);
    const region = /-([A-Z]{2})\b/.exec(navigator.language)?.[1] ?? "";
    const usual = sheets[(design ?? designs.product ?? [])[letterRegions.includes(region) ? 1 : 0]];
    const [w, h] = sheet ?? (Array.isArray(last) && last.length === 2 && last.every((length) => length > 0) ? last : usual) ?? [];
    const page = document.documentElement;
    if (w && h) {
      page.style.setProperty("--label-w", String(w));
      page.style.setProperty("--label-h", String(h));
    }
    if (coming || last) page.dataset.coming = "";
  } catch {
    // Then the label takes its place a moment later.
  }
}

export const firstLook = `(${look})(${JSON.stringify(facts)})`;
