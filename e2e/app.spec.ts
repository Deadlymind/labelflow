// The main journeys through LabelFlow, from the first press of the red button to the PDF.
import { expect, test } from "@playwright/test";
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
