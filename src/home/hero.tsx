"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { rtl, t } from "@/i18n";
import { prepare } from "@/label/draw";
import { template } from "@/label/templates";
import { product } from "@/site/product";
import { Stickers } from "@/site/stickers";
import { useLocale } from "@/use-locale";
import { Knob } from "./knob";
import { Press } from "./press";
import { Rows } from "./rows";
import { takeAlong, type Work } from "./work";

type Label = { id: number; row: number; /** Kept once the next label is out, so later typing does not change it. */ cells?: readonly string[] };

export function Hero({ work }: { work: Work }) {
  const language = useLocale();
  const { rows, columns } = work;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the words on the label follow the language
  const ready = useMemo(() => prepare(template("product"), columns), [language, columns]);
  const [labels, setLabels] = useState<{ count: number; list: Label[] }>({ count: 3, list: [0, 1, 2].map((id) => ({ id, row: id })) });
  const [said, setSaid] = useState("");
  const last = labels.list[labels.list.length - 1];

  const print = (next?: number) =>
    setLabels(({ count, list }) => {
      const before = list[list.length - 1];
      const row = next ?? (before.row + 1) % rows.length;
      const kept = [...list.slice(-4, -1), { ...before, cells: rows[before.row] }];
      return { count: count + 1, list: [...kept, { id: count, row }] };
    });

  // One moment on arrival: the machine prints the label of the next row, so everybody sees what it does.
  // By then the page may speak another language, so the timer takes the newest rows and not the first.
  const newest = useRef(print);
  useEffect(() => {
    newest.current = print;
  });
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setTimeout(() => newest.current(), 700);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <section className="hero">
      <Stickers text="Every row gets its own label" />
      <Press ready={ready} count={labels.count} leftwards={rtl()} printed={labels.list.map(({ id, row, cells }) => ({ id, cells: cells ?? rows[row], number: String(row + 1) }))}>
        <Knob
          onPrint={() => {
            print();
            setSaid(t("Printed the label for {name}", { name: rows[(last.row + 1) % rows.length][0] }));
          }}
        />
      </Press>
      <div className="hero-foot">
        <div className="hero-lead">
          <p>{product.guide}</p>
          <a className="btn" href="/editor/" onClick={() => takeAlong(work, { template: "product" })}>
            Open these labels in the editor
          </a>
        </div>
        <Rows
          rows={rows}
          active={last.row}
          onEdit={(row, column, text) => {
            // The first letter in another row feeds a label for it. Everything after that changes this label.
            if (row !== last.row) print(row);
            work.edit(row, column, text);
          }}
        />
      </div>
      <p className="unseen" aria-live="polite" translate="no">
        {said}
      </p>
    </section>
  );
}
