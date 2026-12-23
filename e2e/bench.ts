// Helpers for the tests of the editor.
import { inflateSync } from "node:zlib";
import { expect, type Locator, type Page } from "@playwright/test";
import { overflow, settle } from "./site";

export async function openEditor(page: Page, address = "/editor/"): Promise<void> {
  await page.goto(address);
  await settle(page, 700);
  await expect(page.locator(".stage-label[data-now] canvas, .sheet-page canvas").first()).toBeVisible();
}
export const cell = (page: Page, column: string, row: number): Locator => page.getByRole("textbox", { name: `${column} in row ${row}`, exact: true });
export const bar = (page: Page, name: string): Locator => page.locator(".bar").getByRole("button", { name, exact: true });
export const tool = (page: Page, name: string): Locator => page.locator(".rail").getByRole("button", { name, exact: true });
export const side = (page: Page): Locator => page.locator(".inspector");
export const view = (page: Page, name: "Label" | "Sheet"): Locator => page.locator(".views").getByRole("button", { name, exact: true });
export const position = async (page: Page, name: string): Promise<number> => Number(await side(page).getByRole("textbox", { name, exact: true }).inputValue());

/** What sticks out at the side, down to the single pixel that `overflow` lets pass. */
export async function sticksOut(page: Page): Promise<string[]> {
  const found = await overflow(page);
  const more = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  return found.length || more <= 0 ? found : [`${more} px`];
}

/** Where a place on the label is in the window. In mm from its upper left corner. */
export async function onLabel(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const box = await page.locator(".stage-label[data-now]").boundingBox();
  const size = await page.locator(".leaf-size").textContent();
  const [w, h] = (size ?? "").match(/[\d.]+/g)?.map(Number) ?? [];
  if (!box || !w || !h) throw new Error("There is no label on the stage.");
  return { x: box.x + (x / w) * box.width, y: box.y + (y / h) * box.height };
}
export async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
}

export type Pdf = { text: string; pages: number; sizes: string[]; contents: string[]; masks: number; pictures: number; bytes: Buffer };
/** Reads what a PDF of LabelFlow holds. */
export function readPdf(bytes: Buffer): Pdf {
  const text = bytes.toString("latin1");
  const contents: string[] = [];
  for (const match of text.matchAll(/obj\n<< \/Filter \/FlateDecode \/Length (\d+) >>\nstream\n/g)) {
    const from = match.index + match[0].length;
    contents.push(inflateSync(bytes.subarray(from, from + Number(match[1]))).toString("latin1"));
  }
  return {
    text,
    pages: (text.match(/\/Type \/Page /g) ?? []).length,
    sizes: [...text.matchAll(/\/MediaBox \[0 0 ([\d. ]+)\]/g)].map((match) => match[1]),
    contents,
    masks: (text.match(/\/ImageMask true/g) ?? []).length,
    pictures: (text.match(/\/ColorSpace \/DeviceRGB/g) ?? []).length,
    bytes,
  };
}
/** How wide each picture of letters in a PDF is for its height. */
export const lettering = ({ contents }: Pdf): number[] => [...contents.join("\n").matchAll(/q ([\d.]+) 0 0 -([\d.]+) [-\d.]+ [-\d.]+ cm \/T\d+ Do/g)].map(([, w, h]) => Number(w) / Number(h));
/** The same for a name in the heavy narrow letters of the labels, as they are drawn for readers of this language. */
export const proportion = (page: Page, name: string, lang: string): Promise<number> =>
  page.evaluate(
    async ([text, language]) => {
      const family = getComputedStyle(document.body).getPropertyValue("--narrow").split(",")[0];
      await document.fonts.load(`900 100px ${family}`, text);
      const context = document.createElement("canvas").getContext("2d");
      if (!context) return 0;
      Object.assign(context, { lang: language });
      context.font = `900 100px ${family}`;
      const box = context.measureText(text);
      return (box.actualBoundingBoxLeft + box.actualBoundingBoxRight) / (box.actualBoundingBoxAscent + box.actualBoundingBoxDescent);
    },
    [name, lang],
  );
export const csv = (name: string, text: string) => ({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
export const files = (page: Page): Locator => page.locator('input[type="file"]').first();

/** Presses something and reads the file that comes out. */
export async function downloaded(page: Page, press: () => Promise<unknown>): Promise<{ name: string; bytes: Buffer }> {
  const [file] = await Promise.all([page.waitForEvent("download"), press()]);
  const chunks: Buffer[] = [];
  for await (const chunk of await file.createReadStream()) chunks.push(chunk as Buffer);
  return { name: file.suggestedFilename(), bytes: Buffer.concat(chunks) };
}

/** Puts things into the storage of the browser, just as another version of the app has left them there. */
export const store = (page: Page, entries: Record<string, unknown>) =>
  page.evaluate(
    (things) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("loadout", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("drafts");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const work = request.result.transaction("drafts", "readwrite");
          for (const [key, value] of Object.entries(things)) work.objectStore("drafts").put(value, key);
          work.onerror = () => reject(work.error);
          work.oncomplete = () => {
            request.result.close();
            resolve();
          };
        };
      }),
    entries,
  );
/** Everything the editor has stored, as one text. */
export const drafts = (page: Page): Promise<string> =>
  page.evaluate(
    () =>
      new Promise<string>((resolve, reject) => {
        const request = indexedDB.open("loadout", 1);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const shelf = request.result.transaction("drafts").objectStore("drafts");
          const [names, things] = [shelf.getAllKeys(), shelf.getAll()];
          things.onerror = () => reject(things.error);
          things.onsuccess = () => {
            request.result.close();
            resolve(JSON.stringify(names.result.map((name, index) => [name, things.result[index]])));
          };
        };
      }),
  );
