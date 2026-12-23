import { describe, expect, it } from "vitest";
import { partOf } from "@/label/design";
import { divided, papers, stockOf } from "@/label/stock";
import type { Table } from "@/label/table";
import { codeColumn, newPart, newPictures } from "./parts";
import { aside, type EarlierWork, mostEarlier, readEarlier } from "./earlier";
import { designOf, listingOf, newProject, onStock, own, planOf, type Project, readProject, readStock, startWith, stillFree, tableOf, withTable, workOf } from "./project";

const guests: Table = {
  name: "Guests.csv",
  columns: ["Guest", "City", "Labels"],
  rows: [
    { id: 1, cells: ["Rae", "Oslo", "2"] },
    { id: 2, cells: ["Dia", "Lima", ""] },
    { id: 3, cells: ["Tom", "Oslo", "0"], off: true },
  ],
};
const plan = (project: Project) => {
  const table = tableOf(project);
  return planOf(project, table, designOf(project), listingOf(project, table, "en"));
};

describe("another table under the same design", () => {
  const sample = designOf(newProject());
  const mine: Project = { ...own(newProject()), table: guests, design: { ...sample, parts: sample.parts.flatMap((part) => (part.kind === "text" ? [{ ...part, text: "{Guest} from {City}" }] : [])).slice(0, 1) }, copiesFrom: "Labels", sort: "City", reverse: true, unique: true, query: "oslo", used: [2] };
  const table = (columns: string[], ...rows: string[][]): Table => ({ name: "Guests 2.csv", columns, rows: rows.map((cells, index) => ({ id: index + 1, cells })) });

  it("keeps the copies, the order and the used places when the columns are there again", () => {
    const { project, moved } = withTable(mine, table(["LABELS", "Guest", "City"], ["4", "Ivo", "Bern"]));
    expect(project).toMatchObject({ copiesFrom: "LABELS", sort: "City", reverse: true, unique: true, query: "", used: [2] });
    expect(moved).toEqual([]);
    expect(plan(project).jobs).toHaveLength(4);
    // It is another piece of work, so the old one keeps its place on the shelf.
    expect(project.work).not.toBe(mine.work);
  });

  it("forgets a column that is gone and names those it has guessed", () => {
    const { project, moved } = withTable(mine, table(["Person", "City"], ["Ivo", "Bern"]));
    expect(project).toMatchObject({ copiesFrom: null, sort: "City", reverse: true });
    expect(moved).toEqual([{ from: "Guest", to: "Person" }]);
    expect(withTable(mine, table(["Guest", "Town"], ["Ivo", "Bern"])).project).toMatchObject({ copiesFrom: null, sort: null, reverse: false });
  });
});

describe("work that made room for other work", () => {
  const stored = (name: string) => JSON.parse(JSON.stringify({ ...own(newProject()), name }));
  it("opens what the version before kept, one piece of work without a list", () => {
    const [only, ...rest] = readEarlier({ project: stored("Jars"), pictures: [] });
    expect(rest).toEqual([]);
    expect(only).toMatchObject({ name: "Jars", rows: 12, at: 0, pictures: [] });
    expect(readProject(only.project)).toMatchObject({ name: "Jars" });
    for (const nothing of [undefined, null, 7, {}, [], [{ project: 3 }]]) expect(readEarlier(nothing)).toEqual([]);
  });

  it("keeps the latest pieces of work, each of them once", () => {
    const entry = (id: string, at: number): EarlierWork => ({ id, at, name: id, rows: 1, project: stored(id), pictures: [] });
    let list: readonly EarlierWork[] = [];
    for (let day = 1; day <= 8; day += 1) list = aside(entry(`w${day}`, day))(list);
    expect(mostEarlier).toBe(6);
    expect(list.map(({ id }) => id)).toEqual(["w8", "w7", "w6", "w5", "w4", "w3"]);
    expect(aside(entry("w5", 9))(list).map(({ id, at }) => [id, at])).toEqual([["w5", 9], ["w8", 8], ["w7", 7], ["w6", 6], ["w4", 4], ["w3", 3]]);
    expect(readEarlier(list)).toEqual(list);
  });

  it("knows its name and its size", () => {
    expect(workOf(stored("Jars"))).toEqual({ name: "Jars", rows: 12 });
    expect(workOf({ ...stored(""), table: guests })).toEqual({ name: "Guests.csv", rows: 3 });
    expect(workOf("nothing")).toBeUndefined();
  });
});

