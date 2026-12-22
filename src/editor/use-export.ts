"use client";
// Makes the PDF, with a number to watch and a way to stop. Nothing is printed before every label has been looked at.
import { useEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import { fileName, isWriting, save, toast } from "@/kit";
import { ruler } from "@/label/canvas";
import type { PrintJob } from "@/label/print";
import { reasonOf } from "@/ui/words";
import type { Checks } from "./use-checks";

export type Progress = { done: number; all: number };

/** `onBroken` is called instead of saving when some codes cannot be printed. */
export function useExport(job: PrintJob, checks: Checks, onBroken: (sheet?: number) => void) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const running = useRef<AbortController | null>(null);
  const latest = useRef(job);
  useEffect(() => {
    latest.current = job;
  });
  useEffect(() => () => running.current?.abort(), []);

  const make = async (sheet?: number, signal?: AbortSignal): Promise<Blob> => {
    // A cell that is still being typed in belongs on the label too.
    if (document.activeElement instanceof HTMLElement && document.activeElement.matches("input, textarea")) document.activeElement.blur();
    await new Promise((resolve) => setTimeout(resolve, 30));
    const { makePdf } = await import("@/label/print");
    let shown = 0;
    return makePdf(latest.current, ruler, {
      sheet,
      signal,
      onProgress: (done, all) => {
        // Sixty times a second is more than anybody can read.
        if (done !== all && performance.now() - shown < 60) return;
        shown = performance.now();
        setProgress({ done, all });
      },
    });
  };

  const download = async (sheet?: number) => {
    if (running.current) return;
    const control = new AbortController();
    running.current = control;
    setProgress({ done: 0, all: 0 });
    try {
      const blob = await make(sheet, control.signal);
      const { title } = latest.current;
      save(blob, fileName(sheet === undefined ? title : `${title} ${t("Sheet {number}", { number: sheet + 1 })}`, "pdf"), { next: ["pdfkit"] });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") toast.info(t("Export cancelled."), { id: "saved" });
      else toast.error(reasonOf(error, "The PDF could not be made. Try fewer labels at a time, or close other tabs first."), { id: "saved" });
    } finally {
      running.current = null;
      setProgress(null);
    }
  };

  // The red button waits for the checks.
  const [asked, setAsked] = useState<{ sheet?: number } | null>(null);
  useEffect(() => {
    if (!asked || checks.busy) return;
    setAsked(null);
    if (checks.stops) onBroken(asked.sheet);
    else void download(asked.sheet);
  });

  return {
    progress,
    waiting: asked !== null,
    ask: (sheet?: number) => {
      if (progress || asked || !job.jobs.length) return;
      if (document.activeElement instanceof HTMLElement && isWriting(document.activeElement)) document.activeElement.blur();
      setTimeout(() => setAsked({ sheet }));
    },
    /** Prints without asking about the codes again. */
    download,
    cancel: () => (asked ? setAsked(null) : running.current?.abort()),
    /** The same file for another app. */
    file: async (): Promise<File> => new File([await make().finally(() => setProgress(null))], fileName(latest.current.title, "pdf"), { type: "application/pdf" }),
  };
}
