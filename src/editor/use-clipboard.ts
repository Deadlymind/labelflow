"use client";
// Copying, cutting and pasting parts, and whatever else comes from the clipboard.
import { useEffect } from "react";
import { t } from "@/i18n";
import { isWriting, toast } from "@/kit";
import { add, newId, readDesign, remove } from "@/label/design";
import { parseText } from "@/label/table";
import { useStable } from "./bench";
import type { Parts } from "./use-parts";
import type { Actions } from "./use-project";

const mark = '{"labelflow":';
const busy = () => document.querySelector("dialog:modal") !== null;

type Wish = {
  parts: Parts;
  act: Actions;
  /** There are chosen parts in sight. */
  some: boolean;
  onLabel: () => void;
  /** Takes a table. Returns what is wrong with it, if anything. */
  onTable: (text: string) => string | undefined;
};

export function useClipboard({ parts, act, some, onLabel, onTable }: Wish): void {
  const board = useStable({
    copy: (event: ClipboardEvent) => {
      if (!some || isWriting(event.target) || !getSelection()?.isCollapsed || busy()) return;
      const { w, h } = parts.design;
      event.clipboardData?.setData("text/plain", JSON.stringify({ labelflow: 1, w, h, parts: parts.chosen }));
      event.preventDefault();
      if (event.type === "cut") act.design((now) => remove(now, parts.selection));
    },
    paste: (event: ClipboardEvent) => {
      if (event.defaultPrevented || isWriting(event.target) || event.clipboardData?.files.length || busy()) return;
      const text = event.clipboardData?.getData("text/plain") ?? "";
      if (!text.trim()) return;
      event.preventDefault();
      if (text.startsWith(mark)) {
        try {
          const list = readDesign(JSON.parse(text))?.parts.map((part) => ({ ...part, id: newId(), x: part.x + 2, y: part.y + 2 }));
          if (!list?.length) return;
          act.design((now) => add(now, ...list));
          parts.select(new Set(list.map((part) => part.id)));
          onLabel();
        } catch {
          toast.error(t("The clipboard holds parts that cannot be read. Copy them again."), { id: "paste" });
        }
        return;
      }
      const lines = parseText(text).filter((line) => line.some((cell) => cell.trim()));
      // Several lines with the same number of cells are a table. Anything else is a text for the label.
      if (text.includes("\t") || (lines.length > 1 && lines[0].length > 1 && lines.every((line) => line.length === lines[0].length))) {
        const problem = onTable(text);
        if (problem) toast.error(problem, { id: "opened" });
      } else parts.put("text", { text: text.trim().slice(0, 2000) });
    },
  });
  useEffect(() => {
    window.addEventListener("copy", board.copy);
    window.addEventListener("cut", board.copy);
    window.addEventListener("paste", board.paste);
    return () => {
      window.removeEventListener("copy", board.copy);
      window.removeEventListener("cut", board.copy);
      window.removeEventListener("paste", board.paste);
    };
  }, [board]);
}
