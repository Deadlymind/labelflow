// What the home page hands to the editor: the table as the visitor left it, and
// the design or sheet they were looking at. Kept for this tab only.
import { type Design, readDesign } from "@/label/design";
import { isTemplate, type TemplateId } from "@/label/templates";

export type Handover = {
  /** Only when the visitor changed something. Otherwise the editor starts with the sample in its own language. */
  table?: { name: string; columns: string[]; rows: string[][] };
  /** The template with its words and columns in the language of that table. */
  design?: Design;
  template?: TemplateId;
  stock?: string;
  used?: number[];
};
const key = "labelflow.handover";

export function handOver(what: Handover): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(what));
  } catch {
    // Without storage the editor opens with its own sample.
  }
}

/** Throws the parcel away unopened. */
export function forgetHandover(): void {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Without storage there is no parcel.
  }
}

const texts = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

/** Takes the parcel out of the storage, once. */
export function takeOver(): Handover | undefined {
  try {
    const text = sessionStorage.getItem(key);
    if (!text) return undefined;
    sessionStorage.removeItem(key);
    const data = JSON.parse(text) as Record<string, unknown>;
    const table = data.table as { name?: unknown; columns?: unknown; rows?: unknown } | undefined;
    return {
      ...(table && Array.isArray(table.rows) ? { table: { name: String(table.name ?? ""), columns: texts(table.columns), rows: table.rows.map(texts) } } : {}),
      ...(isTemplate(data.template) ? { template: data.template } : {}),
      ...(readDesign(data.design) ? { design: readDesign(data.design) } : {}),
      ...(typeof data.stock === "string" ? { stock: data.stock } : {}),
      ...(Array.isArray(data.used) ? { used: data.used.filter((place): place is number => Number.isInteger(place)) } : {}),
    };
  } catch {
    return undefined;
  }
}
