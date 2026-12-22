"use client";
import { useEffect, useRef } from "react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

type Props = {
  /** Name and jam of each row. */
  rows: readonly (readonly string[])[];
  /** The row whose label came last. */
  active: number;
  onEdit: (row: number, column: number, text: string) => void;
};

/** The small table beside the machine. */
export function Rows({ rows, active, onEdit }: Props) {
  useLocale();
  const box = useRef<HTMLDivElement>(null);
  // The row being printed comes into view inside the table. The page itself stays where it is.
  useEffect(() => {
    const list = box.current;
    const row = list?.querySelector<HTMLElement>(`[data-row="${active}"]`);
    if (!list || !row) return;
    const head = list.querySelector("thead")?.offsetHeight ?? 0;
    const lowest = row.offsetTop + row.offsetHeight - list.clientHeight;
    if (row.offsetTop - head < list.scrollTop) list.scrollTop = row.offsetTop - head;
    else if (lowest > list.scrollTop) {
      // Whole rows only, so that none is cut by the names above.
      const first = [...list.querySelectorAll<HTMLElement>("tbody tr")].find((one) => one.offsetTop - head >= lowest);
      list.scrollTop = first ? first.offsetTop - head : lowest;
    }
  }, [active]);
  return (
    <div className="rows">
      <p id="rows-title">Type over a name and the next label carries it.</p>
      <div className="rows-list" ref={box}>
        <table aria-labelledby="rows-title">
          <thead>
            <tr>
              <td className="rows-number" />
              <th scope="col" className="rows-name">
                Name
              </th>
              <th scope="col">Jam</th>
            </tr>
          </thead>
          <tbody data-user-content="">
            {rows.map((cells, row) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the rows of this table never move
              <tr key={row} data-row={row} data-active={row === active ? "" : undefined}>
                <th scope="row">{row + 1}</th>
                {[0, 1].map((column) => (
                  <td key={column}>
                    <input
                      value={cells[column]}
                      maxLength={80}
                      spellCheck={false}
                      autoComplete="off"
                      aria-label={column ? t("Jam in row {number}", { number: row + 1 }) : t("Name in row {number}", { number: row + 1 })}
                      onChange={(event) => onEdit(row, column, event.target.value)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