describe("a project", () => {
  it("starts on a new sheet once every place is used up", () => {
    const places = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    expect(stillFree(places, stockOf("a4-10"))).toEqual([]);
    expect(stillFree(places.slice(1), stockOf("a4-10"))).toHaveLength(9);
    expect(readProject(JSON.parse(JSON.stringify({ ...newProject(), used: places })))?.used).toEqual([]);
  });

  it("starts with the sample on a sheet of the usual paper", () => {
    const first = plan(newProject("product", "letter"));
    expect([first.jobs.length, first.sheets, first.title]).toEqual([12, 2, "The little jam fair"]);
    expect(first.design.w).toBeCloseTo(101.6, 5);
  });

  it("goes around the places that are used up", () => {
    const project = { ...newProject(), used: [0, 1, 2] };
    expect(plan(project).free).toEqual([3, 4, 5, 6, 7, 8, 9]);
    expect(plan(project).sheets).toBe(2);
    // On another sheet those places mean nothing.
    expect(onStock(project, stockOf("a4-21")).used).toEqual([]);
  });

  it("counts copies from a column and leaves out rows that are switched off", () => {
    const jobs = plan({ ...newProject(), table: guests, design: designOf(newProject()), copiesFrom: "Labels" }).jobs;
    expect(jobs.map(({ row, copy }) => [row.id, copy])).toEqual([[1, 0], [1, 1], [2, 0]]);
  });

  it("gives every template its own sheet until somebody picks one", () => {
    const badge = startWith(newProject("product", "a4"), "badge");
    expect(badge.stock.id).toBe("a4-badges");
    const chosen = startWith(onStock(newProject(), stockOf("a4-21")), "badge");
    expect(chosen.stock.id).toBe("a4-21");
    expect([designOf(chosen).w, designOf(chosen).h]).toEqual([63.5, 38.1]);
  });

  it("keeps a design as it was drawn while other sheets are tried", () => {
    const mine = own(newProject());
    const there = onStock(mine, stockOf("a4-65"));
    expect(designOf(there).w).toBe(38.1);
    expect(designOf(onStock(there, mine.stock))).toEqual(designOf(mine));
  });

  it("shows where to cut on plain paper until somebody chooses something else", () => {
    const badges = newProject("badge");
    expect([plan(badges).guides, plan({ ...badges, guides: "lines" }).guides, plan({ ...badges, guides: "none" }).guides]).toEqual(["marks", "lines", "none"]);
    expect(plan(newProject()).guides).toBe("none");
    // No margin for the marks, so there are lines, and nothing at all to cut on a page of its own.
    expect(plan({ ...badges, guides: "marks", stock: divided("own-1", papers.a4, 2, 4, 5, 4) }).guides).toBe("lines");
    expect(plan(newProject("certificate")).guides).toBe("none");
    expect(onStock({ ...badges, guides: "none" }, stockOf("a4-cards")).guides).toBeNull();
    // Work of the first weeks knows lines only.
    const { guides: _, ...old } = JSON.parse(JSON.stringify(badges));
    expect(readProject({ ...old, cutLines: true })?.guides).toBe("lines");
    expect(readProject({ ...old, cutLines: false })?.guides).toBeNull();
  });

  it("comes back from the storage as it was", () => {
    const mine = { ...own(newProject()), name: "Jars", used: [2], copies: 3, sort: "Jam", guides: "lines" as const };
    const back = readProject(JSON.parse(JSON.stringify(mine)));
    expect(back).toMatchObject({ name: "Jars", used: [2], copies: 3, sort: "Jam", guides: "lines", stock: { id: "a4-10" } });
    expect(back?.table).toEqual(mine.table);
    expect(readProject(JSON.parse(JSON.stringify(newProject("jar"))))).toMatchObject({ table: null, design: "jar" });
  });

  it("mends or refuses what storage got wrong", () => {
    for (const wrong of [null, 7, [], {}, { stock: {}, design: "product" }, { ...newProject(), design: "toaster" }]) expect(readProject(wrong)).toBeUndefined();
    expect(readProject({ ...newProject(), copies: -4, used: [0, "x", 99], numbering: { start: "a" } })).toMatchObject({ copies: 1, used: [0], numbering: { start: 1, step: 1, digits: 1 } });
    const table = { name: "Odd", columns: ["A", "B"], rows: [{ id: 1, cells: ["x"] }, "nonsense", { cells: ["y", 5, "z"] }] };
    expect(readProject({ ...newProject(), table })?.table?.rows).toEqual([{ id: 1, cells: ["x", ""] }, { id: 3, cells: ["y", ""] }]);
    const twice = { name: "", columns: ["A", "A"], rows: [{ id: 4, cells: ["x"] }, { id: 4, cells: ["y"] }] };
    expect(readProject({ ...newProject(), table: twice })?.table).toEqual({ name: "", columns: ["A", "A 2"], rows: [{ id: 1, cells: ["x", ""] }, { id: 2, cells: ["y", ""] }] });
  });

  it("keeps own sheets only when they add up", () => {
    const sheet = { ...divided("own-1", papers.a4, 3, 5, 12, 3), name: "Cellar" };
    expect(readStock(JSON.parse(JSON.stringify(sheet)))).toEqual(sheet);
    expect(readStock({ ...sheet, w: 400 })).toBeUndefined();
  });
});

