// What would cost somebody a box of labels or an afternoon of work: copies, codes, columns, pictures, and work that has to make room.
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { expect, type Page, test } from "@playwright/test";
import * as xlsx from "xlsx";
import { bar, cell, csv, downloaded, files, onLabel, openEditor, readPdf, side, store, view } from "./bench";
import { png } from "./samples";
import { settle, shoot, sizes } from "./site";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize(sizes.desktop);
});

/** The colour somebody sees at a place in the window. */
async function seen(page: Page, spot: { x: number; y: number }): Promise<number[]> {
  const shot = await page.screenshot({ clip: { x: Math.round(spot.x), y: Math.round(spot.y), width: 1, height: 1 } });
  // Its data can lie in several pieces.
  const data: Buffer[] = [];
  for (let at = 8; at < shot.length; at += 12 + shot.readUInt32BE(at)) if (shot.toString("latin1", at + 4, at + 8) === "IDAT") data.push(shot.subarray(at + 8, at + 8 + shot.readUInt32BE(at)));
  // One pixel after the filter of its row, which has no neighbour to refer to.
  return [...inflateSync(Buffer.concat(data))].slice(1, 4);
}
/** The same on the label, in mm from its upper left corner. */
const colourAt = async (page: Page, x: number, y: number) => seen(page, await onLabel(page, x, y));

type Sheets = Record<string, xlsx.WorkSheet>;
const workbook = (name: string, sheets: Sheets) => ({ name, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from(xlsx.write({ SheetNames: Object.keys(sheets), Sheets: sheets }, { type: "array", bookType: "xlsx" }) as ArrayBuffer) });
const says = (page: Page) => page.locator(".k-toast");
const question = (page: Page) => page.getByRole("dialog", { name: "Before you print" });

test("counts copies the way people write numbers, and asks about the rest", async ({ page }) => {
  await openEditor(page);
  await files(page).setInputFiles(csv("Jars.csv", 'Jar,Copies\nPlum,"1,000"\nFig,\nPear,\nQuince,two\n'));
  await expect(cell(page, "Jar", 4)).toHaveValue("Quince");
  await view(page, "Sheet").click();
  await side(page).getByRole("combobox", { name: "How many of each" }).selectOption("=Copies");
  await expect(side(page).getByText("“1,000” counts as 1000 labels.")).toBeVisible();
  await expect(side(page).getByText("“two” is not a whole number. 1 label is printed for this row.")).toBeVisible();
  // 1000 + 1 + 1 + 1, ten on a sheet.
  await expect(page.getByText("1003 labels, 101 sheets")).toBeVisible();
  await side(page).getByRole("button", { name: "Show the first one" }).scrollIntoViewIfNeeded();
  await shoot(page, "app-copies");
  await page.getByRole("button", { name: "Download PDF" }).click();
  await expect(question(page)).toContainText("1 row has no clear number of copies.");
  await question(page).getByRole("button", { name: "Show the first one" }).click();
  await expect(page.getByRole("textbox", { name: "Number of the label" })).toHaveValue("1003");
  await cell(page, "Copies", 4).fill("2");
  await page.keyboard.press("Enter");
  await expect(page.getByText("All 1004 labels are ready")).toBeVisible();
  const { bytes } = await downloaded(page, () => page.getByRole("button", { name: "Download PDF" }).click());
  expect(readPdf(bytes).pages).toBe(101);
});

