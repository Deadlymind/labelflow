// The editor in detail: designing, codes, sheets, printers, files that go wrong.
import { mkdirSync, writeFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { bar, cell, csv, downloaded, drag, files, lettering, onLabel, openEditor, position, proportion, readPdf, side, sticksOut, tool, view } from "./bench";
import { png } from "./samples";
import { settle, shoot, sizes, watch } from "./site";

const serious = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  return violations.filter((found) => found.impact === "serious" || found.impact === "critical").map((found) => `${found.id}: ${found.nodes.slice(0, 4).map((node) => `${node.target.join(" ")} ${node.any[0]?.message ?? ""}`).join(" | ")}`);
};

test.beforeEach(async ({ page }) => {
  await page.setViewportSize(sizes.desktop);
});

test.describe("the designer", () => {
  test("places parts, moves them with snapping, and undoes it step by step", async ({ page }) => {
    const problems = watch(page);
    await openEditor(page);
    await side(page).getByRole("button", { name: "Empty label" }).click();
    await expect(page.getByText("This label is still empty.")).toBeVisible();
    // Nothing to print yet, and the red button says why.
    await expect(page.getByText("Nothing on the label yet")).toBeVisible();
    await expect(page.getByRole("button", { name: "Download PDF" })).toBeDisabled();
    await shoot(page, "app-editor-empty-label");
    // Pulled from the case onto the label.
    const from = await tool(page, "Text").boundingBox();
    if (!from) throw new Error("no tool");
    await drag(page, { x: from.x + 30, y: from.y + 30 }, await onLabel(page, 40, 12));
    await expect(side(page).getByRole("heading", { name: "Text", exact: true })).toBeVisible();
    await side(page).getByRole("textbox", { name: "Text", exact: true }).fill("");
    await side(page).getByRole("button", { name: "Jam", exact: true }).click();
    await expect(side(page).getByRole("textbox", { name: "Text", exact: true })).toHaveValue("{Jam}");
    // A code from the row of tools goes to the middle and finds its column.
    await tool(page, "Barcode").click();
    await expect(side(page).getByRole("textbox", { name: "Text of the code" })).toHaveValue("{Code}");
    await expect(page.getByText("Scans as 2000000000015")).toBeVisible();
    // Dragged close to the left edge, it sticks to the edge.
    const [x, y, w] = [await position(page, "From the left"), await position(page, "From the top"), await position(page, "Width")];
    const grab = { x: x + w / 2, y: y + 3 };
    const start = await onLabel(page, grab.x, grab.y);
    const end = await onLabel(page, grab.x - x + 0.4, grab.y + 8);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x + 40, end.y, { steps: 5 });
    await page.mouse.move(end.x, end.y, { steps: 5 });
    await expect(page.locator(".hand-guide").first()).toBeVisible();
    await shoot(page, "app-editor-dragging");
    await page.mouse.up();
    expect(await position(page, "From the left")).toBe(0);
    // One step back is the whole drag.
    await bar(page, "Undo").click();
    expect(await position(page, "From the left")).toBe(x);
    // Corners resize.
    const corner = page.locator('[data-grip="se"]');
    const grip = await corner.boundingBox();
    if (!grip) throw new Error("no grip");
    await drag(page, { x: grip.x + 5, y: grip.y + 5 }, { x: grip.x + 65, y: grip.y + 25 });
    expect(await position(page, "Width")).toBeGreaterThan(w + 3);
    await page.keyboard.press("ControlOrMeta+d");
    await expect(page.locator(".parts button")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.locator(".parts button")).toHaveCount(3);
    expect(problems).toEqual([]);
  });

  test("chooses several parts and lines them up", async ({ page }) => {
    await openEditor(page);
    const a = await onLabel(page, 8, 5.8);
    await page.mouse.click(a.x, a.y);
    await expect(side(page).getByRole("textbox", { name: "Text", exact: true })).toHaveValue("The little jam fair");
    const b = await onLabel(page, 85, 45);
    await page.keyboard.down("Shift");
    await page.mouse.click(b.x, b.y);
    await page.keyboard.up("Shift");
    await expect(side(page).getByRole("heading", { name: "2 parts" })).toBeVisible();
    await side(page).getByRole("button", { name: "Align left edges" }).click();
    // The weight lies on the bars now, and that is noticed.
    await expect(page.getByRole("button", { name: "12 labels need a look" })).toBeVisible();
    await shoot(page, "app-editor-two-parts");
    await page.keyboard.press("ControlOrMeta+c");
    await page.keyboard.press("ControlOrMeta+v");
    await page.keyboard.press("Escape");
    await expect(page.locator(".parts button")).toHaveCount(10);
  });

  test("pastes copies beside each other, and what was cut where it was", async ({ page }) => {
    await openEditor(page);
    await side(page).getByRole("button", { name: "Empty label" }).click();
    await tool(page, "Barcode").click();
    const place = async () => [await position(page, "From the left"), await position(page, "From the top")];
    const [x, y] = await place();
    const beside = (by: number) => [x, y].map((one) => Number((one + by).toFixed(2)));
    await page.keyboard.press("ControlOrMeta+c");
    await page.keyboard.press("ControlOrMeta+v");
    await expect.poll(place).toEqual(beside(2));
    await page.keyboard.press("ControlOrMeta+v");
    await expect.poll(place).toEqual(beside(4));
    await page.keyboard.press("ControlOrMeta+x");
    await expect(page.locator(".parts button")).toHaveCount(2);
    await page.keyboard.press("ControlOrMeta+v");
    await expect.poll(place).toEqual(beside(4));
    // On a smaller label, the old place would be beyond the edge.
    await view(page, "Sheet").click();
    await side(page).getByRole("combobox", { name: "Label stock" }).selectOption("a4-65");
    await view(page, "Label").click();
    await page.keyboard.press("ControlOrMeta+v");
    await expect(side(page).getByRole("textbox", { name: "Text of the code" })).toBeVisible();
    const [left, top, height] = [...(await place()), await position(page, "Height")];
    expect(left).toBe(0);
    expect(top + height).toBeLessThanOrEqual(21.21);
  });

  test("puts a column on the label, by name or by hand", async ({ page }) => {
    await openEditor(page);
    // Let go over the big name, the column takes its place.
    const award = await page.locator(".grid-name span").filter({ hasText: "Award" }).boundingBox();
    if (!award) throw new Error("no column");
    await page.mouse.move(award.x + 10, award.y + 8);
    await page.mouse.down();
    const over = await onLabel(page, 20, 20);
    await page.mouse.move(over.x, over.y, { steps: 8 });
    await expect(page.locator(".ghost")).toHaveText("Show Award here");
    await shoot(page, "app-editor-column");
    await page.mouse.up();
    await expect(side(page).getByRole("textbox", { name: "Text", exact: true })).toHaveValue("{Award}");
    await page.getByRole("button", { name: "Weight", exact: true }).first().click();
    await page.getByRole("button", { name: "Put it on the label" }).click();
    await expect(side(page).getByRole("textbox", { name: "Text", exact: true })).toHaveValue("{Weight}");
    // A renamed column keeps its place in every text.
    await page.locator(".grid").getByRole("button", { name: "Award" }).click();
    await page.getByRole("button", { name: "Rename the column" }).click();
    await page.getByRole("textbox", { name: "Name of the column" }).fill("Prize");
    await page.getByRole("button", { name: "Rename", exact: true }).click();
    await page.keyboard.press("Escape");
    await expect(side(page).getByRole("button", { name: "{Prize}" })).toBeVisible();
  });

  test("takes pictures, one for all or one for each row", async ({ page }) => {
    await openEditor(page);
    await files(page).setInputFiles([png(200, 120)]);
    await expect(side(page).getByRole("heading", { name: "Picture" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Choose another picture" })).toBeVisible();
    await expect(page.getByRole("button", { name: "12 labels need a look" })).toBeVisible();
    await shoot(page, "app-editor-picture");
    await page.keyboard.press("Delete");
    // Files that carry the names of a column become a picture that changes.
    await files(page).setInputFiles(["Leila Santos", "Rae Chen", "Tom Lee"].map((name) => png(60, 60, undefined, `${name}.png`)));
    await expect(page.getByText("3 of 12 rows have their picture.")).toBeVisible();
    await page.getByRole("button", { name: "Download PDF" }).click();
    await expect(page.getByRole("dialog", { name: "Before you print" })).toContainText("On 9 labels, a picture is missing.");
    const { bytes } = await downloaded(page, () => page.getByRole("button", { name: "Download anyway" }).click());
    expect(readPdf(bytes).pictures).toBe(3);
  });

  test("gives pictures to the table they come with, and lays others beside each other", async ({ page }) => {
    await openEditor(page);
    const crew = ["Ida Holm", "Ole Berg"];
    await files(page).setInputFiles([csv("crew.csv", `Person,Team\n${crew.map((name) => `${name},Red`).join("\n")}\n`), ...crew.map((name) => png(60, 60, undefined, `${name}.png`))]);
    await expect(page.getByText("2 of 2 rows have their picture.")).toBeVisible();
    await page.keyboard.press("Delete");
    // Names that no row has: nothing gets lost, and people learn how to print one for each row.
    await files(page).setInputFiles(["north", "south", "west"].map((name) => png(60, 40, undefined, `${name}.png`)));
    await expect(side(page).getByRole("heading", { name: "3 parts" })).toBeVisible();
    await expect(page.getByText("None of these names stand in the table.")).toBeVisible();
    await shoot(page, "app-editor-pictures");
    await page.keyboard.press("Escape");
    await expect(page.locator(".parts button").filter({ hasText: /north|south|west/ })).toHaveCount(3);
    await bar(page, "Undo").click();
    await expect(page.locator(".parts button").filter({ hasText: /north|south|west/ })).toHaveCount(0);
  });

  test("keeps designs for another day and another table", async ({ page }) => {
    await openEditor(page);
    await side(page).getByRole("button", { name: "Name badge" }).click();
    await side(page).getByRole("button", { name: "Save this one" }).click();
    await page.getByRole("textbox", { name: "Name of the design" }).fill("Fair badges");
    await page.getByRole("button", { name: "Save the design" }).click();
    await expect(page.getByText("Saved “Fair badges”")).toBeVisible();
    await page.waitForTimeout(900);
    await page.reload();
    await settle(page, 900);
    await side(page).getByRole("button", { name: "Price tag" }).click();
    await side(page).getByRole("button", { name: "Fair badges", exact: true }).click();
    await expect(side(page).getByRole("button", { name: "Ask me about {Jam}" })).toBeVisible();
    await page.getByRole("button", { name: "Delete “Fair badges”" }).click();
    await expect(side(page).getByRole("button", { name: "Fair badges", exact: true })).toHaveCount(0);
  });
});

test.describe("codes", () => {
  test("a wrong check digit is found, shown and put right", async ({ page }) => {
    await openEditor(page);
    await cell(page, "Code", 3).fill("2000000000031");
    await page.keyboard.press("Enter");
    const verdict = page.getByRole("button", { name: "1 label needs a look" });
    await verdict.click();
    await shoot(page, "app-editor-findings");
    await page.getByRole("button", { name: /Rae Chen/ }).click();
    // Any of the digits can be the slip, so nobody is told that the last one is.
    await expect(page.getByText("One of these digits is wrong. If the others are right, the last one is 9.").first()).toBeVisible();
    await page.waitForTimeout(350);
    await shoot(page, "app-editor-code-wrong");
    // The red button does not print rubbish without asking.
    await page.getByRole("button", { name: "Download PDF" }).click();
    await expect(page.getByRole("dialog", { name: "Before you print" })).toContainText("1 label would come out with a crossed-out box instead of its code.");
    await shoot(page, "app-before-print");
    await page.getByRole("button", { name: "Show the first one" }).click();
    await expect(page.getByRole("textbox", { name: "Number of the label" })).toHaveValue("3");
    await page.getByRole("button", { name: "Change the last digit of 1 number" }).click();
    await expect(cell(page, "Code", 3)).toHaveValue("2000000000039");
    await expect(page.getByText("All 12 labels are ready")).toBeVisible();
  });

  test("reads UPCs and mends what a spreadsheet has spoiled", async ({ page }) => {
    await openEditor(page);
    // One has a wrong last digit, and one has lost the zero in front.
    await files(page).setInputFiles(csv("Corner_shop.csv", "Item,UPC\nTissues,036000291452\nLemon tea,042100005264\nPencils,012345678905\nRubber bands,012345678906\nPaper clips,36000291452\n"));
    await expect(page.getByRole("button", { name: "2 labels need a look" })).toBeVisible();
    await side(page).getByRole("button", { name: "{UPC}" }).click();
    await expect(side(page).getByText("Scans as 036000291452")).toBeVisible();
    await expect(side(page).getByRole("radio", { name: "EAN/UPC" })).toBeChecked();
    // The zero in front can only be a zero. The wrong digit can be any of the twelve, so that is a question of its own.
    await side(page).getByRole("button", { name: "Complete 1 number in the table" }).click();
    await expect(cell(page, "UPC", 5)).toHaveValue("036000291452");
    await expect(cell(page, "UPC", 4)).toHaveValue("012345678906");
    await side(page).getByRole("button", { name: "Change the last digit of 1 number" }).click();
    await expect(cell(page, "UPC", 4)).toHaveValue("012345678905");
    await expect(page.getByText("All 5 labels are ready")).toBeVisible();
    await shoot(page, "app-editor-upc");
    await bar(page, "Undo").click();
    await expect(cell(page, "UPC", 4)).toHaveValue("012345678906");
    await bar(page, "Undo").click();
    await expect(cell(page, "UPC", 5)).toHaveValue("36000291452");
  });

  test("changes from bars to QR and warns about red bars", async ({ page }) => {
    await openEditor(page);
    await side(page).getByRole("button", { name: "{Code}" }).click();
    await side(page).getByRole("button", { name: "Red", exact: true }).click();
    await expect(page.getByRole("button", { name: "12 labels need a look" })).toBeVisible();
    await side(page).getByRole("radio", { name: "QR" }).check({ force: true });
    await expect(page.getByText("All 12 labels are ready")).toBeVisible();
    expect(await position(page, "Width")).toBe(await position(page, "Height"));
    await shoot(page, "app-editor-qr");
  });

  test("notices what gets in the way of a scanner", async ({ page }) => {
    await openEditor(page);
    await side(page).getByRole("button", { name: "{Weight}" }).click();
    await side(page).getByRole("textbox", { name: "From the left" }).fill("12");
    // The same on all of them is one thing to look at, not twelve.
    await page.getByRole("button", { name: "12 labels need a look" }).click();
    const finding = page.locator(".findings button").filter({ hasText: "Something else lies on this code." });
    await expect(finding).toHaveCount(1);
    await expect(finding).toContainText("Every label");
    await shoot(page, "app-editor-covered");
    await finding.click();
    await expect(side(page).getByText("Something else lies on this code.")).toBeVisible();
    await bar(page, "Undo").click();
    await expect(side(page).getByText("Scans as 2000000000015")).toBeVisible();
    await expect(page.getByText("All 12 labels are ready")).toBeVisible();
  });

  test("asks about a wrong code only where it is printed", async ({ page }) => {
    await openEditor(page);
    await page.locator(".grid").evaluate((grid) => grid.scrollTo(0, grid.scrollHeight));
    await cell(page, "Code", 12).fill("123");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "1 label needs a look" })).toBeVisible();
    // Row 12 lies on the second sheet, so the first one has nothing to ask about.
    await view(page, "Sheet").click();
    await page.getByRole("button", { name: "Previous sheet" }).click();
    await page.getByRole("button", { name: "Other downloads" }).click();
    const first = await downloaded(page, () => page.getByRole("button", { name: "Download this sheet" }).click());
    expect(first.name).toBe("The little jam fair, sheet 1.pdf");
    await page.getByRole("button", { name: "Download PDF" }).click();
    await expect(page.getByRole("dialog")).toContainText("1 label would come out with a crossed-out box instead of its code.");
    const whole = await downloaded(page, () => page.getByRole("button", { name: "Download anyway" }).click());
    expect(readPdf(whole.bytes).pages).toBe(2);
  });
});

