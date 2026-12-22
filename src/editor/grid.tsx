"use client";
import { ArrowDownAZ, ArrowDownZA, ArrowUpDown, ChevronDown, CopyPlus, EllipsisVertical, Pencil, Plus, Tag, Trash2 } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { rtl, t } from "@/i18n";
import type { Order, Row, Table } from "@/label/table";
import { Menu, MenuItem } from "@/ui/menu";
import { useMedia } from "@/ui/use-media";
import { useSize } from "@/ui/use-size";
import type { Checks } from "./use-checks";
import "./grid.css";

/** What is being written into a cell, before it is part of the table. */
export type Typing = { row: number; column: number; text: string };
export type Focus = { row: number; column: number };

type Props = {
  table: Table;
  /** The rows as they are listed. */
  rows: readonly Row[];
  order: Order;
  /** The column that says how many copies, or -1. */
  copies: number;
  marks: Checks["rows"];
  focus: Focus;
  typing: Typing | null;
  onTyping: (typing: Typing | null) => void;
  onFocus: (focus: Focus) => void;
  onCell: (typing: Typing) => void;
  /** Cells copied from a spreadsheet land here. */
  onPaste: (focus: Focus, text: string) => void;
  onSwitch: (row: number, off: boolean) => void;
  onAddRow: (after?: number) => void;
  onRemoveRow: (row: number) => void;
  onAddColumn: () => void;
  onRename: (column: number) => void;
  onSort: (column: number | null, reverse: boolean) => void;
  onPlace: (column: number) => void;
  onCopies: (column: number | null) => void;
  onRemoveColumn: (column: number) => void;
  /** A column name is pulled towards the label. */
  onCarry: (column: number, event: React.PointerEvent<HTMLElement>) => void;
};

/** Room for a text in the table face, in pixels. */
const widthOf = (text: string) => [...text.slice(0, 40)].reduce((sum, sign) => sum + (sign > "\u2e7f" ? 16.5 : /[\dA-ZmwÀ-Þ@%&€£]/.test(sign) ? 10 : 8.3), 0);

