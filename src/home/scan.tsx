"use client";
import { Check, X } from "lucide-react";
import { useState } from "react";
import { t } from "@/i18n";
import { type CodeKind, codeNames, encode, finest, problemOf, runsOf } from "@/label/codes";
import { mend } from "@/label/codes/ean13";
import { explain, figure } from "@/ui/words";
import { useLocale } from "@/use-locale";
import "./scan.css";

type Kind = Exclude<CodeKind, "itf14">;
const kinds: readonly Kind[] = ["ean13", "code128", "qr"];
const start: Record<Kind, string> = { ean13: "2000000000039", code128: "JAR-0003", qr: "Midnight blackberry, darkest jar" };

/** What is typed, as a code that fills the page. */
export function Scan() {
  useLocale();
  const [kind, setKind] = useState<Kind>("ean13");
  const [texts, setTexts] = useState(start);
  const text = texts[kind];
  const write = (next: string) => setTexts({ ...texts, [kind]: next });
  const problem = problemOf(kind, text);
  // A number with a missing last digit can be completed. With a wrong digit, this is the number if all the others are right.
  const mended = kind === "ean13" ? mend([text])[0]?.digits : undefined;
  return (
    <section className="scan" aria-labelledby="scan-title">
      <div className="scan-words">
        <h2 id="scan-title">Codes that are checked before they print</h2>
        <fieldset className="scan-kinds">
          <legend className="unseen">Kind of code</legend>
          {kinds.map((one) => (
            <label key={one}>
              <input type="radio" name="scan-kind" checked={kind === one} onChange={() => setKind(one)} />
              <span translate="no">{codeNames[one]}</span>
            </label>
          ))}
        </fieldset>
      </div>
      <div className={`scan-field ${kind}`} data-bad={problem ? "" : undefined}>
        <Figure kind={kind} text={problem ? undefined : text} />
        <input className="scan-text" value={text} maxLength={kind === "qr" ? 300 : 80} spellCheck={false} autoComplete="off" inputMode={kind === "ean13" ? "numeric" : "text"} aria-label={t("Text of the code")} aria-invalid={problem ? true : undefined} aria-describedby="scan-verdict" onChange={(event) => write(event.target.value)} />
      </div>
      <div className="scan-verdict" id="scan-verdict" role="status">
        {problem ? (
          <>
            <X size={26} strokeWidth={3} aria-hidden="true" />
            <p translate="no">{explain(problem)}</p>
            {mended && (
              <button type="button" className="btn" onClick={() => write(mended)}>
                {t("Use {digits}", { digits: mended })}
              </button>
            )}
          </>
        ) : (
          <>
            <Check size={26} strokeWidth={3} aria-hidden="true" />
            <p translate="no">{verdict(kind, text)}</p>
          </>
        )}
      </div>
    </section>
  );
}

/** Only things that were worked out from the text. */
function verdict(kind: Kind, text: string): string {
  const code = encode(kind, text);
  const size = code.kind === "bars" ? code.bars.width : code.grid.size;
  const width = figure(Math.ceil(size * finest[kind] * 10) / 10);
  if (kind === "ean13") return t("The check digit {digit} is right. Print it at least {width} mm wide.", { digit: code.text.slice(-1), width });
  if (kind === "code128") return t("Every sign can be encoded. Print it at least {width} mm wide.", { width });
  return t("{size} by {size} squares. Print it at least {width} mm wide.", { size, width });
}

function Figure({ kind, text }: { kind: CodeKind; text?: string }) {
  if (text === undefined) {
    // Nothing is drawn that a scanner could misread.
    return (
      <svg className="scan-code" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 0 100 40M100 0 0 40" vectorEffect="non-scaling-stroke" />
      </svg>
    );
  }
  const code = encode(kind, text);
  if (code.kind === "grid") {
    const { size } = code.grid;
    return (
      <svg className="scan-code" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" aria-hidden="true">
        <path d={runsOf(code.grid).map(({ x, y, width, height }) => `M${x} ${y}h${width}v${height}h${-width}z`).join("")} />
      </svg>
    );
  }
  return (
    <svg className="scan-code" viewBox={`${-code.bars.quiet[0]} 0 ${code.bars.width + code.bars.quiet[0] + code.bars.quiet[1]} 100`} preserveAspectRatio="none" aria-hidden="true">
      <path d={code.bars.bars.map(({ at, width, long }) => `M${at} 0h${width}v${long ? 100 : 92}h${-width}z`).join("")} />
    </svg>
  );
}