test.describe("many labels", () => {
  test("can be stopped halfway, and nothing is saved", async ({ page }) => {
    await openEditor(page);
    const rows = Array.from({ length: 5000 }, (_, index) => `Guest ${index + 1},Seat ${index + 1},G-${index + 1}`);
    await files(page).setInputFiles(csv("Stadium.csv", `Guest,Seat,Ticket\n${rows.join("\n")}\n`));
    await expect(page.getByText("All 5000 labels are ready")).toBeVisible({ timeout: 20_000 });
    let saved = 0;
    page.on("download", () => {
      saved += 1;
    });
    await page.getByRole("button", { name: "Download PDF" }).click();
    await expect(page.locator(".press-busy")).toContainText(/\d+ of 5000 labels/);
    // The page still answers while it works.
    await cell(page, "Guest", 2).fill("Still awake");
    await expect(cell(page, "Guest", 2)).toHaveValue("Still awake");
    await shoot(page, "app-export-running");
    await page.getByRole("button", { name: "Cancel export" }).click();
    await expect(page.getByText("Export cancelled.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Download PDF" })).toBeEnabled();
    await page.waitForTimeout(500);
    expect(saved).toBe(0);
  });

  test("beyond the limit are not left out in silence", async ({ page }) => {
    await openEditor(page);
    const rows = Array.from({ length: 25 }, (_, index) => `Shelf ${index + 1},A-${index + 1}`);
    await files(page).setInputFiles(csv("Cellar.csv", `Shelf,Code\n${rows.join("\n")}\n`));
    await view(page, "Sheet").click();
    await side(page).getByRole("textbox", { name: "Copies", exact: true }).fill("1000");
    await page.getByRole("button", { name: "Too many labels" }).click();
    await expect(page.locator(".findings")).toContainText("Only the first 20,000 labels are printed.");
    await expect(page.locator(".findings")).toContainText("The other 5,000 do not fit into one file.");
  });
});

