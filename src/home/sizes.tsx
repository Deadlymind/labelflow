"use client";
import { useState } from "react";
import { plural, t } from "@/i18n";
import { placesOn, stocks } from "@/label/stock";
import { measure } from "@/ui/words";
import { useLocale } from "@/use-locale";
import "./sizes.css";

// Everything that fits next to a list at its real size. Large ones lie at the bottom.
const shown = stocks.filter((stock) => stock.w <= 102 && stock.h <= 102 && !stock.plain).toSorted((a, b) => b.w * b.h - a.w * a.h);
const groups = [
  { title: "On A4 sheets", list: stocks.filter((stock) => stock.id.startsWith("a4") && !stock.plain) },
  { title: "On US Letter sheets", list: stocks.filter((stock) => stock.id.startsWith("us") && !stock.plain) },
  { title: "On a roll", list: stocks.filter((stock) => stock.kind === "roll") },
];

/** All built-in sizes, stacked on top of each other as if on one pile. */
export function Sizes() {
  useLocale();
  const [chosen, setChosen] = useState("a4-10");
  return (
    <section className="sizes" aria-labelledby="sizes-title">
      <div className="pile" aria-hidden="true">
        {shown.map((stock) => (
          <div key={stock.id} className="pile-label" data-on={stock.id === chosen ? "" : undefined} style={{ width: `${stock.w}mm`, height: `${stock.h}mm`, borderRadius: `${stock.round}mm` }} onPointerEnter={() => setChosen(stock.id)}>
            <span>{measure(stock.w, stock.h)}</span>
          </div>
        ))}
      </div>
      <div className="sizes-words">
        <h2 id="sizes-title">Your sheet is probably in this pile</h2>
        <p>The labels are drawn at about their real size. Choose one and the editor opens with that sheet. Any other sheet takes six numbers.</p>
        <div className="sizes-lists">
          {groups.map(({ title, list }) => (
            <section key={title}>
              <h3>{t(title)}</h3>
              <ul>
                {list.map((stock) => (
                  <li key={stock.id}>
                    <a href={`/editor/?sheet=${stock.id}`} data-on={stock.id === chosen ? "" : undefined} onPointerEnter={() => setChosen(stock.id)} onFocus={() => setChosen(stock.id)}>
                      <span translate="no">{measure(stock.w, stock.h)}</span>
                      {stock.kind === "sheet" && <small translate="no">{plural(placesOn(stock), "{count} on a sheet", "{count} on a sheet")}</small>}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <a className="btn" href="/editor/">
          Open the editor
        </a>
      </div>
    </section>
  );
}
