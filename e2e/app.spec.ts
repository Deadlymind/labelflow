// The main journeys through LabelFlow, from a table to the PDF.
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { bar, cell, downloaded, openEditor, readPdf, side, sticksOut } from "./bench";
import { settle, shoot, sizes, watch } from "./site";

test("opens the sample, changes it, goes back and forth, and saves a PDF that prints", async ({ page }) => {
  const problems = watch(page);
  await page.setViewportSize(sizes.desktop);
  await openEditor(page);
  await shoot(page, "app-editor");
  await expect(cell(page, "Name", 2)).toHaveValue("Julian Park");
  await cell(page, "Name", 2).fill("Grandma Moss");
  await page.waitForTimeout(300);
  await shoot(page, "app-editor-typing");
  await page.keyboard.press("Enter");
  // Enter goes on to the next row, and its label comes to the front.
  await expect(page.getByRole("textbox", { name: "Number of the label" })).toHaveValue("3");
  await bar(page, "Undo").click();
  await expect(cell(page, "Name", 2)).toHaveValue("Julian Park");
  await bar(page, "Redo").click();
  await expect(cell(page, "Name", 2)).toHaveValue("Grandma Moss");

  const { name, bytes } = await downloaded(page, () => page.getByRole("button", { name: "Download PDF" }).click());
  expect(name).toBe("The little jam fair.pdf");
  await expect(page.getByText("Saved The little jam fair.pdf")).toBeVisible();
  await page.waitForTimeout(400);
  await shoot(page, "app-editor-saved");
  const pdf = readPdf(bytes);
  // Twelve labels, ten on a sheet of US Letter.
  expect([pdf.pages, pdf.sizes]).toEqual([2, ["612 792", "612 792"]]);
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
  expect(pdf.masks).toBeGreaterThan(40);
  // Bars stay shapes: 30 rectangles for each EAN, and ten codes on the first sheet.
  expect((pdf.contents[0].match(/ re\n/g) ?? []).length).toBeGreaterThanOrEqual(300);
  mkdirSync("e2e/.shots", { recursive: true });
  writeFileSync("e2e/.shots/app-labels.pdf", bytes);

  await expect(page.getByText("Kept on this device")).toBeVisible();
  await page.reload();
  await settle(page, 900);
  await expect(cell(page, "Name", 2)).toHaveValue("Grandma Moss");
  expect(problems).toEqual([]);
});

test("does the same on a phone", async ({ browser }) => {
  const context = await browser.newContext({ viewport: sizes.phone, hasTouch: true, isMobile: true, acceptDownloads: true });
  const page = await context.newPage();
  const problems = watch(page);
  await openEditor(page);
  await shoot(page, "app-phone-label");
  await page.locator(".tabs").getByRole("button", { name: "Table" }).tap();
  await cell(page, "Name", 1).tap();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Ida Quill");
  await page.waitForTimeout(200);
  await shoot(page, "app-phone-table");
  await page.keyboard.press("Enter");
  await bar(page, "Undo").tap();
  await expect(cell(page, "Name", 1)).toHaveValue("Leila Santos");
  await bar(page, "Redo").tap();
  await expect(cell(page, "Name", 1)).toHaveValue("Ida Quill");
  await page.locator(".tabs").getByRole("button", { name: "Sheet" }).tap();
  await page.getByRole("button", { name: /^Place 1,/ }).tap();
  await expect(page.getByRole("button", { name: "Place 1, used" })).toBeVisible();
  await shoot(page, "app-phone-sheet");
  await page.locator(".tabs").getByRole("button", { name: "Label" }).tap();
  const label = await page.locator(".stage-label[data-now]").boundingBox();
  if (!label) throw new Error("no label");
  await page.touchscreen.tap(label.x + label.width * 0.3, label.y + label.height * 0.33);
  await expect(side(page).getByRole("textbox", { name: "Text", exact: true })).toHaveValue("{Name}");
  await shoot(page, "app-phone-part");
  expect(await sticksOut(page)).toEqual([]);
  const { bytes } = await downloaded(page, () => page.getByRole("button", { name: "Download PDF" }).tap());
  expect(readPdf(bytes).pages).toBe(2);
  await page.waitForTimeout(300);
  await shoot(page, "app-phone-saved");
  await page.reload();
  await settle(page, 900);
  await page.locator(".tabs").getByRole("button", { name: "Table" }).tap();
  await expect(cell(page, "Name", 1)).toHaveValue("Ida Quill");
  expect(problems).toEqual([]);
  await context.close();
});

