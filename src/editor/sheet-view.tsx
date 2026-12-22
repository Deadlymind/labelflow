"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { rtl, t } from "@/i18n";
import { canvasPen, ruler } from "@/label/canvas";
import { drawLabel, type Ready } from "@/label/draw";
import { type Numbering, numberAt } from "@/label/fields";
import { type Job, onSheet } from "@/label/place";
import { cornerOf, placesOn, type Stock } from "@/label/stock";
import { millimetres, useFonts, usePictures } from "@/ui/label-canvas";
import { useSize } from "@/ui/use-size";
import { useLocale } from "@/use-locale";
import "./sheet-view.css";

type Props = {
  ready: Ready;
  stock: Stock;
  jobs: readonly Job[];
  free: readonly number[];
  used: readonly number[];
  numbering: Numbering;
  cutLines: boolean;
  sheet: number;
  sheets: number;
  zoom: number;
  onScale: (scale: number) => void;
  /** The label that is open in the other view. */
  current: number;
  onUse: (place: number) => void;
  onShow: (index: number) => void;
};
const useDrawing = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** One sheet as it will come out of the printer. On the first one, a click marks a place as used up. */
export function SheetView({ ready, stock, jobs, free, used, numbering, cutLines, sheet, sheets, zoom, onScale, current, onUse, onShow }: Props) {
  useLocale();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const { width, height } = useSize(box);
  const { page } = stock;
  const margin = width < 620 ? 14 : 30;
  const fit = width ? Math.max(0.15, Math.min((width - 2 * margin) / page.w, (height - 2 * margin) / page.h, 9)) : 0;
  const scale = fit * zoom;
  useEffect(() => onScale(scale), [onScale, scale]);

  const fonts = useFonts();
  const pictures = usePictures();
  const labels = useMemo(() => onSheet(sheet, jobs.length, stock, free), [sheet, jobs.length, stock, free]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: fonts and pictures only say that it is time to draw again
  useDrawing(() => {
    if (!canvas.current || !scale) return;
    const context = millimetres(canvas.current, page.w, page.h, scale);
    if (!context) return;
    const pen = canvasPen(context);
    for (const { place, index } of labels) {
      const { x, y } = cornerOf(stock, place);
      pen.turned(x, y, 0, () => {
        drawLabel(pen, ready, { cells: jobs[index].row.cells, number: numberAt(numbering, index) }, ruler, rtl());
        if (cutLines) pen.box({ x: 0, y: 0, w: stock.w, h: stock.h }, { fill: null, colour: "#8d8674", thick: Math.max(0.1, 1 / scale), round: stock.round, oval: false });
      });
    }
  }, [ready, stock, jobs, labels, numbering, cutLines, scale, fonts, pictures]);

  const byPlace = useMemo(() => new Map(labels.map(({ place, index }) => [place, index])), [labels]);
  const gone = useMemo(() => new Set(sheet === 0 ? used : []), [sheet, used]);
  // The arrow keys walk over the sheet, so that Tab does not have to stop at every place.
  const [active, setActive] = useState(0);
  const count = placesOn(stock);
  const marking = sheet === 0 && stock.kind === "sheet" && count > 1;
  const walk = (event: React.KeyboardEvent, place: number) => {
    const side = rtl() ? -1 : 1;
    const by = { ArrowRight: side, ArrowLeft: -side, ArrowDown: stock.cols, ArrowUp: -stock.cols }[event.key];
    if (by === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    const next = place + by;
    if (next < 0 || next >= count) return;
    setActive(next);
    grid.current?.querySelector<HTMLElement>(`[data-place="${next}"]`)?.focus();
  };
  const spot = (place: number) => {
    const { x, y } = cornerOf(stock, place);
    return { left: x * scale, top: y * scale, width: stock.w * scale, height: stock.h * scale, borderRadius: Math.min(stock.round, 6) * scale };
  };
  return (
    <div ref={box} className="sheet-stage" data-zoomed={zoom > 1.001 ? "" : undefined}>
      <div className="sheet-room" style={{ minWidth: page.w * scale + 2 * margin * Math.min(1, zoom), minHeight: page.h * scale + 2 * margin * Math.min(1, zoom) }}>
        <div className="sheet-page" data-plain={stock.plain ? "" : undefined} data-more={sheet < sheets - 1 ? "" : undefined} style={{ width: page.w * scale, height: page.h * scale }}>
          {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own frame and legend */}
          <div ref={grid} role="group" aria-label={t("Places on this sheet")}>
            {Array.from({ length: count }, (_, place) => {
              const index = byPlace.get(place);
              const name = index === undefined ? t("nothing to print") : (jobs[index].row.cells.find((cell) => cell.trim()) ?? "");
              return (
                <button
                  // biome-ignore lint/suspicious/noArrayIndexKey: places on a sheet are numbers
                  key={place}
                  type="button"
                  className="place"
                  data-place={place}
                  data-current={index === current && index !== undefined ? "" : undefined}
                  style={spot(place)}
                  tabIndex={place === Math.min(active, count - 1) ? 0 : -1}
                  aria-pressed={marking ? gone.has(place) : undefined}
                  aria-label={gone.has(place) ? t("Place {number}, used", { number: place + 1 }) : t("Place {number}, {name}", { number: place + 1, name })}
                  disabled={!marking && index === undefined}
                  onFocus={() => setActive(place)}
                  onKeyDown={(event) => walk(event, place)}
                  onClick={() => (marking ? onUse(place) : index !== undefined && onShow(index))}
                />
              );
            })}
          </div>
          <canvas ref={canvas} role="presentation" style={{ width: "100%", height: "100%" }} />
        </div>
      </div>
    </div>
  );
}
