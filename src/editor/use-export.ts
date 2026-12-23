"use client";
// Makes the PDF, with a number to watch and a way to stop. Nothing is printed before every label has been looked at.
import { useEffect, useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { fileName, isWriting, save, toast } from "@/kit";
import { ruler } from "@/label/canvas";
import { onSheet } from "@/label/place";
import type { PrintJob } from "@/label/print";
import { figure, reasonOf } from "@/ui/words";
import type { Plan } from "./project";
import { bitOf, type Checks } from "./use-checks";

type Progress = { done: number; all: number };
/** How far the PDF is. It changes many times a second, so only the button that shows it is drawn again, not the whole editor. */
export class Meter {
  #now: Progress = { done: 0, all: 0 };
  #listeners = new Set<() => void>();
  now = () => this.#now;
  watch = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };
  set(next: Progress) {
    this.#now = next;
    for (const listener of this.#listeners) listener();
  }
}

/** What would be wrong on the paper: a sentence for each kind of trouble, and which labels it is about. */
export type Trouble = { lines: readonly string[]; /** The first label of them by its place among all, or -1. */ first: number; sheet?: number };
type Wish = {
  job: PrintJob;
  checks: Checks;
  plan: Pick<Plan, "guesses" | "left">;
  /** Columns that the design asks for in vain. */
  missing: readonly { name: string }[];
  /** Somebody should know something before it is on paper. `then` goes on with what they wanted. */
  onTrouble: (trouble: Trouble, then: () => void) => void;
};

export function useExport({ job, checks, plan, missing, onTrouble }: Wish) {
  const [busy, setBusy] = useState(false);
  const [meter] = useState(() => new Meter());
  const running = useRef<AbortController | null>(null);
  const latest = useRef(job);
  useEffect(() => {
    latest.current = job;
  });
  useEffect(() => () => running.current?.abort(), []);

  const begin = () => {
    const control = new AbortController();
    running.current = control;
    meter.set({ done: 0, all: 0 });
    setBusy(true);
    return control;
  };
  const end = () => {
    running.current = null;
    setBusy(false);
  };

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
        meter.set({ done, all });
      },
    });
  };

  const download = async (sheet?: number) => {
    if (running.current) return;
    const control = begin();
    try {
      const blob = await make(sheet, control.signal);
      const { title } = latest.current;
      save(blob, fileName(sheet === undefined ? title : t("{title}, sheet {number}", { title, number: sheet + 1 }), "pdf"), { next: ["pdfkit"] });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") toast.info(t("Export cancelled."), { id: "saved" });
      else toast.error(reasonOf(error, "The PDF could not be made. Try fewer labels at a time, or close other tabs first."), { id: "saved" });
    } finally {
      end();
    }
  };

  /** Everything that would go wrong on one sheet, or on all of them. Small letters are left to the list of findings. */
  const troubleOn = (sheet?: number): Trouble | undefined => {
    const { jobs, stock, free } = job;
    const { marks } = checks;
    const some = sheet === undefined ? undefined : onSheet(sheet, jobs.length, stock, free).map(({ index }) => index);
    const count = (about: Exclude<keyof typeof bitOf, "small">) => (some ? some.filter((index) => marks[index] & bitOf[about]).length : marks.reduce((sum, mark) => sum + (mark & bitOf[about] ? 1 : 0), 0));
    const [crossed, text, picture, scan] = [count("crossed"), count("text"), count("picture"), count("scan")];
    const lines = [
      crossed && plural(crossed, "{count} label would come out with a crossed-out box instead of its code.", "{count} labels would come out with a crossed-out box instead of their code."),
      text && plural(text, "On {count} label, a text does not fit or cannot be seen.", "On {count} labels, a text does not fit or cannot be seen."),
      picture && plural(picture, "On {count} label, a picture is missing.", "On {count} labels, a picture is missing."),
      scan && plural(scan, "On {count} label, scanners may not read the code.", "On {count} labels, scanners may not read the code."),
      ...[...new Set(missing.map(({ name }) => name))].map((name) => t("The table has no column “{name}”.", { name })),
      sheet === undefined && plan.guesses.length && plural(plan.guesses.length, "{count} row has no clear number of copies.", "{count} rows have no clear number of copies."),
      sheet === undefined && plan.left && t("Only the first {count} labels are printed.", { count: figure(jobs.length) }),
    ].filter((line) => typeof line === "string");
    if (!lines.length) return undefined;
    const bad = (mark: number) => (mark & ~bitOf.small) !== 0;
    return { lines, first: some ? (some.find((index) => bad(marks[index])) ?? -1) : marks.findIndex(bad), sheet };
  };
  /** What somebody has seen and wants all the same. The question comes back once anything about it is different. */
  const agreed = useRef("");
  const signOf = ({ lines, sheet }: Trouble) => `${sheet} ${lines.join(" ")} ${checks.marks.join("")}`;

  // The red button waits for the checks.
  const [asked, setAsked] = useState<{ sheet?: number; then: () => void } | null>(null);
  useEffect(() => {
    if (!asked || checks.busy) return;
    const { sheet, then } = asked;
    setAsked(null);
    const trouble = troubleOn(sheet);
    if (!trouble || signOf(trouble) === agreed.current) then();
    else
      onTrouble(trouble, () => {
        agreed.current = signOf(trouble);
        then();
      });
  });
  const ask = (then: () => void, sheet?: number) => {
    if (busy || asked || !job.jobs.length) return;
    if (document.activeElement instanceof HTMLElement && isWriting(document.activeElement)) document.activeElement.blur();
    setTimeout(() => setAsked({ sheet, then }));
  };

  return {
    busy,
    meter,
    waiting: asked !== null,
    ask: (sheet?: number) => ask(() => void download(sheet), sheet),
    /** Before the whole file goes to another app. True when there is nothing to ask, so it can go at once. */
    clear: (then: () => void): boolean => {
      const trouble = checks.busy ? undefined : troubleOn();
      if (!checks.busy && (!trouble || signOf(trouble) === agreed.current)) return true;
      ask(then);
      return false;
    },
    cancel: () => (asked ? setAsked(null) : running.current?.abort()),
    /** The same file for another app. */
    file: async (): Promise<File> => {
      const control = begin();
      try {
        return new File([await make(undefined, control.signal)], fileName(latest.current.title, "pdf"), { type: "application/pdf" });
      } finally {
        end();
      }
    },
  };
}
