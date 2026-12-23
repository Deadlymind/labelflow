// What a visitor finds when the editor opens: nothing moves any more, and nothing of theirs is lost.
import { expect, type Page, test } from "@playwright/test";
import { cell, files, openEditor, side } from "./bench";
import { png } from "./samples";
import { settle, shoot, sizes } from "./site";

/** Where the parts of the page are: left, top, width and height. */
const places = (page: Page) =>
  page.evaluate(() =>
    Object.fromEntries(
      [".bar", ".stage-label[data-now]", ".leaf-bar", ".rail", ".inspector", ".source"].map((name) => {
        const box = document.querySelector(name)?.getBoundingClientRect();
        return [name, box ? [box.x, box.y, box.width, box.height] : []];
      }),
    ),
  );

/** Opens the editor without its scripts, as everybody sees it for a moment, then the whole of it. Everything has to be in its place already. */
async function standsStill(page: Page, address: string, look?: (page: Page) => Promise<unknown>): Promise<void> {
  const scripts = /\/_next\/static\/.*\.js/;
  await page.route(scripts, (route) => route.abort());
  await page.goto(address);
  await page.evaluate(() => document.fonts.ready);
  const first = await places(page);
  await look?.(page);
  await page.unroute(scripts);
  await openEditor(page, address);
  for (const [name, box] of Object.entries(await places(page))) {
    const by = Math.max(...box.map((value, index) => Math.abs(value - first[name][index])));
    expect(by, `${name} at ${address}: ${first[name].map(Math.round)} became ${box.map(Math.round)}`).toBeLessThanOrEqual(1.5);
  }
}

test("everything is in its place before the scripts have run", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const sampleWaits = async () => {
    // Something else is about to come, so the sample must not show itself first.
    await expect(page.locator(".leaf-bar")).toBeHidden();
    await expect(page.locator(".grid")).toBeHidden();
  };
  for (const size of ["desktop", "phone"] as const) {
    await page.setViewportSize(sizes[size]);
    await standsStill(page, "/editor/", () => shoot(page, `app-first-paint-${size}`));
  }
  await page.setViewportSize(sizes.desktop);
  await standsStill(page, "/editor/?sheet=roll-100x150", sampleWaits);

  // Somebody comes back to the work of last time.
  await expect(page.getByText("Kept on this device")).toBeVisible();
  await standsStill(page, "/editor/", sampleWaits);
  await expect(page.locator(".leaf-size")).toContainText("100 × 150");
  await page.setViewportSize(sizes.phone);
  await standsStill(page, "/editor/");
  await page.setViewportSize(sizes.desktop);

  // The home page sends a design along, which counts more than last time.
  await page.goto("/");
  await settle(page);
  await page.evaluate(() => sessionStorage.setItem("labelflow.handover", JSON.stringify({ template: "badge" })));
  await standsStill(page, "/editor/", sampleWaits);
  await expect(page.locator(".leaf-size")).not.toContainText("100 × 150");

  // Most of the world prints on A4. The language stays, because other words need other room.
  const abroad = await browser.newContext({ locale: "en-GB", viewport: sizes.desktop, serviceWorkers: "block" });
  const british = await abroad.newPage();
  await standsStill(british, "/editor/");
  await expect(british.locator(".leaf-size")).toContainText("99.1 × 57");
  await abroad.close();
});

test("two windows side by side keep each other's designs", async ({ context }) => {
  const open = async () => {
    const page = await context.newPage();
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    return page;
  };
  const save = async (page: Page, name: string) => {
    await side(page).getByRole("button", { name: "Save this one" }).click();
    await page.getByRole("textbox", { name: "Name of the design" }).fill(name);
    await page.getByRole("button", { name: "Save the design" }).click();
    await expect(page.getByText(`Saved “${name}”`)).toBeVisible();
  };
  const design = (page: Page, name: string) => side(page).getByRole("button", { name, exact: true });
  const [first, second] = [await open(), await open()];
  await save(first, "Cellar jars");
  // This window has not heard of the other design yet.
  await save(second, "Fair badges");
  await expect(design(second, "Cellar jars")).toBeVisible();
  // Taking one back leaves alone what has been saved since.
  await side(second).getByRole("button", { name: "Delete “Fair badges”" }).click();
  await expect(design(second, "Fair badges")).toHaveCount(0);
  await save(first, "Attic boxes");
  await second.locator(".k-toast").filter({ hasText: "Deleted “Fair badges”" }).getByRole("button", { name: "Undo" }).click();
  for (const name of ["Cellar jars", "Fair badges", "Attic boxes"]) await expect(design(second, name)).toBeVisible();
});

test("two tabs keep their work apart, each with its own picture", async ({ context }) => {
  const open = async () => {
    const page = await context.newPage();
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    // What changes in the first second counts as part of the opening, not as made by hand.
    await page.waitForTimeout(1100);
    return page;
  };
  const place = async (page: Page, name: string) => {
    await files(page).setInputFiles([png(80, 60, undefined, `${name}.png`)]);
    await expect(side(page).getByRole("heading", { name: "Picture" })).toBeVisible();
    await expect(page.getByText("Kept on this device")).toBeVisible();
  };
  const [first, second] = [await open(), await open()];
  await place(first, "apple");
  await place(second, "pear");
  await first.close();
  await second.close();

  const page = await open();
  await expect(side(page).getByRole("button", { name: "pear.png" })).toBeVisible();
  await expect(page.getByText("You also changed this in another tab. Here is the newer version.")).toBeVisible();
  await shoot(page, "app-two-tabs");
  await page.getByRole("button", { name: "Show the other one" }).click();
  await expect(side(page).getByRole("button", { name: "apple.png" })).toBeVisible();
  await expect(side(page).getByRole("button", { name: "pear.png" })).toHaveCount(0);
  await expect(cell(page, "Name", 1)).toHaveValue("Leila Santos");

  await page.goto("/privacy/");
  await settle(page);
  await expect(page.locator(".packing dl")).toContainText("Work from another tab");
});
