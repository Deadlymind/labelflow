"use client";
// What the table can be asked to do. The functions stay the same ones, so that typing does not draw every row again.
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import { addColumn, addRow, parseText, pasteCells, removeRows, setCell, switchRows } from "@/label/table";
import { type Popup, useStable } from "./bench";
import type { Load } from "./carry";
import type { Focus, Typing } from "./grid";
import type { Plan, Project } from "./project";
import type { FrontLabel } from "./use-front";
import type { Parts } from "./use-parts";
import type { Actions } from "./use-project";
import { unnamed } from "./use-source";

type Wish = { plan: Plan; project: Project; act: Actions; undo: () => void; front: FrontLabel; parts: Parts; pull: (load: Load) => (event: React.PointerEvent<HTMLElement>) => void; open: (popup: Popup) => void };

export function useRows({ plan: { table, shown }, project, act, undo, front, parts, pull, open }: Wish) {
  const back = { label: t("Undo"), onClick: undo };
  return useStable({
    onTyping: front.setTyping,
    onFocus: ({ row, column }: Focus) => front.go(row, column),
    onCell: ({ row, column, text }: Typing) => {
      const old = table.rows.find((one) => one.id === row);
      if (old && (old.cells[column] ?? "") !== text) act.table((now) => setCell(now, row, column, text));
    },
    onPaste: ({ row, column }: Focus, text: string) => {
      const block = parseText(text);
      front.setTyping(null);
      act.table((now) => pasteCells(now, row, column, block, shown, unnamed));
      toast.success(plural(block.length, "Pasted {count} row", "Pasted {count} rows"), { id: "paste", action: back });
    },
    onSwitch: (row: number, off: boolean) => act.table((now) => switchRows(now, new Set([row]), off)),
    onAddRow: (after?: number) => {
      const added = addRow(table, after);
      act.table(() => added.table);
      front.go(added.id, 0);
      // A filter would hide the empty row again at once.
      if (project.query) act.settings({ query: "" });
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
