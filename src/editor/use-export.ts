"use client";
// Makes the PDF, with a number to watch and a way to stop.
import { useEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import { fileName, save, toast } from "@/kit";
import { ruler } from "@/label/canvas";
import type { PrintJob } from "@/label/print";
import { reasonOf } from "@/ui/words";

export type Progress = { done: number; all: number };

export function useExport(job: PrintJob) {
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

  return {
    progress,
    download,
    cancel: () => running.current?.abort(),
    /** The same file for another app. */
    file: async (): Promise<File> => new File([await make().finally(() => setProgress(null))], fileName(latest.current.title, "pdf"), { type: "application/pdf" }),
  };
}
