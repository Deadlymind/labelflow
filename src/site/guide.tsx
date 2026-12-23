"use client";
import { TriangleAlert } from "lucide-react";
import { type ReactNode, useMemo, useRef } from "react";
import { rtl } from "@/i18n";
import { Keys } from "@/kit";
import { problemOf } from "@/label/codes";
import { LabelCanvas, useAwake } from "@/ui/label-canvas";
import { useSize } from "@/ui/use-size";
import { explain } from "@/ui/words";
import { useLocale } from "@/use-locale";
import { guideLabels, type Shown, slip } from "./guide-labels";
import { Stickers } from "./stickers";
import "./pages.css";
import "./guide.css";

const topics = [
  { title: "Some places on the sheet are empty", text: "Open the sheet and click the places that are gone. The labels go around them." },
  { title: "Nobody sells your sheet any more", text: "Measure it once: the paper, one label, the first corner and the distance to the next label. A drawing shows what the numbers mean, and the sheet stays in your list." },
  { title: "The print lands beside the labels", text: "Print the test sheet and measure four lengths with a ruler. From then on every PDF for this paper makes up for what your printer does." },
  { title: "Every label needs its own picture", text: "Put the file names into a column and choose all the pictures at once. Each row finds its own." },
  { title: "Some rows need more labels than others", text: "Take the number of copies from a column. An empty cell prints one label, a 0 prints none." },
  { title: "The labels have to be numbered", text: "Every label carries a running number. You choose where it starts, what it counts by and how many digits it has." },
] as const;

/** The same names as in the editor, so that both speak of the same thing. */
const keys: readonly { title: string; keys: readonly string[] }[] = [
  { title: "Undo", keys: ["mod+z"] },
  { title: "Redo", keys: ["mod+shift+z"] },
  { title: "Download PDF", keys: ["mod+s"] },
  { title: "Open data file", keys: ["mod+o"] },
  { title: "Next label", keys: ["right"] },
  { title: "Previous label", keys: ["left"] },
  { title: "Choose every part", keys: ["mod+a"] },
  { title: "Choose nothing", keys: ["escape"] },
  { title: "Move the part", keys: ["left", "right", "up", "down"] },
  { title: "Move the part further", keys: ["shift+right"] },
  { title: "Duplicate", keys: ["mod+d"] },
  { title: "Delete", keys: ["delete"] },
];

export function Guide() {
  const language = useLocale();
  // biome-ignore lint/correctness/useExhaustiveDependencies: the words on the labels follow the language
  const labels = useMemo(guideLabels, [language]);
  const problem = problemOf("ean13", slip);
  // On an Apple keyboard the keys have other names, and only the browser knows.
  const awake = useAwake();
  return (
    <>
      <header className="guide-top">
        <Stickers text="How it works" className="small" />
        <p>Five steps from a table to a sheet of finished labels. All of them happen on your own device.</p>
      </header>
      <ol className="way">
        <Step title="Open your table" shown={labels.row}>
          <p>The first row holds the names of the columns, and every row after it becomes a label. Excel, OpenDocument and CSV files work, and so does whatever you copy out of a spreadsheet. You can still correct every cell in the editor.</p>
        </Step>
        <Step title="Put the columns where they belong" shown={labels.columns}>
          <p>Start with one of seven designs or with an empty label. Pull a column onto it and write words around it. A name that is too long gets smaller letters, so it stays on its label.</p>
        </Step>
        <Step title="Add a code" shown={labels.codes}>
          <p>QR codes are for phones, Code 128 is for shelves and parcels, an EAN or a UPC is for the till, and ITF-14 is for cartons. Every row gets its own, drawn as sharp shapes in the PDF.</p>
        </Step>
        <Step title="Let every label be checked" shown={labels.slip}>
          <p>The editor looks at all of them, not only at the one in front: words that do not fit, codes that cannot be read, pictures that are missing. A click takes you to the label.</p>
          {problem && (
            <p className="way-finding">
              <TriangleAlert size={22} strokeWidth={2.25} aria-hidden="true" />
              <span translate="no">{explain(problem)}</span>
            </p>
          )}
        </Step>
        <Step title="Print at actual size" shown={labels.done}>
          <p>Choose “Actual size” or 100 % in the print window, never “Fit to page”. Print one sheet on plain paper first and hold it against the labels.</p>
          <a className="btn" href="/editor/">
            Open the editor
          </a>
        </Step>
      </ol>
      <section className="cases" aria-labelledby="cases-title">
        <h2 id="cases-title">When it is not that simple</h2>
        <div>
          {topics.map(({ title, text }) => (
            <section key={title}>
              <h3>{title}</h3>
              <p>{text}</p>
            </section>
          ))}
        </div>
      </section>
      <section className="hands" aria-labelledby="hands-title">
        <h2 id="hands-title">Without the mouse</h2>
        <dl>
          {keys.map((one) => (
            <div key={one.title}>
              <dt>{one.title}</dt>
              <dd>{awake && one.keys.map((combination) => <Keys key={combination} combination={combination} />)}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}

function Step({ title, shown: { ready, values }, children }: { title: string; shown: Shown; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const { width } = useSize(box);
  return (
    <li>
      <div className="way-paper">
        <div className="way-label" ref={box}>
          <LabelCanvas ready={ready} cells={values.cells} number={values.number} scale={width / ready.design.w} leftwards={rtl()} />
        </div>
      </div>
      <div className="way-words">
        <h2>{title}</h2>
        {children}
      </div>
    </li>
  );
}
