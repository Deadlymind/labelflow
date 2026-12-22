"use client";
// The label in front of all the others: the one on the stage, and the row that is marked in the table.
import { useCallback, useMemo, useState } from "react";
import { numberAt } from "@/label/fields";
import type { Row } from "@/label/table";
import type { Typing } from "./grid";
import type { Plan, Project } from "./project";

/** Its row, which copy of it, its place among all labels (-1 when it is not printed) and where it lies on the roll. */
type Place = { row: Row | undefined; copy: number; index: number; rank: number };

export function useFront({ table, shown, jobs }: Plan, { numbering }: Project) {
  const [at, setAt] = useState({ row: 1, copy: 0, column: 0 });
  /** What is being written into a cell. The label shows it before the table has it. */
  const [typing, setTyping] = useState<Typing | null>(null);

  // When its row is filtered out, the first one takes its place.
  const place = useMemo((): Place => {
    let index = jobs.findIndex((job) => job.row.id === at.row && job.copy === at.copy);
    if (index < 0) index = jobs.findIndex((job) => job.row.id === at.row);
    if (index >= 0) return { row: jobs[index].row, copy: jobs[index].copy, index, rank: index };
    const listed = shown.findIndex((row) => row.id === at.row);
    if (listed < 0) return jobs.length ? { row: jobs[0].row, copy: 0, index: 0, rank: 0 } : { row: shown[0], copy: 0, index: -1, rank: -0.5 };
    // A row that is switched off lies between the labels around it.
    const after = new Set(shown.slice(listed + 1).map((row) => row.id));
    const next = jobs.findIndex((job) => after.has(job.row.id));
    return { row: shown[listed], copy: 0, index: -1, rank: (next < 0 ? jobs.length : next) - 0.5 };
  }, [jobs, shown, at]);
  const { row } = place;

  const cells = useMemo(() => {
    if (!row) return [];
    return typing?.row === row.id ? table.columns.map((_, column) => (column === typing.column ? typing.text : (row.cells[column] ?? ""))) : row.cells;
  }, [row, typing, table.columns]);
  const values = useMemo(() => ({ cells, number: numberAt(numbering, Math.max(0, Math.ceil(place.rank))) }), [cells, numbering, place.rank]);
  /** This label and the two before and after it on the roll. */
  const labels = useMemo(() => {
    if (!row) return [];
    const around = [-2, -1, 1, 2].flatMap((offset) => {
      const index = (offset < 0 ? Math.ceil(place.rank) : Math.floor(place.rank)) + offset;
      const job = jobs[index];
      return job ? [{ offset, key: `${job.row.id}.${job.copy}`, shown: { cells: job.row.cells, number: numberAt(numbering, index) } }] : [];
    });
    return [...around, { offset: 0, key: `${row.id}.${place.copy}`, shown: values }];
  }, [row, place, jobs, numbering, values]);

  return {
    place,
    values,
    labels,
    typing,
    setTyping,
    /** The cell that has the cursor, or would have it. */
    focus: useMemo(() => ({ row: row?.id ?? 0, column: at.column }), [row?.id, at.column]),
    /** Brings a label to the front by its place among all labels. */
    show: useCallback(
      (index: number) => {
        const job = jobs[index];
        if (job) setAt((old) => ({ row: job.row.id, copy: job.copy, column: old.column }));
      },
      [jobs],
    ),
    /** Brings a row to the front. */
    go: useCallback((id: number, column?: number) => setAt((old) => ({ row: id, column: column ?? old.column, copy: old.row === id ? old.copy : 0 })), []),
  };
}
export type FrontLabel = ReturnType<typeof useFront>;