test.describe("sheets", () => {
  test("goes around used places and prints copies and numbers", async ({ page }) => {
    await openEditor(page);
    await view(page, "Sheet").click();
    await shoot(page, "app-sheet");
    await page.getByRole("button", { name: /^Place 1,/ }).click();
    await page.getByRole("button", { name: /^Place 4,/ }).click();
    await expect(page.getByRole("button", { name: "Place 4, used" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Place 2, Leila Santos" })).toBeVisible();
    await side(page).getByRole("textbox", { name: "Copies", exact: true }).fill("3");
    await side(page).getByRole("textbox", { name: "Digits" }).fill("3");
    await expect(page.getByText("From 001 to 036.")).toBeVisible();
    await expect(page.getByText("36 labels, 4 sheets")).toBeVisible();
    await shoot(page, "app-sheet-started");
    const whole = await downloaded(page, () => page.getByRole("button", { name: "Download PDF" }).click());
    expect(readPdf(whole.bytes).pages).toBe(4);
    // The next sheet lies beside this one. A click brings it to the front.
    await page.getByRole("button", { name: "Go to sheet 2" }).click();
    await expect(page.getByRole("textbox", { name: "Number of the sheet" })).toHaveValue("2");
    await expect(page.getByRole("button", { name: "Go to sheet 1" })).toBeVisible();
    await page.waitForTimeout(350);
    await page.getByRole("button", { name: /^Place 5,/ }).hover();
    await shoot(page, "app-sheet-second");
    await page.getByRole("button", { name: "Other downloads" }).click();
    const single = await downloaded(page, () => page.getByRole("button", { name: "Download this sheet" }).click());
    expect(single.name).toBe("The little jam fair, sheet 2.pdf");
    expect(readPdf(single.bytes).pages).toBe(1);
  });

  test("a text that is far too long ends at the edge of its label", async ({ page }) => {
    await openEditor(page);
    await cell(page, "Name", 1).fill("Strawberry ".repeat(300).trim());
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "1 label needs a look" })).toBeVisible();
    await view(page, "Sheet").click();
    await page.waitForTimeout(400);
    await shoot(page, "app-sheet-long");
    // Between the first label and the next lies bare paper, and it stays bare.
    const ink = await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>(".sheet-page canvas");
      const context = canvas?.getContext("2d");
      if (!canvas || !context) return -1;
      const dots = canvas.width / 215.9;
      // The gap is 4.8 mm wide, in the middle of the sheet.
      const { data } = context.getImageData(Math.round(106.5 * dots), 0, Math.round(2.9 * dots), canvas.height);
      return data.reduce((sum, value) => sum + value, 0);
    });
    expect(ink).toBe(0);
    await page.getByRole("button", { name: "Download PDF" }).click();
    await expect(page.getByRole("dialog", { name: "Before you print" })).toContainText("On 1 label, a text does not fit or cannot be seen.");
    const { bytes } = await downloaded(page, () => page.getByRole("button", { name: "Download anyway" }).click());
    const { text, contents } = readPdf(bytes);
    expect(contents[0]).toContain("q 0 0 101.6 50.8 re W n");
    // Firefox draws nothing that is wider than this.
    expect(Math.max(...[...text.matchAll(/\/Width (\d+)/g)].map(([, width]) => Number(width)))).toBeLessThan(32_767);
  });

  test("starts again with the sample on its first sheet, and undo brings the work back", async ({ page }) => {
    await openEditor(page);
    await view(page, "Sheet").click();
    await side(page).getByRole("textbox", { name: "Copies", exact: true }).fill("3");
    await page.getByRole("button", { name: "Go to sheet 2" }).click();
    await expect(page.getByRole("textbox", { name: "Number of the sheet" })).toHaveValue("2");
    await bar(page, "More").click();
    await page.getByRole("button", { name: "Start again with the sample" }).click();
    await expect(page.getByText("The sample is back.")).toBeVisible();
    await expect(page.getByText("12 labels, 2 sheets")).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Number of the sheet" })).toHaveValue("1");
    await page.locator(".k-toast").getByRole("button", { name: "Undo" }).click();
    await expect(page.getByText("36 labels, 4 sheets")).toBeVisible();
  });

  test("describes a sheet that nobody sells", async ({ page }) => {
    await openEditor(page);
    await view(page, "Sheet").click();
    await side(page).getByRole("button", { name: "Describe your own sheet" }).click();
    const dialog = page.getByRole("dialog", { name: "Your own sheet" });
    await dialog.getByRole("textbox", { name: "Name" }).fill("Cellar shelves");
    await dialog.getByRole("textbox", { name: "Labels side by side" }).fill("3");
    await dialog.getByRole("textbox", { name: "Label width" }).fill("3 in");
    await expect(dialog.getByText("mm wider than the paper.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Use this sheet" })).toBeDisabled();
    await dialog.getByRole("textbox", { name: "Label width" }).fill("60");
    await dialog.getByRole("button", { name: "Centre the labels on the paper" }).click();
    await dialog.getByRole("textbox", { name: "Left edge to first label" }).focus();
    await shoot(page, "app-sheet-own");
    expect(await serious(page)).toEqual([]);
    await dialog.getByRole("button", { name: "Use this sheet" }).click();
    await expect(page.getByRole("button", { name: /^Place 15,/ })).toBeVisible();
    await page.waitForTimeout(900);
    await page.reload();
    await settle(page, 900);
    await view(page, "Sheet").click();
    await expect(side(page).getByRole("combobox", { name: "Label stock" })).toContainText("Cellar shelves");
    await expect(side(page).getByRole("button", { name: "Change its measures" })).toBeVisible();
  });

  test("corrects what the printer does", async ({ page }) => {
    await openEditor(page);
    await view(page, "Sheet").click();
    await side(page).getByRole("button", { name: "Match your printer" }).click();
    const sheet = await downloaded(page, () => page.getByRole("button", { name: "Download the test sheet" }).click());
    expect(readPdf(sheet.bytes).pages).toBe(1);
    mkdirSync("e2e/.shots", { recursive: true });
    writeFileSync("e2e/.shots/app-test-sheet.pdf", sheet.bytes);
    await page.getByRole("textbox", { name: "Left edge of the paper to the cross" }).fill("21.5");
    // Read off in centimetres by mistake. The number stays as it was typed, and is not taken.
    await page.getByRole("textbox", { name: "Length of the line to the side" }).fill("9.95");
    await page.keyboard.press("Tab");
    await expect(page.getByText("One of the numbers is too far off for a printer.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Correct my PDFs" })).toBeDisabled();
    await expect(page.getByRole("textbox", { name: "Length of the line to the side" })).toHaveValue("9.95");
    await page.getByRole("textbox", { name: "Length of the line to the side" }).fill("99.5");
    await expect(page.getByText("Prints move by")).toBeVisible();
    await shoot(page, "app-printer");
    expect(await serious(page)).toEqual([]);
    await page.getByRole("button", { name: "Correct my PDFs" }).click();
    await expect(side(page).getByText("Corrected for this paper")).toBeVisible();
    const { bytes } = await downloaded(page, () => page.getByRole("button", { name: "Download PDF" }).click());
    // The page is scaled by 100 / 99.5 and moved back.
    expect(readPdf(bytes).contents[0]).toContain("1.005025 0 0 1.000000");
  });
});

