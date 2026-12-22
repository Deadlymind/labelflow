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

type Shelf<T> = { list: T; ready: boolean; /** False when this browser refuses to store anything. */ put: (next: T) => Promise<boolean> };

/** A list in the storage of the browser. Another open tab may have changed it, so it is read again before every use of the page. */
function useShelf<T>(key: string, empty: T, read: (data: unknown) => T): Shelf<T> {
  const [list, setList] = useState(empty);
  const [ready, setReady] = useState(false);
  /** The list in the page is newer than the stored one, for as long as this browser cannot store it. */
  const ahead = useRef(false);
  useEffect(() => {
    let active = true;
    const load = () =>
      readKey<unknown>(key)
        .then((data) => {
          // Nothing there may also mean that another tab has emptied the shelf.
          if (active && !ahead.current) setList(data === undefined ? empty : read(data));
        })
        .catch(() => undefined)
        .finally(() => {
          if (active) setReady(true);
        });
    void load();
    const back = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", back);
    };
  }, [key, read, empty]);
  const put = useCallback(
    async (next: T) => {
      ahead.current = true;
      setList(next);
      try {
        await writeKey(key, next);
        ahead.current = false;
        return true;
      } catch {
        return false;
      }
    },
    [key],
  );
  return { list, ready, put };
}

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
