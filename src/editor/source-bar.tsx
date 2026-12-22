"use client";
import { ArrowUpDown, ClipboardPaste, CopyCheck, Ellipsis, FileDown, FolderOpen, ListRestart, Loader, Plus, Rows3, Search, TableProperties, X } from "lucide-react";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { plural, t } from "@/i18n";
import type { Order, Table } from "@/label/table";
import { Menu, MenuItem } from "@/ui/menu";
import type { Source } from "./use-source";

type Props = {
  table: Table;
  shown: number;
  order: Order;
  source: Source | null;
  /** The file that is being read right now. */
  reading: string | null;
  sample: boolean;
  onQuery: (query: string) => void;
  onOrder: (order: Partial<Pick<Order, "unique">> & { sorted?: false }) => void;
  onOpen: () => void;
  onPaste: () => void;
  onSource: (patch: { sheet?: number; header?: boolean }) => void;
  onAddRow: () => void;
  onAddColumn: () => void;
  onAll: () => void;
  onCsv: () => void;
  onSample: () => void;
};

/** The black edge of the table: where it comes from, and which rows are printed. */
export function SourceBar({ table, shown, order, source, reading, sample, onQuery, onOrder, onOpen, onPaste, onSource, onAddRow, onAddColumn, onAll, onCsv, onSample }: Props) {
  // The field keeps what is typed. The table follows as fast as it can.
  const [typed, setTyped] = useState(order.query);
  const late = useDeferredValue(typed);
  const sent = useRef(order.query);
  // Undo, another table and "Clear filters" change the search from outside.
  useEffect(() => {
    if (order.query === sent.current) return;
    sent.current = order.query;
    setTyped(order.query);
  }, [order.query]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only what is typed goes out
  useEffect(() => {
    if (late === sent.current) return;
    sent.current = late;
    onQuery(late);
  }, [late]);
  const count = table.rows.length;
  const off = table.rows.filter((row) => row.off).length;
  const narrowed = shown < count;
  return (
    <div className="source-bar">
      <div className="source-name">
        <h2 data-user-content="">{table.name || t("Your table")}</h2>
        <p role="status">
          {reading ? (
            <>
              <Loader className="turns" size={16} aria-hidden="true" /> {t("Reading {name}…", { name: reading })}
            </>
          ) : narrowed ? (
            t("{shown} of {count} rows are printed", { shown: shown - off, count })
          ) : off ? (
            t("{shown} of {count} rows are printed", { shown: count - off, count })
          ) : (
            plural(count, "{count} row", "{count} rows")
          )}
        </p>
      </div>
      {source && source.sheets.length > 1 && (
        <select className="bar-select" aria-label={t("Worksheet")} value={source.sheet} onChange={(event) => onSource({ sheet: Number(event.target.value) })} data-user-content="">
          {source.sheets.map((sheet, index) => (
            <option key={sheet.name} value={index}>
              {sheet.name}
            </option>
          ))}
        </select>
      )}
      <div className="bar-search">
        <Search size={18} aria-hidden="true" />
        <input type="search" data-search-field="" aria-label={t("Find records")} placeholder={t("Find records")} value={typed} onChange={(event) => setTyped(event.target.value)} />
        {(narrowed || typed) && (
          <button type="button" aria-label={t("Clear filters")} title={t("Clear filters")} onClick={() => {
            setTyped("");
            onQuery("");
            if (order.unique) onOrder({ unique: false });
          }}>
            <X size={17} aria-hidden="true" />
          </button>
        )}
      </div>
      <button type="button" className="bar-button" onClick={onOpen}>
        <FolderOpen size={18} aria-hidden="true" />
        <span>Open data file</span>
      </button>
      <button type="button" className="bar-button bar-paste" onClick={onPaste}>
        <ClipboardPaste size={18} aria-hidden="true" />
        <span>Paste a table</span>
      </button>
      <Menu className="bar-button bar-more" side="end" name={t("More for this table")} button={<Ellipsis size={20} aria-hidden="true" />}>
        <MenuItem icon={<ClipboardPaste size={17} />} onClick={onPaste}>
          Paste a table
        </MenuItem>
        <MenuItem icon={<CopyCheck size={17} />} on={order.unique} onClick={() => onOrder({ unique: !order.unique })}>
          Skip duplicate rows
        </MenuItem>
        {order.sort !== null && (
          <MenuItem icon={<ArrowUpDown size={17} />} onClick={() => onOrder({ sorted: false })}>
            Source order
          </MenuItem>
        )}
        {source && (
          <MenuItem icon={<TableProperties size={17} />} on={source.header} onClick={() => onSource({ header: !source.header })}>
            The first row holds the column names
          </MenuItem>
        )}
        {off > 0 && (
          <MenuItem icon={<Rows3 size={17} />} onClick={onAll}>
            Print every row again
          </MenuItem>
        )}
        <hr />
        <MenuItem icon={<Plus size={17} />} onClick={onAddRow}>
          Add a row
        </MenuItem>
        <MenuItem icon={<Plus size={17} />} onClick={onAddColumn}>
          Add a column
        </MenuItem>
        <MenuItem icon={<FileDown size={17} />} onClick={onCsv}>
          Download the table as CSV
        </MenuItem>
        {!sample && (
          <>
            <hr />
            <MenuItem icon={<ListRestart size={17} />} onClick={onSample}>
              Restore sample
            </MenuItem>
          </>
        )}
      </Menu>
    </div>
  );
}