test("another version of a list keeps the copies and the order, and says which columns are a guess", async ({ page }) => {
  await openEditor(page);
  await files(page).setInputFiles(csv("May.csv", "Guest,City,Seats\nRae,Oslo,2\nDia,Lima,1\nTom,Bern,1\n"));
  await expect(cell(page, "Guest", 3)).toHaveValue("Tom");
  await page.locator(".grid").getByRole("button", { name: "City", exact: true }).click();
  await page.getByRole("button", { name: "Sort upwards" }).click();
  await view(page, "Sheet").click();
  const copies = side(page).getByRole("combobox", { name: "How many of each" });
  await copies.selectOption("=Seats");
  await expect(page.getByText("4 labels, 1 sheet")).toBeVisible();
  // The columns stand in another order, and somebody likes capitals.
  await files(page).setInputFiles(csv("June.csv", "SEATS,City,Guest\n3,Rome,Ivo\n4,Cork,Eda\n"));
  await expect(cell(page, "Guest", 1)).toHaveValue("Ivo");
  await expect(copies).toHaveValue("=SEATS");
  await expect(page.getByText("7 labels, 1 sheet")).toBeVisible();
  // Cork comes before Rome, whatever the file says.
  await expect(page.locator(".grid tbody tr").first().getByRole("textbox").first()).toHaveValue("4");
  await expect(says(page)).not.toContainText("guess");
  await files(page).setInputFiles(csv("July.csv", "Person,City\nIvo,Rome\nEda,Cork\n"));
  await expect(says(page)).toContainText("Check the label, because these columns are only a guess: “Person” for “Guest”.");
  await shoot(page, "app-guessed-columns");
  await expect(copies).toHaveValue("");
});

test("paper that is cut gets marks, and colour goes over the edge", async ({ page }) => {
  await openEditor(page, "/editor/?design=badge");
  await view(page, "Sheet").click();
  const guides = side(page).getByRole("combobox", { name: "Cut guides" });
  await expect(guides).toHaveValue("marks");
  await expect(side(page).getByText("goes 2 mm over it, so no white is left when a cut is not exact.")).toBeVisible();
  const paper = page.locator(".sheet-stage .sheet-page:not(.sheet-beside)");
  /** On US Letter, a badge ends 105.95 mm from the left and the next one begins 4 mm later. In the second row, the band goes from 75.9 to 91.7 mm. In the first one, a frame marks the label in front. */
  const besideTheBand = async () => {
    const box = await paper.boundingBox();
    if (!box) throw new Error("There is no sheet.");
    return seen(page, { x: box.x + (box.width * 107) / 215.9, y: box.y + (box.height * 84) / 279.4 });
  };
  await expect.poll(besideTheBand).toEqual([197, 50, 28]);
  await shoot(page, "app-cut-marks");
  const strokes = async () => {
    const { bytes } = await downloaded(page, () => page.getByRole("button", { name: "Download PDF" }).click());
    return readPdf(bytes).contents.map((content) => content.match(/ l S Q/g)?.length ?? 0);
  };
  // Four edges across and eight down, each with a mark at both ends.
  expect(await strokes()).toEqual([24, 24]);
  await guides.selectOption("lines");
  await expect.poll(besideTheBand).toEqual([255, 255, 255]);
  await shoot(page, "app-cut-lines");
  expect(await strokes()).toEqual([0, 0]);
});

test("says what a spreadsheet hides, and which of two tables it opens", async ({ page }) => {
  await openEditor(page);
  const jars = xlsx.utils.aoa_to_sheet([["Jar", "Price"], ["Plum", 3], ["Fig", 4], ["Pear", 5]]);
  jars["!rows"] = [{}, {}, { hidden: true }];
  jars.B4 = { t: "e", v: 0x2a, w: "#N/A" };
  await files(page).setInputFiles([workbook("Jars.xlsx", { Jars: jars }), csv("Crates.csv", "Crate\nOak\n")]);
  await expect(says(page)).toContainText("Opened Jars.xlsx");
  await expect(says(page)).toContainText("2 rows, 2 columns. Only one table can be open at a time, so the others were left out. What is hidden in the spreadsheet was left out. 1 cell holds an error such as #N/A and stays empty.");
  await shoot(page, "app-table-notes");
  await expect(cell(page, "Jar", 2)).toHaveValue("Pear");
  await expect(cell(page, "Price", 2)).toHaveValue("");
});

