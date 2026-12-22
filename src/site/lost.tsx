"use client";
import { useMemo, useRef } from "react";
import { rtl, t } from "@/i18n";
import { type Design, mirrored, type Part, type TextPart } from "@/label/design";
import { prepare } from "@/label/draw";
import { problemOf } from "@/label/codes";
import { LabelCanvas, useAwake } from "@/ui/label-canvas";
import { useSize } from "@/ui/use-size";
import { useLocale } from "@/use-locale";
import { Stickers } from "./stickers";
import "./pages.css";
import "./lost.css";

const ink = "#1e1808";
const red = "#c5321c";
const size = { w: 150, h: 86 };
const text = (id: string, [x, y, w, h]: [number, number, number, number], words: string, points: number, more: Partial<TextPart> = {}): TextPart => ({ id, kind: "text", x, y, w, h, text: words, font: "plain", size: points, weight: 500, colour: ink, align: "left", stand: "middle", wrap: false, ...more });

/** The label of a parcel that comes back, because nobody lives at that address. */
function parcel(address: string): Design {
  // Long addresses make bars too thin to read. They get a QR code.
  const bars = address.length <= 22 && !problemOf("code128", address);
  const reasons = [t("Moved away"), t("Refused"), t("No such address")];
  const parts: Part[] = [
    text("back", [7, 5.5, 136, 17], t("Return to sender"), 58, { font: "stencil", weight: 900, colour: red }),
    { id: "rule", kind: "line", x: 7, y: 25, w: 136, h: 1, colour: ink, dash: "solid" },
    text("to", [7, 28.5, 136, 5], t("Addressed to"), 13),
    text("address", [7, 34, 136, 17], "{Path}", 52, { font: "narrow", weight: 900 }),
    { id: "code", kind: "code", ...(bars ? ({ x: 7, y: 57, w: 70, h: 22, code: "code128" } as const) : ({ x: 7, y: 55, w: 25, h: 25, code: "qr" } as const)), text: "{Path}", colour: ink, readable: false, level: "M" },
    ...reasons.flatMap((reason, index): Part[] => [
      { id: `box-${index}`, kind: "box", x: 88, y: 57.4 + index * 8, w: 5, h: 5, fill: index === 2 ? ink : null, colour: ink, thick: 0.6, round: 0 },
      text(`reason-${index}`, [96, 56.9 + index * 8, 47, 6], reason, 15, { weight: index === 2 ? 800 : 500 }),
    ]),
  ];
  const design: Design = { name: "", ...size, parts };
  return rtl() ? mirrored(design) : design;
}

export function Lost() {
  const language = useLocale();
  const awake = useAwake();
  const address = awake ? location.pathname : "/";
  // biome-ignore lint/correctness/useExhaustiveDependencies: the words on the label follow the language
  const ready = useMemo(() => prepare(parcel(address), ["Path"]), [language, address]);
  const cells = useMemo(() => [address], [address]);
  const box = useRef<HTMLDivElement>(null);
  const { width } = useSize(box);
  return (
    <div className="page lost">
      <div className="lost-words">
        <Stickers text="Page not found" className="small" />
        <p>There is no page at this address. It may have moved, or a letter in the link is wrong.</p>
        <p className="page-links">
          <a className="btn" href="/">
            Back to the start page
          </a>
          <a className="link" href="/editor/">
            Open the editor
          </a>
        </p>
      </div>
      <div className="parcel" aria-hidden="true">
        <div className="parcel-label" ref={box}>
          <LabelCanvas ready={ready} cells={cells} number="1" scale={width / size.w} leftwards={rtl()} />
        </div>
      </div>
    </div>
  );
}

/** Shown when a page breaks while it runs. */
export function Broken({ again }: { again: () => void }) {
  return (
    <div className="page lost">
      <div className="lost-words">
        <Stickers text="This page has stopped" className="small" />
        <p>Something went wrong that should not happen. What you made is kept in this browser and comes back when the page runs again.</p>
        <p>If it stops every time, save what you need and clear the saved work on the privacy page.</p>
        <p className="page-links">
          <button type="button" className="btn" onClick={again}>
            Try again
          </button>
          <a className="link" href="/privacy/">
            See what is saved
          </a>
        </p>
      </div>
    </div>
  );
}
