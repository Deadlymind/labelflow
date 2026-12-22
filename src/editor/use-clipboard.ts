"use client";
// Copying, cutting and pasting parts, and whatever else comes from the clipboard.
import { useEffect, useRef } from "react";
import { t } from "@/i18n";
import { isWriting, toast } from "@/kit";
import { add, around, newId, readDesign, remove } from "@/label/design";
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
  /** What was copied last, and how often it has been pasted since. */
  const pasted = useRef({ text: "", times: 0 });
  const board = useStable({
    copy: (event: ClipboardEvent) => {
      if (!some || isWriting(event.target) || !getSelection()?.isCollapsed || busy()) return;
      const { w, h } = parts.design;
      const text = JSON.stringify({ labelflow: 1, w, h, parts: parts.chosen });
      event.clipboardData?.setData("text/plain", text);
      event.preventDefault();
      const cut = event.type === "cut";
      if (cut) act.design((now) => remove(now, parts.selection));
      // What was cut goes back to where it was. A copy lies a little beside it, and the next one beside that.
      pasted.current = { text, times: cut ? -1 : 0 };
    },
    paste: (event: ClipboardEvent) => {
      if (event.defaultPrevented || isWriting(event.target) || event.clipboardData?.files.length || busy()) return;
      const text = event.clipboardData?.getData("text/plain") ?? "";
      if (!text.trim()) return;
      event.preventDefault();
      if (text.startsWith(mark)) {
        try {
          const copied = readDesign(JSON.parse(text));
          if (!copied?.parts.length) return;
          pasted.current = { text, times: (text === pasted.current.text ? pasted.current.times : 0) + 1 };
          const by = 2 * pasted.current.times;
          const [frame, { w, h }] = [around(copied.parts), parts.design];
          // On a smaller label the old place may be beyond the edge.
          const smaller = copied.w > w || copied.h > h;
          const within = (at: number, size: number, room: number) => (smaller ? Math.max(0, Math.min(at + by, room - size)) - at : by);
          const [dx, dy] = [within(frame.x, frame.w, w), within(frame.y, frame.h, h)];
          const list = copied.parts.map((part) => ({ ...part, id: newId(), x: Number((part.x + dx).toFixed(2)), y: Number((part.y + dy).toFixed(2)) }));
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
