"use client";
import { ChevronLeft, ChevronRight, CircleCheck, CircleDashed, Loader, Maximize, Minus, Plus, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { plural, t } from "@/i18n";
import type { Reading } from "@/label/place";
import { Menu } from "@/ui/menu";
import { explain, figure } from "@/ui/words";
import type { Checks, Found } from "./use-checks";

/** Millimetres to pixels at the size paper has in the hand, by the rule of the web. */
const real = 96 / 25.4;

type LeafProps = {
  /** From 0. Below 0 when there is nothing to show. */
  at: number;
  count: number;
  /** What is being leafed through. */
  kind: "label" | "sheet";
  onGo: (at: number) => void;
};
/** The running number of what lies in front, with arrows to leaf on. */
export function Leaf({ at, count, kind, onGo }: LeafProps) {
  const [typed, setTyped] = useState<string | null>(null);
  const go = (text: string) => {
    const number = Number.parseInt(text, 10);
    if (Number.isFinite(number) && count) onGo(Math.min(count, Math.max(1, number)) - 1);
    setTyped(null);
  };
  const [back, on, name] = kind === "label" ? [t("Previous label"), t("Next label"), t("Number of the label")] : [t("Previous sheet"), t("Next sheet"), t("Number of the sheet")];
  const shown = at < 0 ? "–" : String(at + 1);
  return (
    <div className="leaf" translate="no">
      <button type="button" className="leaf-step" aria-label={back} title={back} disabled={at <= 0} onClick={() => onGo(at - 1)}>
        <ChevronLeft className="flip" size={26} aria-hidden="true" />
      </button>
      <input
        aria-label={name}
        inputMode="numeric"
        autoComplete="off"
        value={typed ?? shown}
        style={{ width: `${Math.max(1.4, Math.max((typed ?? shown).length, 1) * 0.56 + 0.5)}em` }}
        disabled={count < 2}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setTyped(event.target.value.replace(/\D/g, "").slice(0, 5))}
        onBlur={(event) => typed !== null && go(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") go(event.currentTarget.value);
          if (event.key === "Escape") setTyped(null);
        }}
      />
      <span className="leaf-of">{t("of {count}", { count })}</span>
      <button type="button" className="leaf-step" aria-label={on} title={on} disabled={at < 0 || at >= count - 1} onClick={() => onGo(at + 1)}>
        <ChevronRight className="flip" size={26} aria-hidden="true" />
      </button>
    </div>
  );
}

/** True once something has gone on for longer than anybody would overlook. */
function useLate(on: boolean): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!on) return;
    const timer = window.setTimeout(() => setLate(true), 700);
    return () => {
      window.clearTimeout(timer);
      setLate(false);
    };
  }, [on]);
  return on && late;
}

