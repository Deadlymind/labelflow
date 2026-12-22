// What this browser holds for LabelFlow: the list on the privacy page, and the way to empty it.
import { readKey, removeKey, writeKey } from "@/kit";
import { type Project, readProject, sizeKey, tableOf } from "./project";
import { shelves } from "./shelf";

type Work = { name: string; rows: number };
export type Inventory = {
  work?: Work;
  /** The same work as it was in another tab. */
  other?: Work;
  earlier?: Work;
  designs: string[];
  stocks: string[];
  /** Sizes of paper with a correction. */
  papers: number;
};

const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
function workOf(data: unknown): Work | undefined {
  const project: Project | undefined = readProject(data);
  if (!project) return undefined;
  const table = tableOf(project);
  return { name: project.name.trim() || table.name, rows: table.rows.length };
}
const namesOf = (data: unknown): string[] => (Array.isArray(data) ? data.flatMap((entry: unknown) => (record(entry) ? [String(entry.name ?? "")] : [])) : []);

/** Looks through every shelf. Throws when this browser keeps nothing at all. */
export async function lookThrough(): Promise<Inventory> {
  const [draft, other, earlier, designs, stocks, printers] = await Promise.all([shelves.draft, shelves.other, shelves.earlier, shelves.designs, shelves.stocks, shelves.printers].map((key) => readKey<unknown>(key)));
  return {
    work: record(draft) ? workOf(draft.value) : undefined,
    other: record(other) ? workOf(other.value) : undefined,
    earlier: record(earlier) ? workOf(earlier.project) : undefined,
    designs: namesOf(designs),
    stocks: namesOf(stocks),
    papers: record(printers) ? Object.keys(printers).length : 0,
  };
}
export const isEmpty = ({ work, other, earlier, designs, stocks, papers }: Inventory): boolean => !work && !other && !earlier && !designs.length && !stocks.length && !papers;

/** Pictures lie in the storage itself. Before that is emptied, they need a place of their own. */
async function copyOf(value: unknown): Promise<unknown> {
  if (value instanceof Blob) return new Blob([await value.arrayBuffer()], { type: value.type });
  if (Array.isArray(value)) return Promise.all(value.map(copyOf));
  if (!record(value) || Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([name, one]) => [name, await copyOf(one)])));
}

/** Empties every shelf, and gives back a function that puts everything where it was. */
export async function clearShelves(): Promise<() => Promise<void>> {
  const keys = Object.values(shelves);
  const kept = await Promise.all(keys.map(async (key) => [key, await copyOf(await readKey<unknown>(key))] as const));
  await Promise.all(keys.map((key) => removeKey(key)));
  try {
    localStorage.removeItem(sizeKey);
  } catch {
    // Then there is nothing to remove.
  }
  return async () => {
    await Promise.all(kept.filter(([, value]) => value !== undefined).map(([key, value]) => writeKey(key, value)));
  };
}