test("works with the keyboard alone", async ({ page }) => {
  await openEditor(page);
  // Nothing has the focus yet, so the arrows leaf through the labels.
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  const number = page.getByRole("textbox", { name: "Number of the label" });
  await expect(number).toHaveValue("3");
  // The list of keys names all of them, also those that need a chosen part first.
  await page.keyboard.press("?");
  const keys = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(keys.getByRole("heading", { name: "With a part chosen" })).toBeVisible();
  await expect(keys.getByText("Undo", { exact: true })).toBeVisible();
  await page.waitForTimeout(400);
  await shoot(page, "app-shortcuts");
  await page.keyboard.press("Escape");
  await expect(keys).toBeHidden();
  await cell(page, "Name", 3).focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Bo Tan");
  await page.keyboard.press("Tab");
  await expect(cell(page, "Jam", 3)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(cell(page, "Jam", 4)).toBeFocused();
  await expect(cell(page, "Name", 3)).toHaveValue("Bo Tan");
  await expect(number).toHaveValue("4");
  // The list of parts does with the keyboard what the mouse does on the label.
  await side(page).getByRole("button", { name: "{Weight}" }).focus();
  await page.keyboard.press("Enter");
  const left = side(page).getByRole("textbox", { name: "From the left" });
  const before = Number(await left.inputValue());
  await side(page).getByRole("button", { name: "Duplicate" }).focus();
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  expect(Number(await left.inputValue())).toBeCloseTo(before - 5.5, 1);
  await page.keyboard.press("Delete");
  await expect(side(page).getByRole("button", { name: "{Weight}" })).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(side(page).getByRole("textbox", { name: "Text", exact: true })).toHaveValue("{Weight}");
  await page.keyboard.press("Escape");
  await expect(side(page).getByRole("heading", { name: "Designs" })).toBeVisible();
  const { bytes } = await downloaded(page, () => page.keyboard.press("ControlOrMeta+s"));
  expect(readPdf(bytes).pages).toBe(2);
  // The button goes away while it works, and the focus is back on it afterwards.
  const download = page.getByRole("button", { name: "Download PDF" });
  await download.focus();
  await downloaded(page, () => page.keyboard.press("Enter"));
  await expect(download).toBeFocused();
});

test("takes along what was typed on the home page", async ({ page }) => {
  await page.goto("/");
  await settle(page, 1500);
  await page.getByRole("textbox", { name: "Name in row 2" }).fill("Wendy Oakes");
  await page.getByRole("link", { name: "Open these labels in the editor" }).click();
  await page.waitForURL("**/editor/");
  await settle(page, 700);
  await expect(cell(page, "Name", 2)).toHaveValue("Wendy Oakes");
  await expect(page.getByText("Kept on this device")).toBeVisible();

  // A second visit from the home page does not wipe out the first piece of work.
  await page.goto("/");
  await settle(page);
  await page.getByRole("link", { name: "Start with the jar label" }).click();
  await page.waitForURL("**/editor/");
  await settle(page, 700);
  await expect(page.getByText("Your earlier work is still here.")).toBeVisible();
  await expect(cell(page, "Name", 2)).toHaveValue("Julian Park");
  await bar(page, "More").click();
  await page.getByRole("button", { name: "Open your earlier work" }).click();
  await expect(cell(page, "Name", 2)).toHaveValue("Wendy Oakes");
  await bar(page, "Undo").click();
  await expect(cell(page, "Name", 2)).toHaveValue("Julian Park");

  // Somebody who picks a sheet from the list keeps the names as well.
  await page.goto("/");
  await settle(page, 1500);
  await page.getByRole("textbox", { name: "Name in row 2" }).fill("Ida Quill");
  await page.locator('a[href="/editor/?sheet=roll-62x29"]').click();
  await page.waitForURL("**/editor/");
  await settle(page, 700);
  await expect(cell(page, "Name", 2)).toHaveValue("Ida Quill");
  await expect(page.locator(".leaf-size")).toContainText("62 × 29");
});
