"use client";
import { ChevronDown, Pencil, Printer, SquareDashed, Trash2, TriangleAlert } from "lucide-react";
import { type ReactNode, useId } from "react";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import { isStraight } from "@/label/calibrate";
import { bleed, guideKinds, marksOn } from "@/label/cutting";
import { numberAt } from "@/label/fields";
import { byPlaces, edgeOf, placesOn, type Stock, stocks } from "@/label/stock";
import { Check, NumberField, Pick } from "@/ui/field";
import { figure, measure } from "@/ui/words";
import { useBench } from "./bench";
import { correctionOf } from "./correction";
import { SheetDrawing } from "./drawing";
import { guessed } from "./leaf-bar";
import { Card } from "./part-cards";
import { paperOf } from "./project";
import { putBack, without } from "./shelf";

/** Closer to the edge of the paper than this, in mm, most printers leave it white. */
const whiteEdge = 3;
const perPage = (stock: Stock) => t("{count} per page", { count: placesOn(stock) });
/** "21 per page, 63.5 × 38.1 mm (L7160)" */
function describe(stock: Stock): string {
  const size = measure(stock.w, stock.h);
  if (stock.name) return `${stock.name}, ${size}`;
  if (stock.kind === "roll") return size;
  return `${perPage(stock)}, ${size}${stock.codes ? ` (${stock.codes})` : ""}`;
}
const groups: readonly { title: string; holds: (stock: Stock) => boolean }[] = [
  { title: "Label sheets, A4", holds: (stock) => stock.kind === "sheet" && !stock.plain && paperOf(stock) === "a4" },
  { title: "Label sheets, US Letter", holds: (stock) => stock.kind === "sheet" && !stock.plain && paperOf(stock) === "letter" },
  { title: "Plain paper to cut", holds: (stock) => stock.plain === true },
  { title: "Rolls", holds: (stock) => stock.kind === "roll" },
];

/** The chosen paper as a small drawing. The list that opens is the one of the system. */
function StockPick({ stock, onChange, children }: { stock: Stock; onChange: (id: string) => void; children: ReactNode }) {
  const id = useId();
  const size = measure(stock.w, stock.h);
  return (
    <div className="field stock-pick">
      <label htmlFor={id}>Label stock</label>
      <div>
        <SheetDrawing stock={stock} />
        <p aria-hidden="true" translate="no">
          <b>{stock.name ?? size}</b>
          <span>{stock.name ? `${size}, ${perPage(stock)}` : `${perPage(stock)}${stock.codes ? ` (${stock.codes})` : ""}`}</span>
        </p>
        <ChevronDown size={18} aria-hidden="true" />
        <select id={id} value={stock.id} onChange={(event) => onChange(event.target.value)}>
          {children}
        </select>
      </div>
    </div>
  );
}

