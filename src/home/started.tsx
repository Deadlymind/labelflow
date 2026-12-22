"use client";
import { useMemo, useRef, useState } from "react";
import { plural, rtl, t } from "@/i18n";
import { prepare } from "@/label/draw";
import { freePlaces, onSheet, sheetsFor } from "@/label/place";
import { cornerOf, placesOn, stockOf } from "@/label/stock";
import { template } from "@/label/templates";
import { LabelCanvas } from "@/ui/label-canvas";
import { useSize } from "@/ui/use-size";
import { useLocale } from "@/use-locale";
import { takeAlong, type Work } from "./work";
import "./started.css";

const stock = stockOf("a4-14");

/** A sheet somebody has already started. Click a place that is gone and the labels move on. */
export function Started({ work }: { work: Work }) {
  const language = useLocale();
  /** Empty places, with the label that lay there when it was taken off. */
  const [taken, setTaken] = useState<ReadonlyMap<number, number | undefined>>(new Map([0, 1, 2, 5].map((place) => [place, undefined])));
  const used = [...taken.keys()];
  // biome-ignore lint/correctness/useExhaustiveDependencies: the words on the label follow the language
  const ready = useMemo(() => prepare(template("product", stock), work.columns), [language, work.columns]);
  const box = useRef<HTMLDivElement>(null);
  const mm = useSize(box).width / stock.page.w;
  const free = freePlaces(stock, used);
  const count = work.rows.length;
  const sheets = sheetsFor(count, stock, free);
  const labels = new Map(onSheet(0, count, stock, free).map(({ place, index }) => [place, index]));
  const toggle = (place: number) => {
    const next = new Map(taken);
    if (!next.delete(place)) next.set(place, labels.get(place));
    setTaken(next);
  };
  const percent = (value: number, of: number) => `${(value / of) * 100}%`;
  const spot = (place: number) => {
    const { x, y } = cornerOf(stock, place);
    return { insetInlineStart: percent(x, stock.page.w), top: percent(y, stock.page.h), width: percent(stock.w, stock.page.w), height: percent(stock.h, stock.page.h) };
  };
  const full = used.length === placesOn(stock);
  return (
    <section className="started" aria-labelledby="started-title">
      <div className="started-words">
        <h2 id="started-title">Carry on where the last sheet stopped</h2>
        <p>Click the places that are already empty. The labels move to the next free one, and nothing prints on bare paper.</p>
        <p className="started-sum" role="status" translate="no">
          {full ? t("This sheet is used up. Click a place to free it again.") : `${plural(used.length, "{count} place is used.", "{count} places are used.")} ${plural(sheets, "The labels need {count} sheet.", "The labels need {count} sheets.")}`}
        </p>
        <a className="btn" href="/editor/" onClick={() => takeAlong(work, { template: "product", stock: stock.id, used })}>
          Open this sheet in the editor
        </a>
      </div>
      <div className="started-desk">
        <div className="sheet second" aria-hidden="true">
          {onSheet(1, count, stock, free).map(({ place, index }) => (
            <div key={place} className="spot" style={spot(place)}>
              <LabelCanvas ready={ready} cells={work.rows[index]} number={String(index + 1)} scale={mm} leftwards={rtl()} />
            </div>
          ))}
        </div>
        <div className="sheet" ref={box}>
          {Array.from({ length: placesOn(stock) }, (_, place) => {
            const gone = taken.has(place);
            const index = gone ? taken.get(place) : labels.get(place);
            const name = index === undefined ? t("nothing to print") : work.rows[index][0];
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: places on a sheet are numbers
              <button key={place} type="button" className="spot" style={spot(place)} aria-pressed={gone} aria-label={gone ? t("Place {number}, used", { number: place + 1 }) : t("Place {number}, {name}", { number: place + 1, name })} onClick={() => toggle(place)}>
                <span className="spot-label" data-gone={gone ? "" : undefined}>
                  {index !== undefined && <LabelCanvas ready={ready} cells={work.rows[index]} number={String(index + 1)} scale={mm} leftwards={rtl()} />}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
