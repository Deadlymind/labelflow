"use client";
import { Download } from "lucide-react";
import { useState } from "react";
import { t } from "@/i18n";
import { fileName, save, toast } from "@/kit";
import { correctionFrom, type Measured, plausible, slack, targetFor } from "@/label/calibrate";
import type { Stock } from "@/label/stock";
import { Dialog } from "@/ui/dialog";
import { NumberField } from "@/ui/field";
import { figure, measure, reasonOf } from "@/ui/words";
import { useLocale } from "@/use-locale";
import { useBench } from "./bench";
import type { Span } from "./drawing";
import { paperKey } from "./shelf";
import { notKept } from "./windows";

const names: Record<keyof Measured, string> = {
  left: "Left edge of the paper to the cross",
  top: "Upper edge of the paper to the cross",
  across: "Length of the line to the side",
  down: "Length of the line downwards",
};

function TestDrawing({ stock, lit }: { stock: Stock; lit: keyof Measured }) {
  const { w, h } = stock.page;
  const { left, top, across, down } = targetFor(stock.page);
  const line = Math.max(w, h) / 200;
  const short = Math.min(8, left, top) * 0.8;
  const spans: Record<keyof Measured, Span> = { left: { from: [0, top], to: [left, top] }, top: { from: [left, 0], to: [left, top] }, across: { from: [left, top], to: [left + across, top] }, down: { from: [left, top], to: [left, top + down] } };
  const { from, to } = spans[lit];
  return (
    <svg className="sheet-drawing" viewBox={`${-line * 4} ${-line * 4} ${w + line * 8} ${h + line * 8}`} aria-hidden="true">
      <rect className="paper white" width={w} height={h} />
      <path className="ruling" strokeWidth={line} d={`M${left - short} ${top}H${left + across}M${left} ${top - short}V${top + down}`} />
      <path className="span" strokeWidth={line * 2.6} d={`M${from[0]} ${from[1]}L${to[0]} ${to[1]}`} />
    </svg>
  );
}

/** Measures how a printer places and stretches a page, and draws the other way round from then on. */
export function PrinterWindow({ onClose }: { onClose: () => void }) {
  const language = useLocale();
  const { project, printers, keepPrinters } = useBench();
  const { stock } = project;
  const key = paperKey(stock);
  const target = targetFor(stock.page);
  const [measured, setMeasured] = useState<Measured>(printers[key] ?? target);
  const [lit, setLit] = useState<keyof Measured>("left");
  const [making, setMaking] = useState(false);
  const good = plausible(measured, target);
  const { dx, dy, sx, sy } = correctionFrom(measured, target);

  const testSheet = async () => {
    setMaking(true);
    try {
      const { makeTestSheet } = await import("@/label/print");
      const title = t("Test sheet for {size}", { size: measure(stock.page.w, stock.page.h) });
      const lines = [
        t("Print this page on plain paper at actual size, without “fit to page”."),
        t("Measure from the left and from the upper edge of the paper to the cross."),
        t("Then measure both lines, and type the four numbers into LabelFlow."),
      ];
      save(await makeTestSheet(stock, { title, lines }, language), fileName(title.replace(/[\u2066\u2069]/g, ""), "pdf"), { next: [] });
    } catch (error) {
      toast.error(reasonOf(error, "The test sheet could not be made. Close other tabs and try again."), { id: "saved" });
    } finally {
      setMaking(false);
    }
  };
  const keep = async (next: Measured | null) => {
    onClose();
    const { [key]: _, ...rest } = printers;
    const kept = await keepPrinters(next ? { ...rest, [key]: next } : rest);
    if (!kept) notKept();
    else toast.success(next ? t("Every PDF for this paper is corrected now.") : t("This paper prints without a correction again."), { id: "kept" });
  };
  return (
    <Dialog
      title="Match your printer"
      className="wide"
      onClose={onClose}
      foot={
        <>
          {!good && (
            <p className="says" data-bad="" role="alert">
              One of the numbers is too far off for a printer. Was the page printed at actual size?
            </p>
          )}
          {printers[key] && (
            <button type="button" className="btn second" onClick={() => void keep(null)}>
              Forget the correction
            </button>
          )}
          <button type="button" className="btn" disabled={!good} onClick={() => void keep(measured)}>
            Correct my PDFs
          </button>
        </>
      }
    >
      <div className="own-sheet">
        <div className="own-drawing">
          <TestDrawing stock={stock} lit={lit} />
          <p translate="no">{measure(stock.page.w, stock.page.h)}</p>
        </div>
        <div className="own-fields">
          <ol className="steps">
            <li>
              <p>Print the test sheet at actual size, without “fit to page”.</p>
              <button type="button" className="btn small second" disabled={making} onClick={() => void testSheet()}>
                <Download size={18} aria-hidden="true" />
                <span>Download the test sheet</span>
              </button>
            </li>
            <li>
              <p>Measure four lengths on the print with a ruler. The drawing shows which one.</p>
              <div className="own-numbers">
                {(Object.keys(names) as (keyof Measured)[]).map((one) => (
                  <NumberField key={one} label={names[one]} unit="mm" step={0.5} digits={2} min={Number((target[one] - slack(one, target)).toFixed(1))} max={Number((target[one] + slack(one, target)).toFixed(1))} value={measured[one]} onFocus={() => setLit(one)} onChange={(value) => setMeasured({ ...measured, [one]: value })} />
                ))}
              </div>
            </li>
          </ol>
          {good && (
            <p className="says" role="status" translate="no">
              {t("Prints move by {x} mm to the side and {y} mm up or down, and are scaled to {width} × {height} %.", { x: figure(dx, 2), y: figure(dy, 2), width: figure(sx * 100, 2), height: figure(sy * 100, 2) })}
            </p>
          )}
        </div>
      </div>
    </Dialog>
  );
}
