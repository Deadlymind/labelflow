// Work that made room for other work. It is kept in this browser until somebody deletes it, or until too much has come after it.
import { isPicture, type Picture } from "@/label/pictures";
import { type Work, workOf } from "./project";

export type EarlierWork = Work & { id: string; /** When it was put aside. 0 when nobody wrote that down. */ at: number; project: unknown; pictures: readonly Picture[] };
/** The oldest goes when a seventh is put aside. */
export const mostEarlier = 6;

/** Until December 2026 only one piece of work was kept, without a list around it. */
export const readEarlier = (data: unknown): EarlierWork[] =>
  (Array.isArray(data) ? data : [data]).flatMap((entry: unknown): EarlierWork[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const { id, at, name, rows, project, pictures } = entry as Record<string, unknown>;
    const work = typeof name === "string" && typeof rows === "number" ? { name, rows } : workOf(project);
    if (!work) return [];
    return [{ ...work, id: typeof id === "string" ? id : "first", at: typeof at === "number" ? at : 0, project, pictures: Array.isArray(pictures) ? pictures.filter(isPicture) : [] }];
  });

/** Puts work first in the list. The same work from another day makes room for it. */
export const aside = (entry: EarlierWork) => (list: readonly EarlierWork[]): EarlierWork[] => [entry, ...list.filter(({ id }) => id !== entry.id)].slice(0, mostEarlier);