test.describe("tables", () => {
  test("opens a file, and another design finds its columns", async ({ page }) => {
    const problems = watch(page);
    await openEditor(page);
    const rows = Array.from({ length: 1500 }, (_, index) => `Guest ${index + 1},Table ${1 + (index % 40)},G-${String(index + 1).padStart(5, "0")}`);
    await files(page).setInputFiles(csv("Harvest_dinner.csv", `Guest,Table,Ticket no\n${rows.join("\n")}\n`));
    await expect(page.getByText("Opened Harvest_dinner.csv")).toBeVisible();
    await expect(cell(page, "Guest", 1)).toHaveValue("Guest 1");
    await expect(page.locator(".source-name")).toContainText("1500 rows");
    await page.waitForTimeout(500);
    await shoot(page, "app-table-own");
    // The last row is one key press away, and only a few rows are in the page.
    await page.locator(".grid").evaluate((grid) => grid.scrollTo(0, grid.scrollHeight));
    await expect(cell(page, "Guest", 1500)).toBeVisible();
    expect(await page.locator(".grid tbody tr").count()).toBeLessThan(40);
    await page.getByRole("searchbox", { name: "Find records" }).fill("table 40");
    await expect(page.locator(".source-name")).toContainText("37 of 1500 rows are printed");
    await page.getByRole("button", { name: "Clear filters" }).click();
    const { name, bytes } = await downloaded(page, () => page.getByRole("button", { name: "Download PDF" }).click());
    expect(name).toBe("Harvest dinner.pdf");
    expect(readPdf(bytes).pages).toBe(150);
    expect(problems).toEqual([]);
  });

  test("reads a file again the other way, and undo leads back to the file before", async ({ page }) => {
    await openEditor(page);
    await files(page).setInputFiles(csv("beds.csv", "sep=;\nPlant;Bed\nLeek;1\nChard;2\n"));
    await expect(cell(page, "Plant", 2)).toHaveValue("Chard");
    await files(page).setInputFiles(csv("tools.csv", "Tool\nSpade\n"));
    await expect(cell(page, "Tool", 1)).toHaveValue("Spade");
    await bar(page, "Undo").click();
    await cell(page, "Plant", 1).fill("Leeks");
    await page.keyboard.press("Enter");
    // The switch belongs to the table in front, not to the file that was opened last.
    const names = page.getByRole("button", { name: "The first row holds the column names" });
    await page.getByRole("button", { name: "More for this table" }).click();
    await names.click();
    await expect(cell(page, "Column 1", 1)).toHaveValue("Plant");
    await expect(page.getByText("The table was read again, without your changes.")).toBeVisible();
    await bar(page, "Undo").click();
    await expect(cell(page, "Plant", 1)).toHaveValue("Leeks");
    await page.getByRole("button", { name: "More for this table" }).click();
    await expect(names).toHaveAttribute("aria-pressed", "true");
  });

  test("sorts, switches rows off and brings them back", async ({ page }) => {
    await openEditor(page);
    await page.locator(".grid").getByRole("button", { name: "Name", exact: true }).click();
    await page.getByRole("button", { name: "Sort upwards" }).click();
    await expect(page.locator(".grid tbody tr").first().getByRole("textbox").first()).toHaveValue("Dante Rossi");
    await page.getByRole("checkbox", { name: "Print row 12" }).uncheck();
    await expect(page.getByText("This row is switched off")).toHaveCount(0);
    await cell(page, "Name", 12).focus();
    await expect(page.getByText("This row is switched off, so it is not printed.")).toBeVisible();
    await expect(page.locator(".source-name")).toContainText("11 of 12 rows are printed");
    await page.waitForTimeout(350);
    await shoot(page, "app-table-off");
    // A row that is switched off and filtered out counts once.
    await page.getByRole("searchbox", { name: "Find records" }).fill("rae");
    await expect(page.locator(".source-name")).toContainText("1 of 12 rows are printed");
    await page.getByRole("button", { name: "Clear filters" }).click();
    await cell(page, "Name", 12).focus();
    await page.getByRole("button", { name: "Print it again" }).click();
    await expect(page.getByText("All 12 labels are ready")).toBeVisible();
  });

  test("takes cells from a spreadsheet, and says so when a file is no table", async ({ page }) => {
    await openEditor(page);
    await page.getByRole("button", { name: "Paste a table" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Paste a table or CSV" });
    await dialog.getByRole("textbox", { name: "Table data" }).fill("Plant\tBed\nLeek\t1\nChard\t2\nSorrel\t2");
    await expect(dialog.getByText("3 rows, 2 columns")).toBeVisible();
    await shoot(page, "app-paste");
    // Names alone are no table yet.
    await dialog.getByRole("textbox", { name: "Table data" }).fill("Plant\tBed");
    await dialog.getByRole("checkbox", { name: "The first row holds the column names" }).check();
    await expect(dialog.getByText("This table has column names but no rows yet.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Use pasted data" })).toBeDisabled();
    await dialog.getByRole("textbox", { name: "Table data" }).fill("Plant\tBed\nLeek\t1\nChard\t2\nSorrel\t2");
    await dialog.getByRole("button", { name: "Use pasted data" }).click();
    await expect(cell(page, "Plant", 3)).toHaveValue("Sorrel");
    for (const [name, text, says] of [
      ["empty.csv", "", "empty.csv is empty."],
      ["blank.csv", "\n\n", "This table is empty."],
      ["broken.xlsx", "this is no workbook", "broken.xlsx could not be read."],
      ["odd.labelflow", "{}", "odd.labelflow is not a file from LabelFlow, or it is damaged."],
    ] as const) {
      await files(page).setInputFiles(csv(name, text));
      await expect(page.getByRole("alert").filter({ hasText: says }).or(page.locator(".k-toast").filter({ hasText: says })).first()).toBeVisible();
    }
    await shoot(page, "app-wrong-file");
    // The table that was open is still there.
    await expect(cell(page, "Plant", 3)).toHaveValue("Sorrel");
  });

  test("pastes a block of cells and grows for it", async ({ page }) => {
    await openEditor(page);
    await page.locator(".grid").evaluate((grid) => grid.scrollTo(0, grid.scrollHeight));
    await cell(page, "Weight", 12).focus();
    await page.evaluate(() => navigator.clipboard.writeText("1 kg\t2000000000121\textra\n2 kg\t2000000000138\tmore"));
    await page.keyboard.press("ControlOrMeta+v");
    await expect(cell(page, "Weight", 13)).toHaveValue("2 kg");
    await expect(cell(page, "Column 6", 13)).toHaveValue("more");
    await bar(page, "Undo").click();
    await expect(cell(page, "Weight", 12)).toHaveValue("125 g");
    // A list of names with commas is one column.
    await cell(page, "Name", 11).focus();
    await page.evaluate(() => navigator.clipboard.writeText("Chen, Rae\nLee, Tom"));
    await page.keyboard.press("ControlOrMeta+v");
    await expect(cell(page, "Name", 12)).toHaveValue("Lee, Tom");
    await expect(cell(page, "Name", 11)).toHaveValue("Chen, Rae");
    await expect(cell(page, "Weight", 12)).toHaveValue("125 g");
  });

  test("saves the whole work as a file and opens it somewhere else", async ({ page, browser }) => {
    await openEditor(page);
    await files(page).setInputFiles([png(120, 80)]);
    await cell(page, "Name", 1).fill("Travelling jar");
    await page.keyboard.press("Enter");
    await page.locator(".bar").getByRole("button", { name: "More", exact: true }).click();
    const { name, bytes } = await downloaded(page, () => page.getByRole("button", { name: "Save the work as a file" }).click());
    expect(name).toBe("The little jam fair.labelflow");
    const other = await browser.newContext({ viewport: sizes.desktop });
    const there = await other.newPage();
    await openEditor(there);
    await files(there).setInputFiles({ name, mimeType: "application/octet-stream", buffer: bytes });
    await expect(cell(there, "Name", 1)).toHaveValue("Travelling jar");
    await expect(there.locator(".parts button").filter({ hasText: "picture.png" })).toBeVisible();
    await other.close();
  });
});

test("writes Cyrillic in the letters that most readers know, on the page and in the file", async ({ page }) => {
  // Sofia Sans has Bulgarian letters too, and takes them unless it is asked not to. They are wider, which tells the two apart.
  await openEditor(page, "/editor/?lang=uk");
  const [here, russian, bulgarian] = await page.evaluate(async () => {
    // Only the first name of the list. The one behind it stands for Arial, and where that is missing nothing would come.
    await document.fonts.load(`900 100px ${getComputedStyle(document.body).getPropertyValue("--narrow").split(",")[0]}`, "Дмитрий");
    const width = (lang: string, more = "") => {
      const name = document.createElement("span");
      Object.assign(name, { lang, textContent: "Дмитрий" });
      name.style.cssText = `position: absolute; font: 900 100px var(--narrow); ${more}`;
      document.body.append(name);
      const { width } = name.getBoundingClientRect();
      name.remove();
      return width;
    };
    return [width("uk"), width("ru"), width("bg", "font-language-override: normal !important")];
  });
  expect(here).toBeCloseTo(russian, 1);
  expect(bulgarian).toBeGreaterThan(here * 1.05);
  await shoot(page, "app-editor-uk");

  await openEditor(page, "/editor/?lang=en");
  await files(page).setInputFiles(csv("Guests.csv", "Name\nДмитрий\n"));
  await expect(cell(page, "Name", 1)).toHaveValue("Дмитрий");
  await page.waitForTimeout(500);
  await shoot(page, "app-editor-cyrillic");
  const { bytes } = await downloaded(page, () => page.getByRole("button", { name: "Download PDF" }).click());
  const shapes = lettering(readPdf(bytes));
  const common = await proportion(page, "Дмитрий", "ru");
  expect(await proportion(page, "Дмитрий", "bg")).toBeGreaterThan(common + 0.2);
  expect(shapes.some((shape) => Math.abs(shape - common) < 0.06), `${common} among ${shapes}`).toBe(true);
});

test("waits for letters that are still on their way", async ({ page }) => {
  await openEditor(page);
  await page.route("**/*.woff2", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  // The only name in Cyrillic is on the second sheet, so nothing on the screen has asked for its letters yet.
  await files(page).setInputFiles(csv("Guests.csv", `Name\n${Array.from({ length: 12 }, (_, index) => `Guest ${index + 1}\n`).join("")}Дмитрий\n`));
  await expect(cell(page, "Name", 1)).toHaveValue("Guest 1");
  const { bytes } = await downloaded(page, () => page.getByRole("button", { name: "Download PDF" }).click());
  const [shapes, wanted] = [lettering(readPdf(bytes)), await proportion(page, "Дмитрий", "ru")];
  expect(shapes.some((shape) => Math.abs(shape - wanted) < 0.06), `${wanted} among ${shapes}`).toBe(true);
});

test("is accessible with a part chosen, on the sheet and in the dark", async ({ page }) => {
  test.setTimeout(120_000);
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await openEditor(page);
    await side(page).getByRole("button", { name: "{Name}" }).click();
    expect(await serious(page)).toEqual([]);
    await shoot(page, `app-editor-part-${theme}`);
    await side(page).getByRole("button", { name: "Back to the whole label" }).click();
    await side(page).getByRole("button", { name: "{Code}" }).click();
    expect(await serious(page)).toEqual([]);
    await view(page, "Sheet").click();
    expect(await serious(page)).toEqual([]);
    await shoot(page, `app-sheet-${theme}`);
    await page.evaluate(() => indexedDB.databases().then((list) => list.forEach(({ name }) => name && indexedDB.deleteDatabase(name))));
  }
});

test("holds at every width in between, and from right to left", async ({ page }) => {
  test.setTimeout(120_000);
  for (const [width, height] of [[1024, 768], [820, 1180], [768, 1024], [360, 740]] as const) {
    await page.setViewportSize({ width, height });
    await openEditor(page);
    expect(await sticksOut(page), `at ${width}`).toEqual([]);
    await shoot(page, `app-editor-${width}`);
  }
  for (const [lang, width, height] of [["ar", 1440, 900], ["ar", 390, 844], ["de", 1440, 900], ["de", 390, 844], ["vi", 1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`/editor/?lang=${lang}`);
    await page.waitForFunction((wanted) => document.documentElement.lang === wanted, lang);
    await settle(page, 700);
    expect(await sticksOut(page), `${lang} at ${width}`).toEqual([]);
    await shoot(page, `app-editor-${lang}-${width}`);
  }
});
