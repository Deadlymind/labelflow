// Work that is open while somebody changes the design. Runs with both designs behind the real web server.
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { bar, cell, csv, drafts, side, store } from "./bench";
import { button, listen, open, press, shows, stored } from "./both/steps";

const harbour = csv("Harbour.csv", "Name,Boat\nIda Holm,Selma\nOle Berg,Petrel\n");
const openTable = (page: Page) => page.locator('input[type="file"]').first().setInputFiles(harbour);
const shoot = (page: Page, name: string) => page.screenshot({ path: `../.shots/classic-${name}.jpg`, type: "jpeg", quality: 82 });

test("a table that is open in the classic design stays open, and the new design comes up beside it", async ({ page, context }) => {
  const faults = listen(page);
  await open(page, "/editor/", "classic");
  await openTable(page);
  await expect(page.getByText(/^2 records · /)).toBeVisible();
  // It lies nowhere but on this page, so nothing may take the place of this page.
  await page.waitForTimeout(1500);
  expect(await stored(page)).toEqual({});
  const [beside] = await Promise.all([context.waitForEvent("page"), button(page, "classic").filter({ visible: true }).first().click()]);
  await shows(beside, "new");
  await expect(beside).toHaveURL((address) => address.pathname === "/editor/" && !address.searchParams.has("look"));
  await expect(cell(beside, "Name", 1)).toHaveValue("Leila Santos");
  await shows(page, "classic");
  await expect(page.getByText(/^2 records · /)).toBeVisible();
  await shoot(page, "1-table");
  expect(faults).toEqual([]);
});

test("work of the new design waits there while somebody works in the classic one", async ({ page }) => {
  const faults = listen(page);
  await open(page, "/editor/", "new");
  await cell(page, "Name", 2).fill("Edda Holm");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Kept on this device")).toBeVisible();
  await page.waitForTimeout(1000);
  const before = await drafts(page);
  expect(before).toContain("Edda Holm");

  await press(page, "new");
  await expect(page.getByText(/^12 records · /)).toBeVisible();
  await openTable(page);
  await expect(page.getByText(/^2 records · /)).toBeVisible();
  await page.waitForTimeout(1500);
  expect(await drafts(page)).toBe(before);

  // The sample of the classic design and a table that was open there are no work of this one.
  await open(page, "/editor/", "new");
  await expect(cell(page, "Name", 2)).toHaveValue("Edda Holm");
  await expect(page.locator(".k-toast")).toHaveCount(0);
  await page.waitForTimeout(1500);
  expect(faults).toEqual([]);
});

test("work from the weeks in which the new design was alone at this address is still there", async ({ page }) => {
  const faults = listen(page);
  const old = JSON.parse(readFileSync(path.join(__dirname, "work-2026-12-22.json"), "utf8"));
  // Its visitor comes back and finds the classic design.
  await page.goto("/editor/");
  await shows(page, "classic");
  await store(page, { ...old, editor: { ...old.editor, at: Date.now() - 86_400_000 } });
  await press(page, "classic");
  await expect(cell(page, "Name", 1)).toHaveValue("Ida Holm");
  await expect(side(page).getByRole("button", { name: "Fair badges", exact: true })).toBeVisible();
  await shoot(page, "2-old-work");
  await bar(page, "More").click();
  await page.getByRole("button", { name: "Open your earlier work" }).click();
  await expect(cell(page, "Name", 1)).toHaveValue("Rae Quill");
  expect(faults).toEqual([]);
});
