"use client";
import { useMemo, useRef, useState } from "react";
import { rtl, t } from "@/i18n";
import { prepare } from "@/label/draw";
import { template, type TemplateId } from "@/label/templates";
import { LabelCanvas } from "@/ui/label-canvas";
import { useSize } from "@/ui/use-size";
import { useLocale } from "@/use-locale";
import { takeAlong, type Work } from "./work";
import "./objects.css";

/** One row of the table on three things that need a label. */
export function Objects({ work }: { work: Work }) {
  const [row, setRow] = useState(0);
  return (
    <section className="objects" aria-labelledby="objects-title">
      <div className="objects-words">
        <h2 id="objects-title">The same row on a jar, a badge and a certificate</h2>
        <p>Three of the designs you can start from. Pick another name and all three change.</p>
        <fieldset className="names">
          <legend className="unseen">Row to print</legend>
          {work.rows.slice(0, 6).map((cells, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the rows of this table never move
            <label key={index}>
              <input type="radio" name="objects-row" checked={row === index} onChange={() => setRow(index)} />
              <span data-user-content="">{cells[0] || "–"}</span>
            </label>
          ))}
        </fieldset>
      </div>
      <div className="objects-table">
        <Thing id="certificate" work={work} row={row} words="Start with the certificate">
          {(label) => (
            <div className="certificate">
              {label}
              <i />
              <i />
            </div>
          )}
        </Thing>
        <Thing id="jar" work={work} row={row} words="Start with the jar label">
          {(label) => (
            <div className="jar">
              <svg viewBox="0 0 220 300" aria-hidden="true">
                <path className="jar-lid" d="M34 8h152a8 8 0 0 1 8 8v30a8 8 0 0 1-8 8H34a8 8 0 0 1-8-8V16a8 8 0 0 1 8-8z" />
                <path className="jar-grip" d="M50 14v34M70 14v34M90 14v34M110 14v34M130 14v34M150 14v34M170 14v34" />
                <path className="jar-glass" d="M36 58h148c2 18 28 22 28 52v150a30 30 0 0 1-30 30H38a30 30 0 0 1-30-30V110c0-30 26-34 28-52z" />
                <path className="jar-jam" d="M18 98h184c1 4 2 8 2 14v146a24 24 0 0 1-24 24H40a24 24 0 0 1-24-24V112c0-6 1-10 2-14z" />
              </svg>
              {label}
            </div>
          )}
        </Thing>
        <Thing id="badge" work={work} row={row} words="Start with the name badge">
          {(label) => (
            <div className="badge">
              <span className="badge-cord" />
              <span className="badge-clip" />
              {label}
            </div>
          )}
        </Thing>
      </div>
    </section>
  );
}

type ThingProps = { id: TemplateId; work: Work; row: number; words: string; children: (label: React.ReactNode) => React.ReactNode };
function Thing({ id, work, row, words, children }: ThingProps) {
  const language = useLocale();
  const box = useRef<HTMLDivElement>(null);
  const { width } = useSize(box);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the words on the label follow the language
  const ready = useMemo(() => prepare(template(id), work.columns), [language, id, work.columns]);
  const { w } = ready.design;
  return (
    <figure className={`thing thing-${id}`}>
      {children(
        <div className="thing-label" ref={box}>
          <LabelCanvas ready={ready} cells={work.rows[row]} number={String(row + 1)} scale={width / w} leftwards={rtl()} />
        </div>,
      )}
      <figcaption>
        <a className="link" href={`/editor/?design=${id}`} onClick={() => takeAlong(work, { template: id })}>
          {t(words)}
        </a>
      </figcaption>
    </figure>
  );
}
