"use client";
// Tables that come in: files, pasted cells, worksheets.
import { useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import { openTable } from "@/label/open";
import { hasHeader, most, parseText, type Table, tableFrom, tooLong } from "@/label/table";
import type { Worksheet } from "@/label/workbook";
import { reasonOf } from "@/ui/words";
import { useLocale } from "@/use-locale";

export type Source = { name: string; sheets: readonly Worksheet[]; sheet: number; /** The first row holds the column names. */ header: boolean; /** Worksheets that the spreadsheet does not show. */ hidden?: number };
/** Columns of the label that the new table does not have, and what stands in for them. */
type Moved = readonly { from: string; to: string }[];
const mostNamed = 6;

export const unnamed = (number: number) => t("Column {number}", { number });

/** Goes along with a table through every change and every undo, until the page is closed. Storage and files leave it out. */
const origin = Symbol("origin");
type Traced = Table & { [origin]?: { source: Source; /** As it was read, before anybody changed it. */ first: Table } };

export const cutShort = (count: number) => plural(count, "{count} cell was longer than {most} letters and was cut.", "{count} cells were longer than {most} letters and were cut.", { most: most.letters });
/** What is worth knowing about a table that was just read. */
function notesOn({ sheets, sheet, hidden }: Source, moved: Moved): string[] {
  const { cells, hidden: unseen, errors } = sheets[sheet];
  const cut = tooLong(cells);
  const pairs = moved.slice(0, mostNamed).map(({ from, to }) => t("“{to}” for “{from}”", { from, to }));
  return [
    ...(moved.length ? [t("Check the label, because these columns are only a guess: {list}.", { list: `${pairs.join(", ")}${moved.length > mostNamed ? ", …" : ""}` })] : []),
    ...(unseen || hidden ? [t("What is hidden in the spreadsheet was left out.")] : []),
    ...(errors ? [plural(errors, "{count} cell holds an error such as #N/A and stays empty.", "{count} cells hold an error such as #N/A and stay empty.")] : []),
    ...(cut ? [cutShort(cut)] : []),
  ];
}

/** Reads worksheets into the project. The source stays at hand, so another worksheet is one click away. */
export function useSource(now: Table, take: (table: Table) => Moved, undo: () => void) {
  const language = useLocale();
  const came = (now as Traced)[origin];
  const [reading, setReading] = useState<string | null>(null);
  const turn = useRef(0);

  const show = (source: Source): { table: Table; notes: string[] } => {
    const { cells, beyond } = source.sheets[source.sheet];
    const table: Traced = tableFrom(cells, { name: source.name, header: source.header, unnamed, beyond });
    table[origin] = { source, first: table };
    return { table, notes: notesOn(source, take(table)) };
  };
  const back = { label: t("Undo"), onClick: undo };
  const say = (table: Table, text: string, notes: readonly string[]) =>
    toast.success(text, {
      id: "opened",
      description: `${plural(table.rows.length, "{count} row", "{count} rows")}, ${plural(table.columns.length, "{count} column", "{count} columns")}${notes.length ? `. ${notes.join(" ")}` : ""}`,
      // More to read takes longer.
      ...(notes.length ? { duration: 16_000 } : {}),
      action: back,
    });

  return {
    source: came?.source ?? null,
    reading,
    /** Opens a table file and hands the table back. A second one started meanwhile wins. `alone` is false when it came with others that have to wait. */
    open: async (file: File, alone = true): Promise<Table | undefined> => {
      turn.current += 1;
      const mine = turn.current;
      setReading(file.name);
      try {
        const { sheets, hidden, guessed } = await openTable(file, language);
        if (mine !== turn.current) return undefined;
        // A cover page without rows is not what people want to print.
        const filled = sheets.findIndex(({ cells }) => cells.filter((row) => row.some((cell) => cell.trim())).length > 1);
        const sheet = Math.max(0, filled);
        const { table, notes } = show({ name: file.name, sheets, sheet, header: hasHeader(sheets[sheet].cells), hidden });
        if (!alone) notes.unshift(t("Only one table can be open at a time, so the others were left out."));
        if (guessed) notes.push(t("The letters were read as {encoding}. If some look wrong, save the file as UTF-8.", { encoding: guessed }));
        say(table, t("Opened {name}", { name: file.name }), notes);
        return table;
      } catch (error) {
        if (mine === turn.current) toast.error(reasonOf(error, "This file could not be opened. Save it again as .xlsx or .csv and try that."), { id: "opened" });
        return undefined;
      } finally {
        if (mine === turn.current) setReading(null);
      }
    },
    /** Takes cells that were copied somewhere else. Returns what is wrong with them, if anything. */
    paste: (text: string, header?: boolean): string | undefined => {
      const cells = parseText(text);
      try {
        const { table, notes } = show({ name: "", sheets: [{ name: "", cells }], sheet: 0, header: header ?? hasHeader(cells) });
        // A file that is still being read must not take its place in a moment.
        turn.current += 1;
        setReading(null);
        say(table, t("Pasted a table"), notes);
        return undefined;
      } catch (error) {
        return reasonOf(error, "These cells could not be read.");
      }
    },
    /** Another worksheet, or the first row read the other way. */
    change: (patch: Partial<Pick<Source, "sheet" | "header">>) => {
      if (!came) return;
      const next = { ...came.source, ...patch };
      if (patch.sheet !== undefined && patch.header === undefined) next.header = hasHeader(next.sheets[next.sheet].cells);
      const changed = now.rows !== came.first.rows || now.columns !== came.first.columns;
      try {
        const { table, notes } = show(next);
        if (changed) toast.info(t("The table was read again, without your changes."), { id: "opened", description: notes.join(" ") || undefined, action: back });
        else if (notes.length) say(table, t("Opened {name}", { name: next.sheets[next.sheet].name || next.name }), notes);
      } catch (error) {
        toast.error(reasonOf(error, "This worksheet could not be read."), { id: "opened" });
      }
    },
  };
}