test("the bar over the table keeps its height and its buttons beside the panel, in long languages too", async ({ page }) => {
  const crew = xlsx.utils.aoa_to_sheet([["Name"], ["Ida Holm"], ["Ole Berg"]]);
  const room = () => page.locator(".source-bar").evaluate((bar: HTMLElement) => ({ high: bar.offsetHeight > 90, over: bar.scrollWidth - bar.clientWidth }));
  for (const lang of ["fr", "nl", "ja", "bn"]) {
    await page.setViewportSize({ width: 1024, height: 800 });
    await openEditor(page, `/editor/?lang=${lang}`);
    for (const sheets of [1, 2]) {
      if (sheets > 1) {
        await files(page).setInputFiles(workbook("Crew.xlsx", { Harbour: crew, Lighthouse: crew }));
        await expect(page.locator(".bar-select")).toBeVisible();
      }
      for (const width of [870, 960, 1024, 1100]) {
        await page.setViewportSize({ width, height: 800 });
        await expect.poll(room, `${lang}, ${sheets} sheets, ${width} px`).toEqual({ high: false, over: 0 });
      }
    }
    if (lang === "fr") await shoot(page, "app-bar-sheets");
  }
});

test("a later picture takes the place of an older one with the same name, for good", async ({ page }) => {
  const plain = (name: string, colour: [number, number, number]) => png(60, 60, () => [...colour, 255], name);
  const [green, blue] = [[31, 111, 74], [29, 79, 145]] as [number, number, number][];
  await openEditor(page);
  await files(page).setInputFiles(csv("Signs.csv", "Name,Sign\nRae,logo\nDia,logo\n"));
  await expect(cell(page, "Name", 2)).toHaveValue("Dia");
  await side(page).getByRole("button", { name: "Empty label" }).click();
  await files(page).setInputFiles([plain("logo.png", green)]);
  await expect(side(page).getByRole("heading", { name: "Picture" })).toBeVisible();
  const place = async (x: string, y: string) => {
    for (const [name, value] of [["Width", "20"], ["Height", "20"], ["From the left", x], ["From the top", y]] as const) await side(page).getByRole("textbox", { name, exact: true }).fill(value);
  };
  await place("5", "5");
  // A second one just like it, further to the right. It keeps the green picture, and the first follows the column.
  await side(page).getByRole("button", { name: "Duplicate" }).click();
  await place("60", "5");
  await side(page).getByRole("button", { name: "Back to the whole label" }).click();
  await side(page).getByRole("button", { name: "logo.png" }).last().click();
  await expect(side(page).getByRole("textbox", { name: "From the left" })).toHaveValue("5");
  await side(page).getByRole("combobox", { name: "Which picture" }).selectOption("=Sign");
  const [choose] = await Promise.all([page.waitForEvent("filechooser"), side(page).getByRole("button", { name: "Add the picture files" }).click()]);
  await choose.setFiles([plain("logo.png", blue)]);
  const both = async () => [await colourAt(page, 15, 15), await colourAt(page, 70, 15)];
  await expect.poll(both).toEqual([blue, green]);
  // The same table with its columns in capitals.
  await files(page).setInputFiles(csv("Signs 2.csv", "NAME,SIGN\nRae,logo\nDia,logo\n"));
  await expect(cell(page, "NAME", 2)).toHaveValue("Dia");
  await expect.poll(both).toEqual([blue, green]);
  await expect(page.getByText("Kept on this device")).toBeVisible();
  await page.waitForTimeout(600);
  await page.reload();
  await settle(page, 900);
  await expect(cell(page, "NAME", 2)).toHaveValue("Dia");
  await expect.poll(both).toEqual([blue, green]);
  await shoot(page, "app-same-name");
});

