import { useMemo, useState } from "react";
import { type Handover, handOver } from "@/handover";
import { sampleTable } from "@/label/sample";
import { useLocale } from "@/use-locale";

export type Work = {
  columns: readonly string[];
  name: string;
  rows: readonly (readonly string[])[];
  edit: (row: number, column: number, text: string) => void;
};

/** The sample table of the home page with whatever the visitor typed over it. */
export function useWork(): Work {
  const language = useLocale();
  const [own, setOwn] = useState<Record<number, readonly string[]>>({});
  // biome-ignore lint/correctness/useExhaustiveDependencies: the sample is written in the language of the page
  const sample = useMemo(sampleTable, [language]);
  return useMemo(() => {
    const rows = sample.rows.map((row, index) => own[index] ?? row.cells);
    return {
      columns: sample.columns,
      name: sample.name,
      rows,
      edit: (row, column, text) => setOwn((old) => ({ ...old, [row]: (old[row] ?? rows[row]).with(column, text) })),
    };
  }, [sample, own]);
}

/** Takes the table to the editor as it stands. */
export const takeAlong = (work: Work, more: Omit<Handover, "table"> = {}) => handOver({ table: { name: work.name, columns: [...work.columns], rows: work.rows.map((cells) => [...cells]) }, ...more });
