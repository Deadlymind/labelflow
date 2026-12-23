"use client";
// What the panels of the editor share, and two small helpers for handlers.
import { createContext, use, useEffect, useRef, useState } from "react";
import type { Design } from "@/label/design";
import type { Ready, Values } from "@/label/draw";
import type { Finding } from "@/label/inspect";
import type { Picture } from "@/label/pictures";
import type { Stock } from "@/label/stock";
import type { Plan, Project } from "./project";
import type { SavedDesign } from "./shelf";
import type { Measured } from "@/label/calibrate";
import type { Checks } from "./use-checks";
import type { Trouble } from "./use-export";
import type { Actions } from "./use-project";

/** Windows that open over the editor. */
export type Popup = { kind: "paste" } | { kind: "rename"; column: number } | { kind: "sheet" } | { kind: "printer" } | { kind: "design" } | { kind: "earlier" } | { kind: "trouble"; trouble: Trouble; sends: boolean; then: () => void };
export type Tab = "label" | "table" | "sheet";

export type Bench = {
  project: Project;
  plan: Plan;
  act: Actions;
  undo: () => void;
  /** The design as it looks right now, even while something is dragged. */
  design: Design;
  ready: Ready;
  selection: ReadonlySet<string>;
  select: (ids: ReadonlySet<string>) => void;
  /** What the label in front is filled with. */
  values: Values;
  checks: Checks;
  /** What is wrong with the label in front. */
  flaws: readonly Finding[];
  designs: readonly SavedDesign[];
  keepDesigns: (how: (list: SavedDesign[]) => SavedDesign[]) => Promise<boolean>;
  stocks: readonly Stock[];
  keepStocks: (how: (list: Stock[]) => Stock[]) => Promise<boolean>;
  printers: Readonly<Record<string, Measured>>;
  keepPrinters: (how: (list: Record<string, Measured>) => Record<string, Measured>) => Promise<boolean>;
  /** Reads picture files. Problems are told, so only the good ones come back. */
  takePictures: (files: readonly File[]) => Promise<Picture[]>;
  open: (popup: Popup) => void;
  go: (tab: Tab) => void;
  /** Brings a cell of the table into sight. */
  showCell: (row: number, column: string | null) => void;
};

export const BenchContext = createContext<Bench | null>(null);
export function useBench(): Bench {
  const bench = use(BenchContext);
  if (!bench) throw new Error("This belongs inside the editor.");
  return bench;
}

type Handlers = Record<string, (...given: never[]) => unknown>;
/** The same functions for as long as the component lives. What they do follows the latest render. */
export function useStable<T extends Handlers>(handlers: T): T {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  const [stable] = useState(() => Object.fromEntries(Object.keys(handlers).map((name) => [name, (...given: never[]) => latest.current[name](...given)])) as T);
  return stable;
}
