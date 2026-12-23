"use client";
// What the table can be asked to do. The functions stay the same ones, so that typing does not draw every row again.
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import { addColumn, addRow, most, parseText, pasteCells, removeRows, setCell, switchRows, tooLong, widthOf } from "@/label/table";
import { type Popup, useStable } from "./bench";
import type { Load } from "./carry";
import type { Focus, Typing } from "./grid";
import type { Plan, Project } from "./project";
import type { FrontLabel } from "./use-front";
import type { Parts } from "./use-parts";
import type { Actions } from "./use-project";
import { cutShort, unnamed } from "./use-source";

type Wish = { plan: Plan; project: Project; act: Actions; undo: () => void; front: FrontLabel; parts: Parts; pull: (load: Load) => (event: React.PointerEvent<HTMLElement>) => void; open: (popup: Popup) => void };

export function useRows({ plan: { table, shown }, project, act, undo, front, parts, pull, open }: Wish) {
  const back = { label: t("Undo"), onClick: undo };
  const limit = () => t("Up to {count} rows at a time.", { count: most.rows });
  const tooWide = (count: number) => t("This table has {count} columns. LabelFlow takes up to {most}.", { count, most: most.columns });
  return useStable({
    onTyping: front.setTyping,
    onFocus: ({ row, column }: Focus) => front.go(row, column),
    onCell: ({ row, column, text }: Typing) => {
      const old = table.rows.find((one) => one.id === row);
      if (old && (old.cells[column] ?? "") !== text) act.table((now) => setCell(now, row, column, text));
    },
    onPaste: ({ row, column }: Focus, text: string) => {
      // Spreadsheets put tabs between cells. A comma belongs to the text: "Chen, Rae".
      const block = parseText(text, "\t");
      const room = shown.length - shown.findIndex((one) => one.id === row) + Math.max(0, most.rows - table.rows.length);
      const taken = Math.min(block.length, room);
      front.setTyping(null);
      act.table((now) => pasteCells(now, row, column, block, shown, unnamed));
      const width = Math.max(table.columns.length, column + widthOf(block));
      const cut = tooLong(block);
      const notes = [...(taken < block.length ? [limit()] : []), ...(width > most.columns ? [tooWide(width)] : []), ...(cut ? [cutShort(cut)] : [])];
      toast.success(plural(taken, "Pasted {count} row", "Pasted {count} rows"), { id: "paste", description: notes.join(" ") || undefined, action: back });
    },
    onSwitch: (row: number, off: boolean) => act.table((now) => switchRows(now, new Set([row]), off)),
    onAddRow: (after?: number) => {
      if (table.rows.length >= most.rows) {
        toast.info(limit(), { id: "row" });
        return;
      }
      const added = addRow(table, after);
      // One label for both changes makes them one step to undo.
      const step = `row ${added.id}`;
      act.table(() => added.table, step);
      front.go(added.id, 0);
      // A filter would hide the empty row again at once.
      if (project.query) act.settings({ query: "" }, step);
      requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-cell="${added.id}:0"]`)?.focus());
    },
    onRemoveRow: (row: number) => {
      const at = shown.findIndex((one) => one.id === row);
      const next = shown[at + 1] ?? shown[at - 1];
      act.table((now) => removeRows(now, new Set([row])));
      if (next) front.go(next.id);
      toast.info(t("Deleted a row."), { id: "row", action: back });
    },
    onAddColumn: () => {
      if (table.columns.length >= most.columns) {
        toast.info(tooWide(table.columns.length), { id: "row" });
        return;
      }
      act.table((now) => addColumn(now, unnamed(now.columns.length + 1)));
      open({ kind: "rename", column: table.columns.length });
    },
    onRename: (column: number) => open({ kind: "rename", column }),
    onSort: (column: number | null, reverse: boolean) => act.settings({ sort: column === null ? null : table.columns[column], reverse }),
    onPlace: (column: number) => parts.put("text", { column: table.columns[column] }),
    onCarry: (column: number, event: React.PointerEvent<HTMLElement>) => pull({ tool: "text", name: table.columns[column], column: table.columns[column] })(event),
    onCopies: (column: number | null) => act.settings({ copiesFrom: column === null ? null : table.columns[column] }),
    onRemoveColumn: (column: number) => {
      act.removeColumn(column);
      toast.info(t("Deleted the column “{name}”.", { name: table.columns[column] }), { id: "row", action: back });
    },
  });
}
