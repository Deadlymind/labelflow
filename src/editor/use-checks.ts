"use client";
// Looks at every label before it is printed, a few at a time, so that typing stays smooth.
import { useEffect, useState } from "react";
import { ruler } from "@/label/canvas";
import { type Finding, inspect, type Ready } from "@/label/draw";
import { fieldsOf, type Numbering, numberAt } from "@/label/fields";
import { hasPicture } from "@/label/pictures";
import type { Job } from "@/label/place";
import { useFonts, usePictures } from "@/ui/label-canvas";

export type Found = { index: number; row: number; name: string; finding: Finding };
export type Checks = {
  busy: boolean;
  /** How many labels there were when they were last looked through. */
  count: number;
  /** How many need a look, and how many of them cannot be printed as they are. */
  labels: number;
  stops: number;
  /** The first few, to show. */
  list: readonly Found[];
  /** The rows behind them, with the names of the columns that cause it. */
  rows: ReadonlyMap<number, { weight: Finding["weight"]; columns: ReadonlySet<string> }>;
};
const none: Checks = { busy: true, count: 0, labels: 0, stops: 0, list: [], rows: new Map() };
const mostShown = 60;

export function useChecks(ready: Ready, jobs: readonly Job[], numbering: Numbering): Checks {
  const [checks, setChecks] = useState(none);
  const fonts = useFonts();
  const pictures = usePictures();
  // biome-ignore lint/correctness/useExhaustiveDependencies: letters and pictures that arrive change what fits
  useEffect(() => {
    let timer = 0;
    let at = 0;
    let [labels, stops] = [0, 0];
    const list: Found[] = [];
    const rows = new Map<number, { weight: Finding["weight"]; columns: ReadonlySet<string> }>();
    const causes = new Map(ready.design.parts.map((part) => [part.id, part.kind === "text" || part.kind === "code" ? fieldsOf(part.text) : part.kind === "picture" && part.from ? [part.from] : []]));
    const work = () => {
      const until = performance.now() + 8;
      for (; at < jobs.length && performance.now() < until; at += 1) {
        const { row, copy } = jobs[at];
        if (copy) continue;
        const found = inspect(ready, { cells: row.cells, number: numberAt(numbering, at) }, ruler, hasPicture);
        if (!found.length) continue;
        labels += 1;
        const weight = found.some((finding) => finding.weight === "stop") ? "stop" : "look";
        if (weight === "stop") stops += 1;
        rows.set(row.id, { weight, columns: new Set(found.flatMap((finding) => causes.get(finding.part) ?? [])) });
        for (const finding of found) if (list.length < mostShown) list.push({ index: at, row: row.id, name: row.cells.find((cell) => cell.trim()) ?? "", finding });
      }
      if (at < jobs.length) timer = window.setTimeout(work);
      else setChecks({ busy: false, count: jobs.length, labels, stops, list, rows });
    };
    setChecks((old) => (old.busy ? old : { ...old, busy: true }));
    timer = window.setTimeout(work, 240);
    return () => window.clearTimeout(timer);
  }, [ready, jobs, numbering, fonts, pictures]);
  return checks;
}