describe("new parts", () => {
  const design = designOf(newProject("empty"));
  const table = tableOf(newProject());

  it("find the column that holds codes", () => {
    expect(codeColumn(table)).toEqual({ column: "Code", code: "ean13" });
    expect(codeColumn({ ...guests, columns: ["Guest", "City", "SKU"] })).toEqual({ column: "SKU", code: "code128" });
    // Twelve digits are a UPC when they all fit, and otherwise somebody's own numbers.
    const shop = (...codes: string[]) => ({ name: "", columns: ["Item", "Barcode"], rows: codes.map((code, index) => ({ id: index + 1, cells: ["Pencil", code] })) });
    expect(codeColumn(shop("036000291452", "012345678905"))).toEqual({ column: "Barcode", code: "ean13" });
    expect(codeColumn(shop("200000000001", "200000000002"))).toEqual({ column: "Barcode", code: "code128" });
  });

  it("land in the middle, or where they are let go, and never outside", () => {
    const middle = newPart("text", { design, table });
    expect(middle.x + middle.w / 2).toBeCloseTo(design.w / 2, 1);
    const corner = newPart("qr", { design, table, at: { x: 99, y: 56 } });
    expect([corner.x + corner.w <= design.w + 0.01, corner.y + corner.h <= design.h + 0.01]).toEqual([true, true]);
    expect(newPart("text", { design, table, column: "Jam" })).toMatchObject({ text: "{Jam}" });
  });

  it("do not hide behind each other", () => {
    const first = newPart("box", { design, table });
    const second = newPart("box", { design: { ...design, parts: [first] }, table });
    expect([second.x - first.x, second.y - first.y]).toEqual([2, 2]);
    expect(partOf({ ...design, parts: [first, second] }, second.id)).toBe(second);
  });

  it("keep the proportions of a picture", () => {
    const picture = newPart("picture", { design, table, picture: { id: "p", w: 400, h: 100 } });
    expect(picture.w / picture.h).toBeCloseTo(4, 1);
  });

  it("spread several pictures over the label", () => {
    const logos = Array.from({ length: 7 }, (_, index) => ({ id: `logo-${index}`, w: 300, h: index % 2 ? 100 : 300 }));
    const parts = newPictures(logos, { design, table });
    parts.forEach((part, index) => {
      expect([part.x >= 0, part.y >= 0, part.x + part.w <= design.w, part.y + part.h <= design.h]).toEqual([true, true, true, true]);
      expect(part.w / part.h).toBeCloseTo(logos[index].w / logos[index].h, 1);
      for (const later of parts.slice(index + 1)) expect(part.x + part.w <= later.x || part.y + part.h <= later.y).toBe(true);
    });
  });
});
