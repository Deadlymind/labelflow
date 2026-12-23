"use client";
// The parts on the label: which of them are chosen, and every way to add, move and copy them.
import { useMemo, useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import { add, change, type Design, duplicate, type Part } from "@/label/design";
import { prepare } from "@/label/draw";
import { addPicture, type Picture } from "@/label/pictures";
import { reasonOf } from "@/ui/words";
import { columnOfPictures, sayNoMatch } from "./part-cards";
import { newPart, newPictures, type Tool } from "./parts";
import type { Plan } from "./project";
import type { Actions } from "./use-project";

/** A place on the label, in mm. */
export type Spot = { x: number; y: number };
const nothing: ReadonlySet<string> = new Set();
/** More pictures than this on one label are a mistake. */
const mostAtOnce = 12;

/** `onLabel` is called when something new lies on the label, so that it can be brought into view. */
export function useParts(plan: Plan, act: Actions, onLabel: () => void) {
  const { table } = plan;
  const [picked, select] = useState(nothing);
  // Undo can take a chosen part away.
  const selection = useMemo(() => {
    const there = plan.design.parts.filter((part) => picked.has(part.id)).map((part) => part.id);
    return there.length === picked.size ? picked : new Set(there);
  }, [plan.design, picked]);
  const chosen = useMemo(() => plan.design.parts.filter((part) => selection.has(part.id)), [plan.design, selection]);

  /** The design while something is dragged, before it is a step that can be undone. */
  const [live, setLive] = useState<Design | null>(null);
  const design = live ?? plan.design;
  const ready = useMemo(() => (live ? prepare(live, table.columns, plan.guides === "marks") : plan.ready), [live, plan.ready, plan.guides, table.columns]);

  const place = (made: readonly Part[]) => {
    act.design((now) => add(now, ...made));
    select(new Set(made.map((part) => part.id)));
    onLabel();
  };
  const put = (tool: Tool, more: { column?: string; text?: string; picture?: Picture; at?: Spot } = {}) => place([newPart(tool, { design: plan.design, table, ...more })]);

  const takePictures = async (files: readonly File[]): Promise<Picture[]> => {
    const good: Picture[] = [];
    for (const file of files) {
      try {
        good.push(await addPicture(file));
      } catch (error) {
        toast.error(reasonOf(error, "This picture could not be read."), { id: "picture" });
      }
    }
    return good;
  };
  /** Several pictures whose names stand in the table are one picture that changes from label to label. Others are spread over the label. */
  const putPictures = async (files: readonly File[], at?: Spot, { columns, rows } = table) => {
    const good = await takePictures(files);
    if (!good.length) return;
    const waiting = plan.design.parts.some((part) => part.kind === "picture" && part.from !== undefined);
    const column = columnOfPictures(good.map(({ name }) => name), columns, rows);
    if (waiting && column) {
      toast.success(plural(good.length, "Added {count} picture for the table", "Added {count} pictures for the table"), { id: "picture" });
      return;
    }
    const [only] = chosen;
    if (column && good.length > 1) put("picture", { column, picture: good[0], at });
    else if (good.length > 1) {
      place(newPictures(good.slice(0, mostAtOnce), { design: plan.design, table }));
      sayNoMatch();
    } else if (!at && only?.kind === "picture" && chosen.length === 1) act.design((now) => change(now, only.id, (part) => (part.kind === "picture" ? { ...part, from: undefined, picture: good[0].id, h: Number(((part.w * good[0].h) / good[0].w).toFixed(2)) } : part)));
    else put("picture", { picture: good[0], at });
  };

  const input = useRef<HTMLInputElement>(null);
  const spot = useRef<Spot | undefined>(undefined);
  return {
    selection,
    select,
    deselect: () => select(nothing),
    chosen,
    design,
    ready,
    setLive,
    put,
    takePictures,
    putPictures,
    /** Puts something from the row of tools on the label. A picture has to be chosen first. */
    use: (tool: Tool, at?: Spot) => {
      if (tool !== "picture") return put(tool, { at });
      spot.current = at;
      input.current?.click();
    },
    nudge: (dx: number, dy: number) => act.design((now) => change(now, selection, (part) => ({ ...part, x: Number((part.x + dx).toFixed(2)), y: Number((part.y + dy).toFixed(2)) })), "nudge"),
    copy: () => {
      const made = duplicate(plan.design, selection);
      act.design(() => made.design);
      select(new Set(made.ids));
    },
    /** The field behind the picture tool. */
    field: (
      <input
        ref={input}
        type="file"
        hidden
        multiple
        accept="image/*"
        aria-label={t("Picture")}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length) void putPictures(files, spot.current);
        }}
      />
    ),
  };
}
export type Parts = ReturnType<typeof useParts>;
