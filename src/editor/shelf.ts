// Things the visitor keeps in this browser beside the current work: designs, sheets and what their printer does.
import { useCallback, useEffect, useRef, useState } from "react";
import { readKey, writeKey } from "@/kit";
import { asideOf } from "@/kit/keep";
import { type Design, readDesign } from "@/label/design";
import type { Measured } from "@/label/calibrate";
import type { Picture } from "@/label/pictures";
import type { Stock } from "@/label/stock";
import { readStock } from "./project";

export type SavedDesign = { id: string; name: string; design: Design; pictures: readonly Picture[] };

/** Every place in the storage of the browser that LabelFlow writes to. The privacy page empties them all. */
export const shelves = {
  /** The work in progress, the version of another tab if there is one, and the pictures on both. */
  draft: "editor",
  other: asideOf("editor"),
  pictures: "labelflow.pictures",
  /** The work that was open before something else arrived from the home page. */
  earlier: "labelflow.earlier",
  designs: "labelflow.designs",
  stocks: "labelflow.stocks",
  printers: "labelflow.printers",
} as const;

type Change<T> = (list: T) => T;
type Shelf<T> = { list: T; /** Changes the list. False when this browser refuses to store anything. */ put: (how: Change<T>) => Promise<boolean> };

const after = <T>(list: T, changes: readonly Change<T>[]): T => changes.reduce((now, how) => how(now), list);

/** A list in the storage of the browser. Another window may change it too, so it is read again whenever this one is used, and before every change. */
function useShelf<T>(key: string, empty: T, read: (data: unknown) => T): Shelf<T> {
  const [list, setList] = useState(empty);
  /** Changes that are not stored yet. Where the browser stores nothing, they last as long as the page. */
  const waiting = useRef<Change<T>[]>([]);
  const last = useRef<Promise<unknown>>(Promise.resolve());
  // Nothing there may also mean that another tab has emptied the shelf.
  const stored = useCallback(() => readKey<unknown>(key).then((data) => (data === undefined ? empty : read(data))), [key, read, empty]);
  useEffect(() => {
    let active = true;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      stored().then(
        (kept) => {
          if (active) setList(after(kept, waiting.current));
        },
        () => undefined,
      );
    };
    load();
    document.addEventListener("visibilitychange", load);
    window.addEventListener("focus", load);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener("focus", load);
    };
  }, [stored]);
  const put = useCallback(
    (how: Change<T>) => {
      waiting.current = [...waiting.current, how];
      setList(how);
      const done = last.current.then(async () => {
        const changes = waiting.current;
        try {
          const next = after(await stored(), changes);
          await writeKey(key, next);
          waiting.current = waiting.current.filter((one) => !changes.includes(one));
          setList(after(next, waiting.current));
          return true;
        } catch {
          return false;
        }
      });
      last.current = done;
      return done;
    },
    [key, stored],
  );
  return { list, put };
}
type Named = { id: string };
export const putFirst = <T extends Named>(one: T): Change<T[]> => (list) => [one, ...list.filter(({ id }) => id !== one.id)];
export const without = <T extends Named>({ id }: Named): Change<T[]> => (list) => list.filter((one) => one.id !== id);
/** For undo: one thing goes back to its place, and everything that came later stays. */
export const putBack = <T extends Named>(one: T, at: number): Change<T[]> => (list) => (list.some(({ id }) => id === one.id) ? list : list.toSpliced(at, 0, one));

const isPicture = (data: unknown): data is Picture => typeof data === "object" && data !== null && "id" in data && "blob" in data && (data as Picture).blob instanceof Blob;
const readDesigns = (data: unknown): SavedDesign[] =>
  Array.isArray(data)
    ? data.flatMap((entry: unknown): SavedDesign[] => {
        if (typeof entry !== "object" || entry === null) return [];
        const { id, name, design: raw, pictures } = entry as Record<string, unknown>;
        const design = readDesign(raw);
        return design && typeof id === "string" ? [{ id, name: String(name ?? ""), design, pictures: Array.isArray(pictures) ? pictures.filter(isPicture) : [] }] : [];
      })
    : [];
const readStocks = (data: unknown): Stock[] => (Array.isArray(data) ? data.flatMap((entry: unknown) => readStock(entry) ?? []) : []);
const readPrinters = (data: unknown): Record<string, Measured> => {
  if (typeof data !== "object" || data === null) return {};
  return Object.fromEntries(
    Object.entries(data).filter((entry): entry is [string, Measured] => {
      const value: unknown = entry[1];
      return typeof value === "object" && value !== null && ["left", "top", "across", "down"].every((key) => typeof (value as Record<string, unknown>)[key] === "number");
    }),
  );
};
const noDesigns: SavedDesign[] = [];
const noStocks: Stock[] = [];
const noPrinters: Record<string, Measured> = {};

export const useDesigns = () => useShelf(shelves.designs, noDesigns, readDesigns);
export const useStocks = () => useShelf(shelves.stocks, noStocks, readStocks);
export const usePrinters = () => useShelf(shelves.printers, noPrinters, readPrinters);
/** A printer shifts every sheet of one size the same way. */
export const paperKey = ({ page }: Pick<Stock, "page">): string => `${Math.round(page.w)}x${Math.round(page.h)}`;
