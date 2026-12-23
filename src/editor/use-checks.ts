"use client";
// Looks at every label before it is printed, a few at a time, so that typing stays smooth.
import { useEffect, useState } from "react";
import { ruler } from "@/label/canvas";
import type { Ready } from "@/label/draw";
import { fieldsOf, type Numbering, numberAt, numberField } from "@/label/fields";
import { type About, type Finding, inspect } from "@/label/inspect";
import { pause } from "@/label/pause";
import { pictureOf } from "@/label/pictures";
import type { Job } from "@/label/place";
import { useFonts, usePictures } from "@/ui/label-canvas";

export type Found = { index: number; row: number; name: string; finding: Finding; /** It is the same on every label, so the design is to blame and not a row. */ every: boolean };
type Rows = ReadonlyMap<number, { weight: Finding["weight"]; columns: ReadonlySet<string> }>;
export type Checks = {
  busy: boolean;
  /** How many labels there were when they were last looked through. */
  count: number;
  /** How many need a look, with every copy counted. */
  labels: number;
  /** What is wrong with each label, by its place among all of them. One bit for each kind of trouble. */
  marks: Uint8Array;
  /** The first few, to show, and how many labels there are beyond them. */
  list: readonly Found[];
  more: number;
  /** The rows behind them, with the names of the columns that cause it. */
  rows: Rows;
};
export const bitOf: Record<About, number> = { crossed: 1, text: 2, scan: 4, picture: 8, small: 16 };
const none: Checks = { busy: true, count: 0, labels: 0, marks: new Uint8Array(), list: [], more: 0, rows: new Map() };
const mostShown = 60;
/** The same trouble with the same part. A wrong code is trouble of its own for each label. */
const keyOf = ({ part, text, values, weight }: Finding) => `${part} ${text} ${weight === "stop" ? JSON.stringify(values) : ""}`;

export function useChecks(ready: Ready, jobs: readonly Job[], numbering: Numbering): Checks {
  const [checks, setChecks] = useState(none);
  const fonts = useFonts();
  const pictures = usePictures();
  // biome-ignore lint/correctness/useExhaustiveDependencies: letters and pictures that arrive change what fits
  useEffect(() => {
    let over = false;
    let looked = 0;
    const flawed: { index: number; found: Finding[] }[] = [];
    // Copies are all alike, unless each of them carries its running number.
    const numbered = ready.design.parts.some((part) => (part.kind === "text" || part.kind === "code") && fieldsOf(part.text).includes(numberField));
    const work = async () => {
      const marks = new Uint8Array(jobs.length);
      let until = performance.now() + 8;
      for (let at = 0; at < jobs.length; at += 1) {
        const { row, copy } = jobs[at];
        if (copy && !numbered) {
          marks[at] = marks[at - 1];
          continue;
        }
        if (performance.now() > until) {
          await pause();
          if (over) return;
          until = performance.now() + 8;
        }
        looked += 1;
        const found = inspect(ready, { cells: row.cells, number: numberAt(numbering, at) }, ruler, pictureOf);
        if (!found.length) continue;
        flawed.push({ index: at, found });
        for (const { about } of found) marks[at] |= bitOf[about];
      }
      setChecks({ busy: false, count: jobs.length, marks, labels: marks.reduce((sum, mark) => sum + (mark ? 1 : 0), 0), ...sumUp(ready, jobs, flawed, looked) });
    };
    setChecks((old) => (old.busy ? old : { ...old, busy: true }));
    const timer = window.setTimeout(() => void work(), 240);
    return () => {
      over = true;
      window.clearTimeout(timer);
    };
  }, [ready, jobs, numbering, fonts, pictures]);
  return checks;
}

function sumUp(ready: Ready, jobs: readonly Job[], flawed: readonly { index: number; found: readonly Finding[] }[], looked: number): Pick<Checks, "list" | "more" | "rows"> {
  const times = new Map<string, number>();
  for (const { found } of flawed) for (const finding of found) times.set(keyOf(finding), (times.get(keyOf(finding)) ?? 0) + 1);
  const isEvery = (finding: Finding) => looked > 1 && times.get(keyOf(finding)) === looked;
  const causes = new Map(ready.design.parts.map((part) => [part.id, part.kind === "text" || part.kind === "code" ? fieldsOf(part.text) : part.kind === "picture" && part.from ? [part.from] : []]));
  const list: Found[] = [];
  const rows = new Map<number, { weight: Finding["weight"]; columns: ReadonlySet<string> }>();
  let more = 0;
  flawed.forEach(({ index, found }, nth) => {
    const { row } = jobs[index];
    const name = row.cells.find((cell) => cell.trim()) ?? "";
    if (nth === 0) for (const finding of found) if (isEvery(finding)) list.push({ index, row: row.id, name, finding, every: true });
    const own = found.filter((finding) => !isEvery(finding));
    if (!own.length) return;
    if (list.length < mostShown) for (const finding of own) list.push({ index, row: row.id, name, finding, every: false });
    else more += 1;
    // Several copies of a row can each have something of their own.
    const known = rows.get(row.id);
    rows.set(row.id, { weight: known?.weight === "stop" || own.some(({ weight }) => weight === "stop") ? "stop" : "look", columns: new Set([...(known?.columns ?? []), ...own.flatMap(({ part }) => causes.get(part) ?? [])]) });
  });
  return { list, more, rows };
}
