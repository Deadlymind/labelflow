"use client";
import { type CSSProperties, useState } from "react";
import { t } from "@/i18n";
import { byPlaces, placesOn, stockOf, stocks } from "@/label/stock";
import { measure } from "@/ui/words";
import { useLocale } from "@/use-locale";
import { takeAlong, type Work } from "./work";
import "./sizes.css";

// Large ones first.
const pile = stocks.filter((stock) => !stock.plain).toSorted((a, b) => b.w * b.h - a.w * a.h);
const groups = [
  { title: "On A4 sheets", long: true, list: byPlaces(stocks.filter((stock) => stock.id.startsWith("a4") && !stock.plain)) },
  { title: "On US Letter sheets", list: stocks.filter((stock) => stock.id.startsWith("us") && !stock.plain) },
  { title: "On a roll", list: stocks.filter((stock) => stock.kind === "roll") },
];

/** The built-in sizes, stacked on top of each other as if on one pile. */
export function Sizes({ work }: { work: Work }) {
  useLocale();
  const [chosen, setChosen] = useState("a4-21");
  const top = stockOf(chosen);
  const size = ({ w, h, round }: typeof top) => ({ "--w": w, "--h": h, borderRadius: `${round}mm` }) as CSSProperties;
  return (
    <section className="sizes" aria-labelledby="sizes-title">
      <h2 id="sizes-title">Your sheet is probably in this pile</h2>
      <p>The labels are drawn at about their real size. Choose one and the editor opens with that sheet. Any other sheet can be described with a few numbers.</p>
      <div className="pile" aria-hidden="true" translate="no">
        {pile.map((stock) => (
          <div key={stock.id} className="pile-label" style={size(stock)} onPointerEnter={() => setChosen(stock.id)} />
        ))}
        <div className="pile-label pile-top" style={size(top)}>
          {measure(top.w, top.h)}
        </div>
      </div>
      <div className="sizes-lists">
        {groups.map(({ title, long, list }) => (
          <section key={title} data-long={long ? "" : undefined}>
            <h3>{t(title)}</h3>
            <ul>
              {list.map((stock) => (
                <li key={stock.id}>
                  <a href={`/editor/?sheet=${stock.id}`} data-on={stock.id === chosen ? "" : undefined} onPointerEnter={() => setChosen(stock.id)} onFocus={() => setChosen(stock.id)} onClick={() => takeAlong(work, { template: "product", stock: stock.id })}>
                    <span translate="no">{measure(stock.w, stock.h)}</span>
                    {stock.kind === "sheet" && (
                      <small translate="no">
                        {t("{count} on a sheet", { count: placesOn(stock) })} <b>{stock.codes}</b>
                      </small>
                    )}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {/* Without a change there is nothing to take along, and the editor opens with the work of last time. */}
        <a className="btn" href="/editor/" onClick={() => work.changed && takeAlong(work, { template: "product" })}>
          Open the editor
        </a>
      </div>
    </section>
  );
}
