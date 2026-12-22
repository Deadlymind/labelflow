// The home page at work: the machine, the codes and the sheet that is already started.
import { expect, test } from "@playwright/test";
import { sticksOut } from "./bench";
import { settle, shoot, sizes, watch } from "./site";

test.describe("the machine on the home page", () => {
  test("prints a label for the name that is typed", async ({ page }) => {
    const problems = watch(page);
    await page.setViewportSize(sizes.desktop);
    await page.goto("/");
    await settle(page, 1600);
    const name = page.getByRole("textbox", { name: "Name in row 2" });
    await name.fill("Grandma’s second best");
    await expect(page.locator("tr[data-active]")).toHaveAttribute("data-row", "1");
    await page.waitForTimeout(700);
    await shoot(page, "app-home-typed");
    await page.getByRole("link", { name: "Open these labels in the editor" }).hover();
    expect(problems).toEqual([]);
  });

  test("works with the keyboard alone, and holding the button prints on", async ({ page }) => {
    await page.goto("/");
    await settle(page, 1600);
    const button = page.getByRole("button", { name: "Print" });
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("tr[data-active]")).toHaveAttribute("data-row", "4");
    await page.keyboard.down(" ");
    await page.waitForTimeout(1500);
    await page.keyboard.up(" ");
    const row = Number(await page.locator("tr[data-active]").getAttribute("data-row"));
    expect(row).toBeGreaterThanOrEqual(7);
    await page.waitForTimeout(900);
    expect(Number(await page.locator("tr[data-active]").getAttribute("data-row"))).toBe(row);
  });

  test("shows the other sections at work", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await page.goto("/");
    await settle(page);
    const code = page.getByRole("textbox", { name: "Text of the code" });
    await code.fill("2000000000031");
    await expect(page.getByRole("button", { name: "Use 2000000000039" })).toBeVisible();
    await code.scrollIntoViewIfNeeded();
    await shoot(page, "app-home-code-wrong");
    await page.getByRole("button", { name: "Use 2000000000039" }).click();
    await expect(page.getByText("The check digit 9 is right.")).toBeVisible();
    await code.fill("0 36000 29145 2");
    await expect(page.getByText("The check digit 2 is right.")).toBeVisible();
    await page.getByRole("radio", { name: "QR" }).check({ force: true });
    await shoot(page, "app-home-code-qr");
    const place = page.getByRole("button", { name: /^Place 7,/ });
    await place.click();
    await expect(page.getByRole("button", { name: "Place 7, used" })).toBeVisible();
    await expect(page.getByText("5 places are used.")).toBeVisible();
    await page.waitForTimeout(400);
    await page.locator(".started").scrollIntoViewIfNeeded();
    await shoot(page, "app-home-started");
  });
});

test("sets Vietnamese in typefaces that have all of its letters", async ({ page }) => {
  for (const [width, height] of [[1440, 900], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/?lang=vi");
    await page.waitForFunction(() => document.documentElement.lang === "vi");
    await settle(page, 1500);
    expect(await sticksOut(page), `at ${width}`).toEqual([]);
    await shoot(page, `app-home-vi-${width}`, width === 390);
  }
  // Sofia Sans would leave "ầ" and "ễ" to another typeface, in the middle of a name.
  const used = await page.evaluate(() => [...document.fonts].filter(({ status }) => status === "loaded").map(({ family }) => family.replaceAll(/["']/g, "")));
  expect(used).toContain("Big Shoulders");
});

test("holds at every width in between, in long words and from right to left", async ({ page }) => {
  test.setTimeout(120_000);
  for (const [lang, width, height] of [["ar", 1440, 900], ["ar", 390, 844], ["de", 1440, 900], ["de", 390, 844], ["ja", 1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`/?lang=${lang}`);
    await page.waitForFunction((wanted) => document.documentElement.lang === wanted, lang);
    await settle(page, 1500);
    expect(await sticksOut(page), `${lang} at ${width}`).toEqual([]);
    await shoot(page, `app-home-${lang}-${width}`, width === 390);
  }
  await page.goto("/?lang=en");
  for (const [width, height] of [[1024, 768], [768, 1024], [360, 740]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await settle(page, 1500);
    expect(await sticksOut(page), `at ${width}`).toEqual([]);
    await shoot(page, `app-home-${width}`, true);
  }
});
