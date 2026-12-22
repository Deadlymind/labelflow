"use client";
// Files that come in: tables, pictures and saved work, however they get here.
import { t } from "@/i18n";
import { toast, useIntake } from "@/kit";
import { tableFiles } from "@/label/open";
import type { Table } from "@/label/table";
import { reasonOf } from "@/ui/words";
import type { Parts, Spot } from "./use-parts";
import type { Kept } from "./use-project";
import { openWork, workFiles } from "./work-file";

export const isPictureFile = (file: File) => file.type.startsWith("image/");

type Wish = {
  onTable: (file: File) => Promise<Table | undefined>;
  parts: Parts;
  /** False when it is no work of this app. */
  bringBack: (kept: Kept) => Promise<boolean>;
  undo: () => void;
};

export function useFiles({ onTable, parts, bringBack, undo }: Wish) {
  const openSaved = async (file: File) => {
    const { name } = file;
    try {
      if (await bringBack(await openWork(file))) toast.success(t("Opened {name}", { name }), { id: "opened", action: { label: t("Undo"), onClick: undo } });
      else toast.error(t("{name} is not a file from LabelFlow, or it is damaged.", { name }), { id: "opened" });
    } catch (error) {
      toast.error(reasonOf(error, "This file could not be opened."), { id: "opened" });
    }
  };
  const take = async (files: readonly File[], at?: Spot) => {
    const work = files.find((file) => file.name.toLowerCase().endsWith(workFiles));
    if (work) return openSaved(work);
    const images = files.filter(isPictureFile);
    const table = files.find((file) => !isPictureFile(file));
    const opened = table ? await onTable(table) : undefined;
    if (images.length) await parts.putPictures(images, at, opened);
  };
  return useIntake({ accept: `${tableFiles},${workFiles},image/*`, multiple: true, dropText: t("Drop a table to print it, or a picture to put it on the label"), onFiles: (files) => void take(files) });
}
