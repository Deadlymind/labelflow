// The document of the editor: a table, a design, a sheet and how to fill it.
import { t } from "@/i18n";
import { guideKinds, type Guides, marksOn } from "@/label/cutting";
import { bind, type Design, newId, readDesign, resize } from "@/label/design";
import { type Ready, prepare } from "@/label/draw";
import { columnAt, type Numbering } from "@/label/fields";
import { freePlaces, jobsFor, type Run, sheetsFor } from "@/label/place";
import { sampleTable } from "@/label/sample";
import { placesOn, problemsOf, type Stock, stockOf } from "@/label/stock";
import { arrange, most, type Order, type Row, type Table, uniqueNames } from "@/label/table";
import { isTemplate, stockFor, template, templateFor, type TemplateId, titleFrom } from "@/label/templates";

export type Project = {
  /** Tells one piece of work from another. Empty in work that is older than this mark. */
  work: string;
  /** The name of the PDF. Empty takes the name of the table. */
  name: string;
  /** Null is the sample, which follows the language of the page until somebody changes it. */
  table: Table | null;
  /** A template that nobody has touched follows the language too. It goes with the sample: once the table is the visitor's own, so is the design. */
  design: Design | TemplateId;
  stock: Stock;
  /** The visitor picked this sheet, so another design has to fit it. Until then every design brings its own. */
  chosen: boolean;
  /** Places on the first sheet that are already empty. */
  used: readonly number[];
  copies: number;
  /** A column with the number of copies for each row. */
  copiesFrom: string | null;
  numbering: Numbering;
  /** Nothing as long as nobody has chosen. */
  guides: Guides | null;
  query: string;
  sort: string | null;
  reverse: boolean;
  unique: boolean;
};

type Paper = "a4" | "letter";
/** Most of the world prints on A4. North America and a few others do not. */
export const letterRegions: readonly string[] = ["US", "CA", "MX", "PH", "CL", "CO", "VE", "PR", "GT", "CR", "PA", "DO", "SV", "NI"];
export function usualPaper(): Paper {
  if (typeof navigator === "undefined") return "a4";
  return letterRegions.includes(/-([A-Z]{2})\b/.exec(navigator.language)?.[1] ?? "") ? "letter" : "a4";
}

/** Where the size of the label in work waits for the next visit, when it has to be known at once. */
export const sizeKey = "labelflow.size";

export function newProject(design: TemplateId = "product", paper: Paper = "a4"): Project {
  return {
    work: newId(),
    name: "",
    table: null,
    design,
    stock: stockFor(design, paper),
    chosen: false,
    used: [],
    copies: 1,
    copiesFrom: null,
    numbering: { start: 1, step: 1, digits: 1 },
    guides: null,
    query: "",
    sort: null,
    reverse: false,
    unique: false,
  };
}

/** Everything that follows from a project and is needed to show and print it. */
export type Plan = Run & {
  table: Table;
  design: Design;
  ready: Ready;
  order: Order;
  /** Rows as listed: filtered and sorted, including those that are switched off. */
  shown: readonly Row[];
  free: readonly number[];
  sheets: number;
  /** What helps to cut the labels out. */
  guides: Guides;
  title: string;
};

/** The design at the size of the sheet. A design is kept as it was last drawn, so trying other sheets and coming back changes nothing. */
export const designOf = ({ design, stock }: Pick<Project, "design" | "stock">): Design => (typeof design === "string" ? template(design, stock) : resize(design, stock.w, stock.h));
export const tableOf = (project: Pick<Project, "table">): Table => project.table ?? sampleTable();
const orderOf = ({ query, sort, reverse, unique }: Pick<Project, "query" | "sort" | "reverse" | "unique">, columns: readonly string[]): Order => {
  const at = sort === null ? -1 : columns.indexOf(sort);
  return { query, sort: at < 0 ? null : at, reverse, unique };
};

/** Makes sample and template the visitor's own, before the first change to either. */
export const own = (project: Project): Project & { table: Table; design: Design } => ({ ...project, table: tableOf(project), design: designOf(project) });

export const paperOf = ({ page }: Pick<Stock, "page">): Paper => (Math.abs(Math.min(page.w, page.h) - 215.9) < 0.5 ? "letter" : "a4");
/** Puts another template on the label. */
export function startWith(project: Project, id: TemplateId): Project {
  const stock = project.chosen ? project.stock : stockFor(id, paperOf(project.stock));
  const used = stock.id === project.stock.id ? project.used : [];
  if (project.table === null) return { ...project, design: id, stock, used };
  return { ...project, design: templateFor(id, stock, project.table), stock, used };
}

/** A sheet with every place used up is gone. The labels start on a new one. */
export const stillFree = (used: readonly number[], stock: Stock): readonly number[] => (used.length < placesOn(stock) ? used : []);

/** Another sheet under the same design. */
export const onStock = (project: Project, stock: Stock): Project => ({ ...project, stock, chosen: true, used: stillFree(project.used.filter((place) => stock.id === project.stock.id && place < placesOn(stock)), stock), guides: null });

/**
 * Another table under the same design. The design looks for its columns there, and what goes by a column stays
 * where the new table has it too. `moved` names the columns that were only guessed.
 */
export function withTable(project: Project, table: Table): { project: Project; moved: { from: string; to: string }[] } {
  const same = (name: string | null) => table.columns[columnAt(table.columns, name)] ?? null;
  const [copiesFrom, sort] = [same(project.copiesFrom), same(project.sort)];
  const next = { ...project, work: newId(), name: "", table, copiesFrom, sort, reverse: sort !== null && project.reverse, query: "" };
  if (typeof project.design === "string") return { project: { ...next, design: templateFor(project.design, project.stock, table) }, moved: [] };
  const { design, moved } = bind(designOf(project), table.columns, table.rows.slice(0, 60).map((row) => row.cells));
  return { project: { ...next, design }, moved };
}