/** Everything about the paper and the order on it. */
export function SheetCards() {
  const { act, plan, project, stocks: own, keepStocks, printers, open, showCell } = useBench();
  const { stock, used, numbering, copies, copiesFrom } = project;
  const { table, jobs, sheets, guesses, thousands } = plan;
  const places = placesOn(stock);
  const mine = own.some((one) => one.id === stock.id);
  // A sheet that came with a saved file may not be on the shelf of this browser.
  const known = mine || stocks.some((one) => one.id === stock.id);
  const correction = correctionOf(printers, stock);
  const choose = (id: string) => {
    const next = [...own, ...stocks].find((one) => one.id === id);
    if (next) act.stock(next);
  };
  const forget = () => {
    const at = own.findIndex((one) => one.id === stock.id);
    void keepStocks(without(stock));
    toast.info(t("Deleted “{name}”.", { name: stock.name ?? "" }), { id: "stock", action: { label: t("Undo"), onClick: () => void keepStocks(putBack(own[at], at)) } });
  };
  return (
    <>
      <Card title="Paper">
        <StockPick stock={stock} onChange={choose}>
          {!known && <option value={stock.id}>{describe(stock)}</option>}
          {own.length > 0 && (
            <optgroup label={t("Your own sheets")} data-user-content="">
              {own.map((one) => (
                <option key={one.id} value={one.id}>
                  {describe(one)}
                </option>
              ))}
            </optgroup>
          )}
          {groups.map(({ title, holds }) => (
            <optgroup key={title} label={t(title)}>
              {byPlaces(stocks.filter(holds)).map((one) => (
                <option key={one.id} value={one.id}>
                  {describe(one)}
                </option>
              ))}
            </optgroup>
          ))}
        </StockPick>
        <div className="buttons">
          <button type="button" className="btn small second" onClick={() => open({ kind: "sheet" })}>
            {mine ? <Pencil size={17} aria-hidden="true" /> : <SquareDashed size={17} aria-hidden="true" />}
            <span>{mine ? "Change its measures" : "Describe your own sheet"}</span>
          </button>
          {mine && (
            <button type="button" className="icon-button" aria-label={t("Delete “{name}”", { name: stock.name ?? "" })} title={t("Delete “{name}”", { name: stock.name ?? "" })} onClick={forget}>
              <Trash2 size={18} aria-hidden="true" />
            </button>
          )}
        </div>
        {stock.kind === "sheet" && edgeOf(stock) < whiteEdge && <p className="hint">Most printers leave a few millimetres at the edge of the paper white. Keep words and codes away from there.</p>}
        {marksOn(stock).length > 0 ? (
          <>
            <Pick label="Cut guides" value={plan.guides} onChange={(kind) => act.settings({ guides: guideKinds.find((one) => one === kind) ?? null })}>
              <option value="none">{t("None")}</option>
              <option value="lines">{t("Thin lines around every label")}</option>
              <option value="marks">{t("Marks at the edge of the paper")}</option>
            </Pick>
            {plan.guides === "marks" && <p className="hint" translate="no">{t("Colour that reaches the edge of a label goes {size} mm over it, so no white is left when a cut is not exact.", { size: figure(bleed) })}</p>}
          </>
        ) : (
          places > 1 && <Check label="Cut guides" help="Thin lines around every label" checked={plan.guides === "lines"} onChange={(on) => act.settings({ guides: on ? "lines" : "none" })} />
        )}
      </Card>

      {stock.kind === "sheet" && places > 1 && (
        <Card title="A sheet that is already started">
          <p>Click the places on the first sheet that are empty by now. Printing goes around them.</p>
          <div className="pair">
            <NumberField label="Skip the first" digits={0} min={0} max={places - 1} value={used.every((place, index) => used.includes(index) && place < used.length) ? used.length : 0} onChange={(count) => act.settings({ used: Array.from({ length: count }, (_, place) => place) }, "used")} />
            <div className="beside">
              {used.length > 0 && (
                <button type="button" className="text-button" onClick={() => act.settings({ used: [] })}>
                  All places are free
                </button>
              )}
            </div>
          </div>
        </Card>
      )}

      <Card title="Copies">
        <Pick label="How many of each" value={copiesFrom === null || !table.columns.includes(copiesFrom) ? "" : `=${copiesFrom}`} onChange={(value) => act.settings({ copiesFrom: value ? value.slice(1) : null })}>
          <option value="">{t("The same for every row")}</option>
          {table.columns.map((name) => (
            <option key={name} value={`=${name}`}>
              {t("The number in “{column}”", { column: name })}
            </option>
          ))}
        </Pick>
        {copiesFrom === null || !table.columns.includes(copiesFrom) ? (
          <NumberField label="Copies" digits={0} min={1} max={1000} value={copies} onChange={(count) => act.settings({ copies: count }, "copies")} />
        ) : (
          <>
            <p className="hint">An empty cell prints one label, a 0 prints none.</p>
            {thousands && <p className="hint" translate="no">{plural(thousands.count, "“{cell}” counts as {count} label.", "“{cell}” counts as {count} labels.", { cell: thousands.cell.trim() })}</p>}
            {guesses.length > 0 && (
              <>
                <p className="says" data-bad="" role="status">
                  <TriangleAlert size={18} aria-hidden="true" />
                  <span translate="no">{guesses.length > 1 ? plural(guesses.length, "{count} row has no clear number of copies.", "{count} rows have no clear number of copies.") : guessed(guesses[0])}</span>
                </p>
                <button type="button" className="btn small second" onClick={() => showCell(guesses[0].row.id, copiesFrom)}>
                  Show the first one
                </button>
              </>
            )}
          </>
        )}
      </Card>

      <Card title="Running number">
        <div className="three">
          <NumberField label="Starts at" digits={0} min={-1e9} max={1e9} value={numbering.start} onChange={(start) => act.settings({ numbering: { ...numbering, start } }, "start")} />
          <NumberField label="Counts by" digits={0} min={-1e6} max={1e6} value={numbering.step} onChange={(step) => act.settings({ numbering: { ...numbering, step } }, "step")} />
          <NumberField label="Digits" digits={0} min={1} max={12} value={numbering.digits} onChange={(digits) => act.settings({ numbering: { ...numbering, digits } }, "digits")} />
        </div>
        {jobs.length > 0 && <p className="hint" translate="no">{t("From {first} to {last}. In a text it is written {sign}.", { first: numberAt(numbering, 0), last: numberAt(numbering, jobs.length - 1), sign: "{#}" })}</p>}
      </Card>

      <Card title="Your printer">
        {isStraight(correction) ? (
          <p>Print one sheet on plain paper first. If it lands beside the labels, a test sheet and a ruler put it right.</p>
        ) : (
          <p translate="no">{t("Corrected for this paper: {x} mm to the side, {y} mm up or down.", { x: figure(correction.dx, 1), y: figure(correction.dy, 1) })}</p>
        )}
        <button type="button" className="btn small second" onClick={() => open({ kind: "printer" })}>
          <Printer size={18} aria-hidden="true" />
          <span>Match your printer</span>
        </button>
      </Card>

      <p className="total" translate="no">
        {`${plural(jobs.length, "{count} label", "{count} labels")}, ${stock.kind === "roll" ? plural(sheets, "{count} page", "{count} pages") : plural(sheets, "{count} sheet", "{count} sheets")}`}
      </p>
    </>
  );
}
