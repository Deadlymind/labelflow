"use client";
// The document on the bench: the project with its undo steps, its draft, and every way to change it.
import { useEffect, useMemo, useRef, useState } from "react";
import { takeOver } from "@/handover";
import { t } from "@/i18n";
import { readKey, removeKey, toast, useDraft, useHistory, writeKey } from "@/kit";
import { bind, type Design, renameIn } from "@/label/design";
import { askedFor, packed, type Picture, restorePictures } from "@/label/pictures";
import { placesOn, type Stock, stocks } from "@/label/stock";
import { removeColumn, renameColumn, type Table } from "@/label/table";
import { isTemplate, templateFor, type TemplateId } from "@/label/templates";
import { usePictures } from "@/ui/label-canvas";
import { useLocale } from "@/use-locale";
import { designOf, listingOf, newProject, onStock, own, paperOf, planOf, type Project, readProject, sizeKey, startWith, tableOf, usualPaper } from "./project";
import { shelves } from "./shelf";

/** What another page sent along: a table from the home page, or a design or a sheet named in the address. */
function arrival(): Project | undefined {
  const parcel = takeOver() ?? {};
  const address = new URL(location.href);
  const [design, sheet] = [address.searchParams.get("design"), address.searchParams.get("sheet")];
  if (design !== null || sheet !== null) {
    address.searchParams.delete("design");
    address.searchParams.delete("sheet");
    history.replaceState(history.state, "", address);
  }
  const id = parcel.template ?? (isTemplate(design) ? design : undefined);
  const stock = stocks.find((one) => one.id === (parcel.stock ?? sheet));
  if (!parcel.table && !id && !stock) return undefined;
  let project = newProject(id, usualPaper());
  if (parcel.table && parcel.design) {
    const { name, columns, rows } = parcel.table;
    project = { ...project, table: { name, columns, rows: rows.map((cells, index) => ({ id: index + 1, cells })) }, design: parcel.design };
  }
  if (stock) project = onStock(project, stock);
  return parcel.used ? { ...project, used: parcel.used.filter((place) => place >= 0 && place < placesOn(project.stock)) } : project;
}

/** Every picture a project shows: the ones on the label, and the files its column names. */
function picturesIn({ design, table }: Project): string[] {
  if (typeof design === "string") return [];
  return design.parts.flatMap((part) => {
    if (part.kind !== "picture") return [];
    const column = part.from === undefined ? -1 : (table?.columns.indexOf(part.from) ?? -1);
    return column < 0 ? [part.picture] : (table?.rows.map((row) => row.cells[column] ?? "") ?? []);
  });
}

/** Stores the pictures of this work. Those of the version from another tab stay with them. */
async function keepPictures(mine: readonly Picture[]): Promise<void> {
  const [list, ...versions] = await Promise.all([shelves.pictures, shelves.draft, shelves.other].map((key) => readKey<unknown>(key)));
  const keys = versions.flatMap((version) => {
    const old = readProject((version as { value?: unknown } | undefined)?.value);
    return old ? picturesIn(old) : [];
  });
  const theirs = Array.isArray(list) ? askedFor(list as Picture[], keys).filter(({ id }) => !mine.some((picture) => picture.id === id)) : [];
  const all = [...mine, ...theirs];
  await (all.length ? writeKey(shelves.pictures, all) : removeKey(shelves.pictures));
}

const actions = (set: (next: (now: Project) => Project, label?: string) => void) => ({
  settings: (patch: Partial<Project>, label?: string) => set((now) => ({ ...now, ...patch }), label),
  table: (how: (table: Table) => Table, label?: string) =>
    set((now) => {
      const mine = own(now);
      const table = how(mine.table);
      return table === mine.table ? now : { ...mine, table };
    }, label),
  design: (how: (design: Design) => Design, label?: string) =>
    set((now) => {
      const mine = own(now);
      return { ...mine, design: how(mine.design) };
    }, label),
  template: (id: TemplateId) => set((now) => startWith(now, id)),
  stock: (stock: Stock) => set((now) => onStock(now, stock)),
  /** Another table under the same design. The design looks for its columns there. */
  open: (table: Table) =>
    set((now) => {
      const cells = table.rows.slice(0, 60).map((row) => row.cells);
      const design = typeof now.design === "string" ? templateFor(now.design, now.stock, table) : bind(designOf(now), table.columns, cells).design;
      return { ...now, name: "", table, design, copiesFrom: null, query: "", sort: null, reverse: false, unique: false };
    }),
  renameColumn: (column: number, name: string) =>
    set((now) => {
      const mine = own(now);
      const from = mine.table.columns[column];
      const table = renameColumn(mine.table, column, name);
      const to = table.columns[column];
      if (from === to) return now;
      const follow = (one: string | null) => (one === from ? to : one);
      return { ...mine, table, design: renameIn(mine.design, from, to), sort: follow(now.sort), copiesFrom: follow(now.copiesFrom) };
    }),
  removeColumn: (column: number) =>
    set((now) => {
      const mine = own(now);
      const name = mine.table.columns[column];
      const forget = (one: string | null) => (one === name ? null : one);
      return { ...mine, table: removeColumn(mine.table, column), sort: forget(now.sort), copiesFrom: forget(now.copiesFrom) };
    }),
});
export type Actions = ReturnType<typeof actions>;

