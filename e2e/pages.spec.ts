// The pages beside the editor: what is saved here, where a wrong address leads, and how it all works.
import { expect, test } from "@playwright/test";
import { cell, openEditor, side, sticksOut } from "./bench";
import { settle, shoot, sizes, watch } from "./site";

test("the privacy page lists what is saved, clears it and brings it back", async ({ page }) => {
  const problems = watch(page);
  await page.setViewportSize(sizes.desktop);
  await page.goto("/privacy/");
  await settle(page);
  await expect(page.getByText("No work is saved here at the moment.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Clear saved work" })).toHaveCount(0);

  await openEditor(page);
  await cell(page, "Name", 2).fill("Edda Holm");
  await page.keyboard.press("Enter");
  await side(page).getByRole("button", { name: "Save this one" }).click();
  await page.getByRole("textbox", { name: "Name of the design" }).fill("Cellar jars");
  await page.getByRole("button", { name: "Save the design" }).click();
  await expect(page.getByText("Kept on this device")).toBeVisible();

  await page.goto("/privacy/");
  await settle(page);
  const list = page.locator(".packing dl");
  await expect(list).toContainText("“The little jam fair” with 12 rows");
  await expect(list).toContainText("Cellar jars");
  await shoot(page, "app-privacy-list");
  await page.getByRole("button", { name: "Clear saved work" }).click();
  await expect(page.getByText("No work is saved here at the moment.")).toBeVisible();
  await expect(list).not.toContainText("Cellar jars");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(list).toContainText("Cellar jars");
  await page.getByRole("button", { name: "Clear saved work" }).click();
  await expect(page.getByText("No work is saved here at the moment.")).toBeVisible();

  await openEditor(page);
  await expect(cell(page, "Name", 2)).toHaveValue("Julian Park");
  expect(problems).toEqual([]);
});

test("an editor that is still open forgets what was cleared in another tab", async ({ page }) => {
  await openEditor(page);
  await side(page).getByRole("button", { name: "Save this one" }).click();
  await page.getByRole("textbox", { name: "Name of the design" }).fill("Cellar jars");
  await page.getByRole("button", { name: "Save the design" }).click();
  await expect(page.getByText("Saved “Cellar jars”")).toBeVisible();
  const mine = side(page).getByRole("button", { name: "Cellar jars", exact: true });
  await expect(mine).toBeVisible();

  const other = await page.context().newPage();
  await other.goto("/privacy/");
  await settle(other);
  await other.getByRole("button", { name: "Clear saved work" }).click();
  await expect(other.getByText("No work is saved here at the moment.")).toBeVisible();
  await other.close();

  // The browser sends this when somebody comes back to a tab.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(mine).toHaveCount(0);
});

test("a wrong address gets its parcel back", async ({ page }) => {
  await page.setViewportSize(sizes.desktop);
  const response = await page.goto("/jam/plum/");
  expect(response?.status()).toBe(404);
  await settle(page, 700);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Page\s+not\s+found/);
  expect(await sticksOut(page)).toEqual([]);
  await shoot(page, "app-lost");
  await page.setViewportSize(sizes.phone);
  await page.goto("/a/very/long/address/that/nobody/ever/typed/by/hand/");
  await settle(page, 700);
  expect(await sticksOut(page)).toEqual([]);
  await shoot(page, "app-lost-phone", true);
  await page.getByRole("link", { name: "Back to the start page" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("guide, questions and privacy hold at every width in between", async ({ page }) => {
  test.setTimeout(120_000);
  for (const [width, height] of [[1024, 768], [768, 1024], [360, 740]] as const) {
    await page.setViewportSize({ width, height });
    for (const route of ["guide", "faq", "privacy"]) {
      await page.goto(`/${route}/`);
      await settle(page, 300);
      expect(await sticksOut(page), `${route} at ${width}`).toEqual([]);
      if (width !== 768) await shoot(page, `app-${route}-${width}`, width === 360);
    }
  }
  for (const [route, lang, width, height] of [["guide", "ar", 1440, 900], ["guide", "de", 390, 844], ["faq", "ar", 390, 844], ["privacy", "de", 1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`/${route}/?lang=${lang}`);
    await page.waitForFunction((wanted) => document.documentElement.lang === wanted, lang);
    await settle(page, 400);
    expect(await sticksOut(page), `${route} in ${lang}`).toEqual([]);
    await shoot(page, `app-${route}-${lang}-${width}`);
  }
});