type Listing = Run & Pick<Plan, "order" | "shown">;
/** Which rows are printed, how often and in which order. */
export function listingOf(project: Pick<Project, "query" | "sort" | "reverse" | "unique" | "copies" | "copiesFrom">, table: Table, language: string): Listing {
  const order = orderOf(project, table.columns);
  const shown = arrange(table.rows, order, language);
  const from = project.copiesFrom === null ? -1 : table.columns.indexOf(project.copiesFrom);
  return { order, shown, ...jobsFor(shown, project.copies, from < 0 ? null : from, table.rows) };
}

/** Paper that has to be cut gets marks where its margin has room for them, and lines where it has not, until somebody chooses something else. */
function guidesOf({ guides, stock }: Pick<Project, "guides" | "stock">): Guides {
  const room = marksOn(stock).length > 0;
  if (guides && (room || guides !== "marks")) return guides;
  if (!stock.plain) return "none";
  return room ? "marks" : placesOn(stock) > 1 ? "lines" : "none";
}

export function planOf(project: Project, table: Table, design: Design, listing: Listing): Plan {
  const free = freePlaces(project.stock, project.used);
  const guides = guidesOf(project);
  return { table, design, ready: prepare(design, table.columns, guides === "marks"), ...listing, free, guides, sheets: sheetsFor(listing.jobs.length, project.stock, free), title: project.name.trim() || titleFrom(table.name) || t("Labels") };
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const whole = (value: unknown, low: number, high: number, otherwise: number) => (typeof value === "number" && Number.isInteger(value) && value >= low && value <= high ? value : otherwise);
const text = (value: unknown, length = 200) => (typeof value === "string" ? value.slice(0, length) : "");

export function readStock(data: unknown): Stock | undefined {
  if (!record(data) || !record(data.page)) return undefined;
  const known = typeof data.id === "string" ? stockOf(data.id) : undefined;
  if (known && known.id === data.id) return known;
  const length = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
  const stock: Stock = {
    id: text(data.id, 60) || "own",
    ...(typeof data.name === "string" ? { name: text(data.name, 80) } : {}),
    kind: data.kind === "roll" ? "roll" : "sheet",
    page: { w: length(data.page.w), h: length(data.page.h) },
    cols: whole(data.cols, 1, 400, 1),
    rows: whole(data.rows, 1, 400, 1),
    w: length(data.w),
    h: length(data.h),
    round: Math.max(0, length(data.round)),
    left: length(data.left),
    top: length(data.top),
    across: length(data.across),
    down: length(data.down),
    ...(data.plain === true ? { plain: true } : {}),
  };
  return problemsOf(stock).length ? undefined : stock;
}

function readTable(data: unknown): Table | null {
  if (!record(data) || !Array.isArray(data.columns) || !Array.isArray(data.rows)) return null;
  const columns = uniqueNames(data.columns.slice(0, most.columns).map((name) => text(name, 80)), (number) => `Column ${number}`);
  if (!columns.length) return null;
  const rows = data.rows.slice(0, most.rows).flatMap((row: unknown, index): Row[] => {
    if (!record(row) || !Array.isArray(row.cells)) return [];
    const cells = row.cells;
    return [{ id: whole(row.id, 1, 1e9, index + 1), cells: columns.map((_, column) => text(cells[column], most.letters)), ...(row.off === true ? { off: true } : {}) }];
  });
  // Two rows with one number would change together.
  if (new Set(rows.map((row) => row.id)).size < rows.length) return { name: text(data.name), columns, rows: rows.map((row, index) => ({ ...row, id: index + 1 })) };
  return { name: text(data.name), columns, rows };
}

/** Brings back a project from the storage of the browser. What cannot be read falls back to the usual. */
export function readProject(data: unknown): Project | undefined {
  if (!record(data)) return undefined;
  const stock = readStock(data.stock);
  const table = readTable(data.table);
  const drawn = isTemplate(data.design) ? data.design : readDesign(data.design);
  if (!stock || !drawn) return undefined;
  // Sample and template go together, and so do an own table and an own design.
  const design = table && typeof drawn === "string" ? templateFor(drawn, stock, table) : drawn;
  const plain = newProject();
  const numbering = record(data.numbering) ? data.numbering : {};
  const used = Array.isArray(data.used) ? [...new Set(data.used.filter((place): place is number => Number.isInteger(place) && place >= 0 && place < placesOn(stock)))] : [];
  return {
    work: text(data.work, 40),
    name: text(data.name, 120),
    table: table ?? (typeof design === "string" ? null : sampleTable()),
    design,
    stock,
    chosen: data.chosen !== false,
    used: stillFree(used, stock),
    copies: whole(data.copies, 1, 1000, 1),
    copiesFrom: typeof data.copiesFrom === "string" ? data.copiesFrom : null,
    numbering: { start: whole(numbering.start, -1e9, 1e9, plain.numbering.start), step: whole(numbering.step, -1e6, 1e6, 1), digits: whole(numbering.digits, 1, 12, 1) },
    // Until December 2026 there were only lines, on or off, and off was no choice.
    guides: guideKinds.find((kind) => kind === data.guides) ?? (data.cutLines === true ? "lines" : null),
    query: "",
    sort: typeof data.sort === "string" ? data.sort : null,
    reverse: data.reverse === true,
    unique: data.unique === true,
  };
}

export type Work = { name: string; rows: number };
/** What a stored piece of work is called, and how large it is. */
export function workOf(data: unknown): Work | undefined {
  const project = readProject(data);
  if (!project) return undefined;
  const table = tableOf(project);
  return { name: project.name.trim() || table.name, rows: table.rows.length };
}
