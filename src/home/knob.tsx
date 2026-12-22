"use client";
import { useEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

/** How long to press before labels keep coming, and the time between two of them, in ms. */
const wait = 420;
const beat = 360;

/** The red button. One press prints one label, holding it prints on. */
export function Knob({ onPrint }: { onPrint: () => void }) {
  useLocale();
  const [down, setDown] = useState(false);
  const print = useRef(onPrint);
  const timer = useRef(0);
  useEffect(() => {
    print.current = onPrint;
  });
  const stop = () => {
    window.clearTimeout(timer.current);
    setDown(false);
  };
  const start = () => {
    window.clearTimeout(timer.current);
    setDown(true);
    print.current();
    const again = () => {
      print.current();
      timer.current = window.setTimeout(again, beat);
    };
    timer.current = window.setTimeout(again, wait);
  };
  useEffect(() => {
    window.addEventListener("blur", stop);
    return () => {
      window.removeEventListener("blur", stop);
      window.clearTimeout(timer.current);
    };
  }, []);
  const word = t("Print");
  return (
    <button
      type="button"
      className={word.length > 7 ? "knob long" : "knob"}
      data-down={down ? "" : undefined}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        start();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key !== " " && event.key !== "Enter") return;
        event.preventDefault();
        if (event.repeat) return;
        start();
      }}
      onKeyUp={(event) => {
        if (event.key !== " " && event.key !== "Enter") return;
        event.preventDefault();
        stop();
      }}
      onBlur={stop}
      // A screen reader clicks without pressing first. Such a click counts zero fingers.
      onClick={(event) => {
        if (event.detail === 0) onPrint();
      }}
    >
      Print
    </button>
  );
}