type VerdictProps = {
  checks: Checks;
  /** Columns the design asks for in vain. */
  missing: readonly { part: string; name: string }[];
  /** Rows whose number of copies could not be read. */
  guesses: readonly Reading[];
  /** How many labels there are now, and how many more did not fit into one file. */
  count: number;
  left: number;
  /** There is nothing on the label. */
  blank: boolean;
  onShow: (found: Found) => void;
  onPart: (part: string) => void;
  onRow: (row: number) => void;
  onSheet: () => void;
};
const mostGuesses = 20;
/** What a cell for the number of copies was taken for. */
export const guessed = ({ cell, count }: Reading) => plural(count, "“{cell}” is not a whole number. {count} label is printed for this row.", "“{cell}” is not a whole number. {count} labels are printed for this row.", { cell: cell.trim() });
/** Whether everything can be printed, and what to look at if not. */
export function Verdict({ checks, missing, guesses, count, left, blank, onShow, onPart, onRow, onSheet }: VerdictProps) {
  const late = useLate(checks.busy);
  if (!count) return null;
  if (blank)
    return (
      <p className="verdict" role="status" title={t("Nothing on the label yet")}>
        <CircleDashed size={20} aria-hidden="true" />
        <span>Nothing on the label yet</span>
      </p>
    );
  // A short check changes nothing on screen until its result is there, unless there are more labels now or fewer.
  const fine = !missing.length && !guesses.length && !left;
  if ((late || checks.count !== count) && fine)
    return (
      <p className="verdict" role="status">
        <Loader className="turns" size={19} aria-hidden="true" />
        <span>Checking the labels…</span>
      </p>
    );
  if (!checks.labels && fine) {
    const good = plural(checks.count, "{count} label is ready", "All {count} labels are ready");
    return (
      <p className="verdict" role="status" title={good}>
        <CircleCheck size={20} aria-hidden="true" />
        <span>{good}</span>
      </p>
    );
  }
  return (
    <Menu
      className="verdict verdict-bad"
      side="end"
      button={
        <>
          <TriangleAlert size={19} aria-hidden="true" />
          <span>{checks.labels ? plural(checks.labels, "{count} label needs a look", "{count} labels need a look") : missing.length ? t("A column is missing") : left ? t("Too many labels") : t("Look at the copies")}</span>
          {/* In a narrow bar only the number stands beside the sign. Screen readers still hear the words. */}
          {checks.labels > 0 && (
            <b className="verdict-count" aria-hidden="true">
              {figure(checks.labels)}
            </b>
          )}
        </>
      }
    >
      <div className="findings">
        {left > 0 && (
          <button type="button" className="menu-item" data-close="" onClick={onSheet}>
            <span>
              <strong>{t("Only the first {count} labels are printed.", { count: figure(count) })}</strong>
              <small>{t("The other {count} do not fit into one file. Ask for fewer copies, or print them with a second file.", { count: figure(left) })}</small>
            </span>
          </button>
        )}
        {missing.map(({ part, name }) => (
          <button key={part + name} type="button" className="menu-item" data-close="" onClick={() => onPart(part)}>
            <span>
              <strong>{t("The table has no column “{name}”.", { name })}</strong>
              <small>{t("Choose another column for this part.")}</small>
            </span>
          </button>
        ))}
        {guesses.slice(0, mostGuesses).map((reading) => (
          <button key={reading.row.id} type="button" className="menu-item" data-close="" onClick={() => onRow(reading.row.id)}>
            <span>
              <strong data-user-content="">{reading.row.cells.find((cell) => cell.trim()) ?? ""}</strong>
              <small>{guessed(reading)}</small>
            </span>
          </button>
        ))}
        {guesses.length > mostGuesses && <p>{plural(guesses.length - mostGuesses, "And {count} more row.", "And {count} more rows.")}</p>}
        {checks.list.map((found) => (
          <button key={`${found.index} ${found.finding.part} ${found.finding.text}`} type="button" className="menu-item" data-close="" onClick={() => onShow(found)}>
            {!found.every && <b translate="no">{found.index + 1}</b>}
            <span>
              {found.every ? <strong>Every label</strong> : <strong data-user-content="">{found.name || t("Empty row")}</strong>}
              <small>{explain(found.finding)}</small>
            </span>
          </button>
        ))}
        {checks.more > 0 && <p>{plural(checks.more, "And {count} more label.", "And {count} more labels.")}</p>}
      </div>
    </Menu>
  );
}

export function Zoom({ scale, zoom, onZoom }: { /** Pixels on screen for each millimetre. */ scale: number; zoom: number; onZoom: (zoom: number) => void }) {
  return (
    <div className="zoom">
      <button type="button" className="icon-button" aria-label={t("Zoom out")} title={t("Zoom out")} disabled={zoom <= 1.001} onClick={() => onZoom(zoom / 1.25)}>
        <Minus size={18} aria-hidden="true" />
      </button>
      <span translate="no" dir="ltr" title={t("Compared with the real size")}>
        {scale ? `${Math.round((scale / real) * 100)} %` : ""}
      </span>
      <button type="button" className="icon-button" aria-label={t("Zoom in")} title={t("Zoom in")} disabled={zoom >= 7.9} onClick={() => onZoom(zoom * 1.25)}>
        <Plus size={18} aria-hidden="true" />
      </button>
      {zoom > 1.001 && (
        <button type="button" className="icon-button" aria-label={t("Show all of it")} title={t("Show all of it")} onClick={() => onZoom(1)}>
          <Maximize size={17} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