/** The table behind the labels. Only the rows in sight are in the page, so five thousand scroll like fifty. */
export const Grid = memo(function Grid({ table, rows, order, copies, marks, focus, typing, onTyping, onFocus, onCell, onPaste, onSwitch, onAddRow, onRemoveRow, onAddColumn, onRename, onSort, onPlace, onCopies, onRemoveColumn, onCarry }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const { height } = useSize(box);
  const [top, setTop] = useState(0);
  const tall = useMedia("(max-width: 900px), (pointer: coarse)") ? 46 : 36;
  const head = tall + 2;
  const first = Math.max(0, Math.min(rows.length - 1, Math.floor(top / tall)) - 3);
  const last = Math.min(rows.length, Math.ceil((top + (height || 420)) / tall) + 3);
  const { columns } = table;

  const widths = useMemo(
    () =>
      table.columns.map((name, column) => {
        let widest = widthOf(name) + 34;
        for (const row of table.rows.slice(0, 150)) widest = Math.max(widest, widthOf(row.cells[column] ?? ""));
        return Math.round(Math.min(290, Math.max(96, widest + 24)));
      }),
    [table],
  );
  const places = useMemo(() => new Map(table.rows.map((row, index) => [row.id, index + 1])), [table.rows]);

  const reveal = (index: number) => {
    const list = box.current;
    if (!list || index < 0) return;
    const [from, to] = [index * tall, (index + 1) * tall];
    if (from < list.scrollTop) list.scrollTop = from;
    else if (to + head > list.scrollTop + list.clientHeight) list.scrollTop = to + head - list.clientHeight;
  };
  // Leafing through the labels leads through the table as well.
  const at = rows.findIndex((row) => row.id === focus.row);
  const follow = useRef(reveal);
  useEffect(() => {
    follow.current = reveal;
  });
  useEffect(() => follow.current(at), [at]);

  // A cell that the arrow keys move to may not be in the page yet. It gets the focus once it is.
  const wanted = useRef<(Focus & { caret?: number }) | null>(null);
  useEffect(() => {
    if (!wanted.current) return;
    const field = box.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[data-cell="${wanted.current.row}:${wanted.current.column}"]`);
    if (!field) return;
    const { caret } = wanted.current;
    wanted.current = null;
    field.focus();
    if (caret === undefined) field.select();
    else field.setSelectionRange(caret, caret);
  });
  const go = (index: number, column: number) => {
    const row = rows[index];
    if (!row || column < 0 || column >= columns.length) return false;
    wanted.current = { row: row.id, column };
    reveal(index);
    onFocus({ row: row.id, column });
    return true;
  };

  // Enter settles a cell, and so does the focus that leaves it right after. Once is enough.
  const settled = useRef<Typing | null>(null);
  const settle = (id: number, column: number) => {
    if (typing?.row !== id || typing.column !== column || settled.current === typing) return;
    settled.current = typing;
    onCell(typing);
    onTyping(null);
  };
  const press = (event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>, index: number, column: number) => {
    const field = event.currentTarget;
    const id = rows[index].id;
    const writing = typing?.row === id && typing.column === column;
    // Undo belongs to the cell while something is being written in it.
    if (writing && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.stopPropagation();
      return;
    }
    if (event.key === "Escape") {
      event.stopPropagation();
      if (writing) onTyping(null);
      else field.blur();
      return;
    }
    if (event.nativeEvent.isComposing || event.ctrlKey || event.metaKey) return;
    if (event.key === "Enter") {
      event.preventDefault();
      if (event.altKey) {
        // A line break inside the cell, as in a spreadsheet.
        const { value } = field;
        const from = field.selectionStart ?? value.length;
        onTyping({ row: id, column, text: `${value.slice(0, from)}\n${value.slice(field.selectionEnd ?? from)}` });
        wanted.current = { row: id, column, caret: from + 1 };
        return;
      }
      settle(id, column);
      if (!go(index + (event.shiftKey ? -1 : 1), column)) field.blur();
      return;
    }
    if (event.altKey || (event.shiftKey && event.key !== "Tab")) return;
    let [down, on] = [0, 0];
    if (event.key === "Tab") on = event.shiftKey ? -1 : 1;
    else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      // In a cell with several lines, up and down belong to the text while it is being written.
      if (writing && field instanceof HTMLTextAreaElement) return;
      down = event.key === "ArrowUp" ? -1 : 1;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      // In a page written from right to left, the next column is on the left. The words in the cell may run the other way.
      const right = event.key === "ArrowRight";
      on = right !== rtl() ? 1 : -1;
      // The cursor leaves the cell only from its ends.
      const whole = field.selectionStart === 0 && field.selectionEnd === field.value.length;
      const end = right !== (getComputedStyle(field).direction === "rtl") ? field.selectionStart === field.value.length : field.selectionEnd === 0;
      if (!whole && !end) return;
    } else return;
    if (go(index + down, column + on)) {
      event.preventDefault();
      settle(id, column);
    }
  };

  const visible = rows.slice(first, last);
  const reachable = visible.some((row) => row.id === focus.row) ? focus : { row: visible[0]?.id ?? 0, column: 0 };
  return (
    <div ref={box} className="grid" onScroll={(event) => setTop(event.currentTarget.scrollTop)} style={{ "--row": `${tall}px` } as React.CSSProperties}>
      <table aria-label={t("Table data")} aria-rowcount={rows.length + 1} style={{ minWidth: widths.reduce((sum, one) => sum + one, 96 + 60) }}>
        <colgroup>
          <col style={{ width: 96 }} />
          {widths.map((width, column) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: columns are told apart by their place
            <col key={column} style={{ width }} />
          ))}
          <col />
        </colgroup>
        <thead>
          <tr>
            <td className="grid-corner" />
            {columns.map((name, column) => (
              <th key={name} scope="col" aria-sort={order.sort === column ? (order.reverse ? "descending" : "ascending") : undefined}>
                <Menu
                  className="grid-name"
                  button={
                    <>
                      <span data-user-content="" onPointerDown={(event) => onCarry(column, event)}>
                        {name}
                      </span>
                      {copies === column && <CopyPlus size={15} aria-label={t("Number of copies")} />}
                      {order.sort === column ? order.reverse ? <ArrowDownZA size={16} aria-hidden="true" /> : <ArrowDownAZ size={16} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
                    </>
                  }
                >
                  <MenuItem icon={<Tag size={17} />} onClick={() => onPlace(column)}>
                    Put it on the label
                  </MenuItem>
                  <MenuItem icon={<CopyPlus size={17} />} on={copies === column} onClick={() => onCopies(copies === column ? null : column)}>
                    Use it as the number of copies
                  </MenuItem>
                  <hr />
                  <MenuItem icon={<ArrowDownAZ size={17} />} on={order.sort === column && !order.reverse} onClick={() => onSort(column, false)}>
                    Sort upwards
                  </MenuItem>
                  <MenuItem icon={<ArrowDownZA size={17} />} on={order.sort === column && order.reverse} onClick={() => onSort(column, true)}>
                    Sort downwards
                  </MenuItem>
                  {order.sort !== null && (
                    <MenuItem icon={<ArrowUpDown size={17} />} onClick={() => onSort(null, false)}>
                      Source order
                    </MenuItem>
                  )}
                  <hr />
                  <MenuItem icon={<Pencil size={17} />} onClick={() => onRename(column)}>
                    Rename the column
                  </MenuItem>
                  <MenuItem icon={<Trash2 size={17} />} disabled={columns.length < 2} onClick={() => onRemoveColumn(column)}>
                    Delete the column
                  </MenuItem>
                </Menu>
              </th>
            ))}
            <td className="grid-corner">
              <button type="button" className="grid-add" aria-label={t("Add a column")} title={t("Add a column")} onClick={onAddColumn}>
                <Plus size={18} aria-hidden="true" />
              </button>
            </td>
          </tr>
        </thead>
        <tbody data-user-content="">
          {first > 0 && (
            <tr>
              <td colSpan={columns.length + 2} style={{ height: first * tall, padding: 0 }} />
            </tr>
          )}
          {visible.map((row, offset) => {
            const index = first + offset;
            const place = places.get(row.id) ?? index + 1;
            const mark = row.off ? undefined : marks.get(row.id);
            return (
              <tr key={row.id} aria-rowindex={index + 2} data-active={row.id === focus.row ? "" : undefined} data-off={row.off ? "" : undefined} data-mark={mark?.weight}>
                <th scope="row">
                  <label>
                    <input type="checkbox" checked={!row.off} aria-label={t("Print row {number}", { number: place })} onChange={(event) => onSwitch(row.id, !event.target.checked)} />
                    <span>{place}</span>
                  </label>
                  {row.id === focus.row && (
                    <Menu className="grid-more" name={t("More for row {number}", { number: place })} button={<EllipsisVertical size={16} aria-hidden="true" />}>
                      <MenuItem icon={<Plus size={17} />} onClick={() => onAddRow(row.id)}>
                        {t("Add a row below")}
                      </MenuItem>
                      <MenuItem icon={<Trash2 size={17} />} onClick={() => onRemoveRow(row.id)}>
                        {t("Delete this row")}
                      </MenuItem>
                    </Menu>
                  )}
                </th>
                {columns.map((name, column) => {
                  const cell = typing?.row === row.id && typing.column === column ? typing.text : (row.cells[column] ?? "");
                  const field = {
                    "data-cell": `${row.id}:${column}`,
                    value: cell,
                    dir: "auto",
                    spellCheck: false,
                    autoComplete: "off",
                    tabIndex: reachable.row === row.id && reachable.column === column ? 0 : -1,
                    "aria-label": t("{column} in row {number}", { column: name, number: place }),
                    "aria-invalid": (mark?.weight === "stop" && mark.columns.has(name)) || undefined,
                    onFocus: () => {
                      if (focus.row !== row.id || focus.column !== column) onFocus({ row: row.id, column });
                    },
                    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onTyping({ row: row.id, column, text: event.target.value }),
                    onBlur: () => settle(row.id, column),
                    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => press(event, index, column),
                    onPaste: (event: React.ClipboardEvent) => {
                      const text = event.clipboardData.getData("text/plain").replace(/[\r\n]+$/, "");
                      if (!/[\t\n]/.test(text)) return;
                      event.preventDefault();
                      onPaste({ row: row.id, column }, text);
                    },
                  };
                  return (
                    // A field of one line would swallow the line breaks of an address.
                    <td key={name}>{cell.includes("\n") ? <textarea rows={1} {...field} /> : <input {...field} />}</td>
                  );
                })}
                <td />
              </tr>
            );
          })}
          {last < rows.length && (
            <tr>
              <td colSpan={columns.length + 2} style={{ height: (rows.length - last) * tall, padding: 0 }} />
            </tr>
          )}
        </tbody>
      </table>
      <button type="button" className="grid-new" onClick={() => onAddRow()}>
        <Plus size={18} aria-hidden="true" />
        <span>Add a row</span>
      </button>
    </div>
  );
});
