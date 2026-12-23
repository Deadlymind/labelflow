"use client";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { rtl, t } from "@/i18n";
import { canvasPen, ruler } from "@/label/canvas";
import { type Guides, marksOn, overAt } from "@/label/cutting";
import { drawLabel, type Ready } from "@/label/draw";
import { type Numbering, numberAt } from "@/label/fields";
import { type Job, onSheet } from "@/label/place";
import { cornerOf, placesOn, type Stock } from "@/label/stock";
import { millimetres, useFonts, usePictures } from "@/ui/label-canvas";
import { useSize } from "@/ui/use-size";
import { useLocale } from "@/use-locale";
import { useZooming } from "./zooming";
import "./sheet-view.css";

/** Everything that decides what a sheet looks like. */
type Print = { ready: Ready; stock: Stock; jobs: readonly Job[]; free: readonly number[]; numbering: Numbering; guides: Guides };
type Props = Print & {
  used: readonly number[];
  sheet: number;
  sheets: number;
  zoom: number;
  onZoom: (by: number) => void;
  onScale: (scale: number) => void;
  /** The label that is open in the other view. */
  current: number;
  onUse: (place: number) => void;
  onShow: (index: number) => void;
  onSheet: (sheet: number) => void;
};
const useDrawing = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** The labels of one sheet, drawn by the code that writes the PDF. */
const SheetCanvas = memo(function SheetCanvas({ ready, stock, jobs, free, numbering, guides, sheet, scale, blanks, leftwards }: Print & { sheet: number; scale: number; /** Draw the white labels too. */ blanks: boolean; leftwards: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const fonts = useFonts();
  const pictures = usePictures();
  const { page } = stock;
  // biome-ignore lint/correctness/useExhaustiveDependencies: fonts and pictures only say that it is time to draw again
  useDrawing(() => {
    if (!canvas.current || !scale) return;
    const context = millimetres(canvas.current, page.w, page.h, scale);
    if (!context) return;
    const pen = canvasPen(context);
    const label = { x: 0, y: 0, w: stock.w, h: stock.h };
    const outline = (place: number, fill: string | null, colour: string, thick: number) => {
      const { x, y } = cornerOf(stock, place);
      pen.turned(x, y, 0, () => pen.box(label, { fill, colour, thick, round: stock.round, oval: false }));
    };
    if (blanks && !stock.plain) for (const place of sheet ? Array.from({ length: placesOn(stock) }, (_, at) => at) : free) outline(place, "#ffffff", "#d9a544", 1 / scale);
    for (const { place, index } of onSheet(sheet, jobs.length, stock, free)) {
      const { x, y } = cornerOf(stock, place);
      pen.turned(x, y, 0, () => drawLabel(pen, ready, { cells: jobs[index].row.cells, number: numberAt(numbering, index) }, ruler, leftwards, guides === "marks" ? overAt(stock, place) : undefined));
      if (guides === "lines") outline(place, null, "#8d8674", Math.max(0.1, 1 / scale));
    }
    if (guides === "marks") for (const [from, to] of marksOn(stock)) pen.stroke(from, to, { colour: "#1e1808", thick: Math.max(0.15, 1 / scale), dash: "solid" });
  }, [ready, stock, jobs, free, numbering, guides, sheet, scale, blanks, leftwards, fonts, pictures]);
  return <canvas ref={canvas} style={{ width: "100%", height: "100%" }} />;
});

/** One sheet as it will come out of the printer, between the one before and the one after. On the first one, a click marks a place as used up. */
export function SheetView({ used, sheet, sheets, zoom, onZoom, onScale, current, onUse, onShow, onSheet: onGo, ...print }: Props) {
  useLocale();
  const { stock, jobs, free } = print;
  const box = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const { width, height } = useSize(box);
  const { page } = stock;
  const small = width < 620;
  const margin = small ? 14 : 30;
  const fit = width ? Math.max(0.15, Math.min((width - 2 * margin) / page.w, (height - 2 * margin) / page.h, 9)) : 0;
  const scale = fit * zoom;
  const way = rtl() ? -1 : 1;
  const gap = small ? 22 : 34;
  const pitch = page.w * scale + gap;
  // The sheets before and after it lie beside it, unless there is no room to see them.
  const beside = zoom <= 1.001 && (width - page.w * scale) / 2 - gap > 18 ? [-1, 1].filter((by) => sheet + by >= 0 && sheet + by < sheets) : [];
  useEffect(() => onScale(scale), [onScale, scale]);
  useZooming({ box, paper, scale, onZoom });

  const before = useRef(sheet);
  // biome-ignore lint/correctness/useExhaustiveDependencies: it slides when another sheet comes to the front, and never else
  useDrawing(() => {
    const by = Math.sign(sheet - before.current);
    before.current = sheet;
    if (!by || !paper.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const run = paper.current.animate([{ transform: `translateX(${by * way * pitch}px)` }, { transform: "none" }], { duration: 230, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" });
    return () => run.cancel();
  }, [sheet]);

  const byPlace = useMemo(() => new Map(onSheet(sheet, jobs.length, stock, free).map(({ place, index }) => [place, index])), [sheet, jobs.length, stock, free]);
  const gone = useMemo(() => new Set(sheet === 0 ? used : []), [sheet, used]);
  // The arrow keys walk over the sheet, so that Tab does not have to stop at every place.
  const [active, setActive] = useState(0);
  const count = placesOn(stock);
  const marking = sheet === 0 && stock.kind === "sheet" && count > 1;
  const walk = (event: React.KeyboardEvent, place: number) => {
    const by = { ArrowRight: way, ArrowLeft: -way, ArrowDown: stock.cols, ArrowUp: -stock.cols }[event.key];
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
  const room = 2 * margin * Math.min(1, zoom);
  return (
    <div ref={box} className="sheet-stage" data-zoomed={zoom > 1.001 ? "" : undefined}>
      <div className="sheet-room" style={{ minWidth: page.w * scale + room, minHeight: page.h * scale + room }}>
        <div ref={paper} className="sheet-page" data-plain={stock.plain ? "" : undefined} style={{ width: page.w * scale, height: page.h * scale }}>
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
          <SheetCanvas {...print} sheet={sheet} scale={scale} blanks={false} leftwards={rtl()} />
          {beside.map((by) => (
            <button key={sheet + by} type="button" className="sheet-page sheet-beside" data-plain={stock.plain ? "" : undefined} style={{ left: by * way * pitch }} aria-label={t("Go to sheet {number}", { number: sheet + by + 1 })} onClick={() => onGo(sheet + by)}>
              <SheetCanvas {...print} sheet={sheet + by} scale={scale} blanks leftwards={rtl()} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
