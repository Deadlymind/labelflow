"use client";
// Tables that come in: files, pasted cells, worksheets.
import { useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import { openTable } from "@/label/open";
import { hasHeader, parseText, type Table, tableFrom } from "@/label/table";
import type { Worksheet } from "@/label/workbook";
import { reasonOf } from "@/ui/words";
import { useLocale } from "@/use-locale";

export type Source = { name: string; sheets: readonly Worksheet[]; sheet: number; /** The first row holds the column names. */ header: boolean };

export const unnamed = (number: number) => t("Column {number}", { number });

/** Reads worksheets into the project. The source stays at hand until the page is closed, so another worksheet is one click away. */
export function useSource(take: (table: Table) => void, undo: () => void) {
  const language = useLocale();
  const [source, setSource] = useState<Source | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const turn = useRef(0);

  const show = (next: Source): Table => {
    const table = tableFrom(next.sheets[next.sheet].cells, { name: next.name, header: next.header, unnamed });
    take(table);
    setSource(next);
    return table;
  };
  const say = (table: Table, text: string, more = "") =>
    toast.success(text, {
      id: "opened",
      description: `${plural(table.rows.length, "{count} row", "{count} rows")}, ${plural(table.columns.length, "{count} column", "{count} columns")}${more ? `. ${more}` : ""}`,
      action: { label: t("Undo"), onClick: undo },
    });

  return {
    source,
    reading,
    /** Opens a table file. A second one started meanwhile wins. */
    open: async (file: File) => {
      turn.current += 1;
      const mine = turn.current;
      setReading(file.name);
      try {
        const { sheets, guessed } = await openTable(file, language);
        if (mine !== turn.current) return;
        // A cover page without rows is not what people want to print.
        const filled = sheets.findIndex(({ cells }) => cells.filter((row) => row.some((cell) => cell.trim())).length > 1);
        const sheet = Math.max(0, filled);
        const table = show({ name: file.name, sheets, sheet, header: hasHeader(sheets[sheet].cells) });
        say(table, t("Opened {name}", { name: file.name }), guessed ? t("The letters were read as {encoding}. If some look wrong, save the file as UTF-8.", { encoding: guessed }) : "");
      } catch (error) {
        if (mine === turn.current) toast.error(reasonOf(error, "This file could not be opened. Save it again as .xlsx or .csv and try that."), { id: "opened" });
      } finally {
        if (mine === turn.current) setReading(null);
      }
    },
    /** Takes cells that were copied somewhere else. Returns what is wrong with them, if anything. */
    paste: (text: string, header?: boolean): string | undefined => {
      const cells = parseText(text);
      try {
        const table = show({ name: "", sheets: [{ name: "", cells }], sheet: 0, header: header ?? hasHeader(cells) });
        say(table, t("Pasted a table"));
        return undefined;
      } catch (error) {
        return reasonOf(error, "These cells could not be read.");
      }
    },
    /** Another worksheet, or the first row read the other way. */
    change: (patch: Partial<Pick<Source, "sheet" | "header">>) => {
      if (!source) return;
      const next = { ...source, ...patch };
      if (patch.sheet !== undefined && patch.header === undefined) next.header = hasHeader(next.sheets[next.sheet].cells);
      try {
        show(next);
      } catch (error) {
        toast.error(reasonOf(error, "This worksheet could not be read."), { id: "opened" });
      }
    },
  };
}