/** A whole piece of work: what the draft, the earlier work and a saved file hold. */
export type Kept = { project: unknown; pictures: Picture[] };

export function useProject() {
  const language = useLocale();
  const doc = useHistory<Project>(newProject);
  const { value: project, set, reset } = doc;
  const act = useMemo(() => actions(set), [set]);

  /** True once there is something here that would be a pity to lose. */
  const [touched, setTouched] = useState(false);
  const worth = touched || doc.canUndo;
  const [opening, setOpening] = useState(false);
  /** Work that was open when something else arrived from the home page. It waits on a shelf of its own. */
  const [earlier, setEarlier] = useState(false);
  useEffect(() => {
    readKey<Kept>(shelves.earlier).then(
      (kept) => setEarlier((known) => known || kept !== undefined),
      () => undefined,
    );
  }, []);
  const came = useRef<"parcel" | "nothing" | undefined>(undefined);
  const [unpacked, setUnpacked] = useState(false);
  useEffect(() => {
    if (came.current) return;
    const parcel = arrival();
    came.current = parcel ? "parcel" : "nothing";
    reset(parcel ?? newProject("product", usualPaper()));
    if (parcel) setTouched(true);
    setUnpacked(true);
  }, [reset]);

  const bringBack = async ({ project: data, pictures }: Kept): Promise<boolean> => {
    const old = readProject(data);
    if (!old) return false;
    await restorePictures(pictures);
    // As a step of its own, so that undo leads back to what was open.
    set(old);
    return true;
  };
  const draft = useDraft<unknown>(
    shelves.draft,
    worth ? project : null,
    (data) => {
      const old = readProject(data);
      if (!old) return;
      // Only the first one comes by itself. After that somebody has asked for the version from another tab.
      const parcel = came.current === "parcel";
      came.current = "nothing";
      setOpening(true);
      void (async () => {
        const list = await readKey<Picture[]>(shelves.pictures).catch(() => undefined);
        const kept: Kept = { project: data, pictures: Array.isArray(list) ? list : [] };
        if (parcel) {
          await writeKey(shelves.earlier, kept).then(
            () => setEarlier(true),
            () => undefined,
          );
          toast.info(t("Your earlier work is still here."), { id: "earlier", duration: 15_000, action: { label: t("Open it"), onClick: () => void bringBack(kept) } });
        } else {
          await restorePictures(kept.pictures);
          reset(old);
          setTouched(true);
        }
      })().finally(() => setOpening(false));
    },
    2,
  );

  /** True once it is clear what lies on the bench. Until then nothing is drawn, or the sample would flash up before the work of last time. */
  const [known, setKnown] = useState(false);
  if (!known && unpacked && draft.ready && !opening) setKnown(true);
  useEffect(() => {
    // Some browsers never answer when they are asked for what they keep.
    const timer = window.setTimeout(() => setKnown(true), 2000);
    return () => window.clearTimeout(timer);
  }, []);

  // Pictures are heavy, so they are written only when others come onto the label.
  const loaded = usePictures();
  // biome-ignore lint/correctness/useExhaustiveDependencies: a picture that arrives later has to be looked up again
  const pictures = useMemo(() => packed(picturesIn(project)), [project.design, project.table, loaded]);
  const names = pictures.map((picture) => picture.id).join(" ");
  const settled = draft.ready && !opening && worth && !draft.refused;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the names say when the pictures are others
  useEffect(() => {
    if (settled) void keepPictures(pictures).catch(() => undefined);
  }, [settled, names]);
  const { w, h } = project.stock;
  useEffect(() => {
    if (!settled) return;
    try {
      localStorage.setItem(sizeKey, JSON.stringify([w, h]));
    } catch {
      // Then the next visit starts with the usual size.
    }
  }, [settled, w, h]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the sample follows the language of the page
  const table = useMemo(() => tableOf(project), [project.table, language]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a template follows it too
  const design = useMemo(() => designOf(project), [project.design, project.stock, language]);
  const { query, sort, reverse, unique, copies, copiesFrom } = project;
  const listing = useMemo(() => listingOf({ query, sort, reverse, unique, copies, copiesFrom }, table, language), [query, sort, reverse, unique, copies, copiesFrom, table, language]);
  const plan = useMemo(() => planOf(project, table, design, listing), [project, table, design, listing]);

  return {
    project,
    plan,
    doc,
    draft,
    known,
    act,
    /** The work with its pictures, for a file. */
    whole: (): Kept => ({ project: { ...own(project), query: "" }, pictures }),
    bringBack,
    startOver: () => set(newProject("product", paperOf(project.stock))),
    earlier,
    openEarlier: async () => {
      const kept = await readKey<Kept>(shelves.earlier).catch(() => undefined);
      if (kept && (await bringBack(kept))) toast.success(t("Your earlier work is open again."), { id: "opened", action: { label: t("Undo"), onClick: doc.undo } });
      else {
        setEarlier(false);
        toast.info(t("There is no earlier work in this browser."), { id: "opened" });
      }
    },
  };
}