test("looking at other designs never costs anybody their work", async ({ page }) => {
  const from = async (link: string) => {
    await page.goto("/");
    await settle(page);
    await page.getByRole("link", { name: link }).click();
    await page.waitForURL("**/editor/");
    await settle(page, 700);
    // Long enough for the draft to be written.
    await page.waitForTimeout(1200);
  };
  const earlier = async () => {
    await bar(page, "More").click();
    await page.getByRole("button", { name: "Open your earlier work" }).click();
  };
  await openEditor(page);
  await cell(page, "Name", 2).fill("Edda Holm");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Kept on this device")).toBeVisible();
  // Two looks at a sample. Nobody has done anything to the first of them, so it is no work to keep.
  await from("Start with the jar label");
  await expect(page.getByText("Your earlier work is still here.")).toBeVisible();
  await from("Start with the name badge");
  await expect(page.getByText("Your earlier work is still here.")).toBeVisible();
  await earlier();
  await expect(cell(page, "Name", 2)).toHaveValue("Edda Holm");
  // Back at the badge, and this time something is changed.
  await bar(page, "Undo").click();
  await expect(cell(page, "Name", 2)).toHaveValue("Julian Park");
  await cell(page, "Name", 2).fill("Ole Berg");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1200);
  await from("Start with the certificate");
  await earlier();
  const list = page.getByRole("dialog", { name: "Your earlier work" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list.getByRole("listitem").first()).toContainText("12 rows");
  // Both have the same name. A small label shows which is the badge and which the product.
  await expect(list.locator("canvas")).toHaveCount(2);
  const drawn = await list.locator("canvas").evaluateAll((all) => all.map((canvas) => (canvas as HTMLCanvasElement).toDataURL()));
  expect(new Set(drawn).size).toBe(2);
  await shoot(page, "app-earlier-work");
  await list.getByRole("button", { name: "Delete “The little jam fair”" }).first().click();
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await says(page).filter({ hasText: "Deleted" }).getByRole("button", { name: "Undo" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await list.getByRole("listitem").first().getByRole("button").first().click();
  await expect(cell(page, "Name", 2)).toHaveValue("Ole Berg");
  await page.goto("/privacy/");
  await settle(page);
  await expect(page.locator(".packing dl")).toContainText("Earlier work");
});

test("opens everything that the version of 22 December has stored", async ({ page }) => {
  const old = JSON.parse(readFileSync("e2e/work-2026-12-22.json", "utf8"));
  await page.goto("/privacy/");
  await settle(page);
  await store(page, { ...old, editor: { ...old.editor, at: Date.now() - 86_400_000 } });
  await page.reload();
  await settle(page);
  const list = page.locator(".packing dl");
  for (const name of ["“Cellar shelves” with 2 rows", "“Attic boxes” with 1 row", "Fair badges", "Shelf strips", "for 1 size of paper"]) await expect(list).toContainText(name);
  await openEditor(page);
  await expect(cell(page, "Name", 1)).toHaveValue("Ida Holm");
  await expect(side(page).getByRole("button", { name: "Jam of {Jam}" })).toBeVisible();
  await expect(side(page).getByRole("button", { name: "Fair badges", exact: true })).toBeVisible();
  await view(page, "Sheet").click();
  await expect(page.getByText("4 labels, 1 sheet")).toBeVisible();
  await expect(page.getByRole("button", { name: "Place 2, used" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Place 3, Ida Holm" })).toBeVisible();
  await expect(side(page).getByText("Corrected for this paper")).toBeVisible();
  await expect(side(page).getByRole("combobox", { name: "Label stock" })).toContainText("Shelf strips");
  await bar(page, "More").click();
  await page.getByRole("button", { name: "Open your earlier work" }).click();
  await expect(cell(page, "Name", 1)).toHaveValue("Rae Quill");
});

test("an open menu stays with its button when the window changes", async ({ page }) => {
  await openEditor(page);
  await bar(page, "More").click();
  const beside = async () => {
    const [button, menu] = await Promise.all([bar(page, "More").boundingBox(), page.locator(".menu:popover-open").boundingBox()]);
    return button && menu ? [Math.abs(button.x + button.width - menu.x - menu.width), Math.abs(button.y + button.height + 6 - menu.y)].map(Math.round) : [];
  };
  expect(await beside()).toEqual([0, 0]);
  await page.setViewportSize({ width: 1180, height: 760 });
  await expect.poll(beside).toEqual([0, 0]);
});

test("two fingers zoom at the place they are at, and one moves the label", async ({ browser }) => {
  const context = await browser.newContext({ viewport: sizes.phone, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await openEditor(page);
  const hand = await context.newCDPSession(page);
  type Point = [x: number, y: number];
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", ...points: Point[]) => hand.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const frame = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  /** Moves every finger to its last place in ten steps. */
  const draw = async (...ways: [from: Point, to: Point][]) => {
    await touch("touchStart", ways[0][0]);
    if (ways[1]) await touch("touchStart", ways[0][0], ways[1][0]);
    for (let step = 1; step <= 10; step += 1) {
      await touch("touchMove", ...ways.map(([from, to]): Point => [from[0] + ((to[0] - from[0]) * step) / 10, from[1] + ((to[1] - from[1]) * step) / 10]));
      await frame();
    }
    await touch("touchEnd");
    await page.waitForTimeout(400);
  };
  const paper = async (what: string) => {
    const box = await page.locator(what).boundingBox();
    if (!box) throw new Error("There is no paper.");
    return box;
  };
  for (const [tab, what] of [["Label", ".stage-label[data-now]"], ["Sheet", ".sheet-stage .sheet-page:not(.sheet-beside)"]] as const) {
    await page.locator(".tabs").getByRole("button", { name: tab }).tap();
    await page.waitForTimeout(300);
    const before = await paper(what);
    // The place between the fingers, a third from the left. They start 60 pixels apart and end 150 pixels apart, 20 pixels lower.
    const [x, y] = [before.x + before.width / 3, before.y + before.height / 2];
    await draw([[x - 30, y], [x - 75, y + 20]], [[x + 30, y], [x + 75, y + 20]]);
    const large = await paper(what);
    expect(large.width / before.width, tab).toBeCloseTo(2.5, 1);
    // Nothing can be pulled further than its edge, and across there is enough of it.
    expect(Math.abs(large.x + large.width / 3 - x), tab).toBeLessThan(3);
    await shoot(page, `app-phone-zoom-${tab.toLowerCase()}`);
    // One finger moves it on.
    await draw([[260, y], [180, y]]);
    const moved = await paper(what);
    expect(moved.width, tab).toBeCloseTo(large.width, 0);
    expect(moved.x - large.x, tab).toBeLessThan(-50);
    // The buttons keep the middle of the view.
    await page.getByRole("button", { name: "Show all of it" }).tap();
    await expect.poll(async () => Math.round((await paper(what)).width)).toBe(Math.round(before.width));
  }
  // With a part chosen, a finger beside it moves the label all the same.
  await page.locator(".tabs").getByRole("button", { name: "Label" }).tap();
  const { x, y } = await onLabel(page, 20, 20);
  await page.touchscreen.tap(x, y);
  await expect(side(page).getByRole("textbox", { name: "Text", exact: true })).toHaveValue("{Name}");
  const small = await paper(".stage-label[data-now]");
  const middle = small.y + small.height / 2;
  await draw([[150, middle], [90, middle]], [[210, middle], [270, middle]]);
  const large = await paper(".stage-label[data-now]");
  expect(large.width / small.width).toBeCloseTo(3, 0);
  const below = large.y + large.height - 12;
  await draw([[240, Math.min(below, small.y + small.height + 8)], [150, Math.min(below, small.y + small.height + 8)]]);
  expect((await paper(".stage-label[data-now]")).x - large.x).toBeLessThan(-60);
  await context.close();
});

test("a sheet that is used up makes room for a new one, and a correction that was forgotten comes back", async ({ page }) => {
  await openEditor(page);
  await view(page, "Sheet").click();
  await side(page).getByRole("textbox", { name: "Skip the first" }).fill("9");
  await expect(page.getByRole("button", { name: "Place 9, used" })).toBeVisible();
  await page.getByRole("button", { name: "Place 10, Leila Santos" }).click();
  await expect(says(page)).toContainText("This sheet is used up, so the labels start on a new one.");
  await expect(page.getByRole("button", { name: "Place 1, Leila Santos" })).toBeVisible();
  await says(page).getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Place 9, used" })).toBeVisible();

  const match = side(page).getByRole("button", { name: "Match your printer" });
  const corrected = side(page).getByText("Corrected for this paper");
  await match.click();
  await page.getByRole("textbox", { name: "Left edge of the paper to the cross" }).fill("21.5");
  await page.getByRole("button", { name: "Correct my PDFs" }).click();
  await expect(corrected).toBeVisible();
  await match.click();
  await page.getByRole("button", { name: "Forget the correction" }).click();
  await expect(corrected).toHaveCount(0);
  await says(page).filter({ hasText: "without a correction" }).getByRole("button", { name: "Undo" }).click();
  await expect(corrected).toBeVisible();
});

test("asks before it sends labels with mistakes to another app", async ({ page }) => {
  await openEditor(page);
  await cell(page, "Code", 1).fill("2000000000016");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "1 label needs a look" })).toBeVisible();
  const [send, menu] = [page.locator(".bar-send"), page.locator(".k-menu:popover-open")];
  await send.click();
  await expect(question(page)).toContainText("1 label would come out with a crossed-out box instead of its code.");
  await expect(menu).toHaveCount(0);
  await question(page).getByRole("button", { name: "Send anyway" }).click();
  await expect(menu).toBeVisible();
  // Nobody is asked twice about the same labels.
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await send.click();
  await expect(menu).toBeVisible();
  await expect(question(page)).toHaveCount(0);
});

test("reads the short numbers of small packs and the long ones of cartons, and leaves a code out where there is none", async ({ page }) => {
  await openEditor(page);
  await files(page).setInputFiles(csv("Sweets.csv", "Sweet,EAN,Carton\nToffee,96385074,15400141288763\nFudge,73513537,10012345000017\nMint,,\n"));
  await expect(page.getByRole("button", { name: "1 label needs a look" })).toBeVisible();
  await side(page).getByRole("button", { name: "{EAN}" }).click();
  await expect(side(page).getByText("Scans as 96385074")).toBeVisible();
  await shoot(page, "app-ean8");
  await side(page).getByRole("checkbox", { name: "Leave the code out where its text is empty" }).check();
  await expect(page.getByText("All 3 labels are ready")).toBeVisible();
  await side(page).getByRole("radio", { name: "ITF-14" }).check({ force: true });
  await side(page).getByRole("textbox", { name: "Text of the code" }).fill("{Carton}");
  await expect(side(page).getByText("Scans as 15400141288763")).toBeVisible();
  await expect(page.getByText("All 3 labels are ready")).toBeVisible();
  await shoot(page, "app-itf14");
});

test("a started sheet lies the same way round in Arabic", async ({ page }) => {
  const first = async (lang: string) => {
    await page.goto(`/?lang=${lang}`);
    await page.waitForFunction((wanted) => document.documentElement.lang === wanted, lang);
    await settle(page, 600);
    const [sheet, spot] = await Promise.all([page.locator(".started .sheet").last().boundingBox(), page.locator(".started button.spot").first().boundingBox()]);
    return sheet && spot ? (spot.x - sheet.x) / sheet.width : -1;
  };
  // 4.65 mm of 210 mm from the left edge, wherever the words begin.
  expect(await first("en")).toBeCloseTo(4.65 / 210, 2);
  expect(await first("ar")).toBeCloseTo(4.65 / 210, 2);
});
