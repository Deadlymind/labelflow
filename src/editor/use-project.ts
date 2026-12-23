"use client";
// The document on the bench: the project with its undo steps, its draft, and every way to change it.
import { useEffect, useMemo, useRef, useState } from "react";
import { takeOver } from "@/handover";
import { t } from "@/i18n";
import { readKey, removeKey, toast, useDraft, useHistory, writeKey } from "@/kit";
import { type Design, newId, renameIn } from "@/label/design";
import { columnAt } from "@/label/fields";
import { askedFor, packed, type Picture, restorePictures } from "@/label/pictures";
import { placesOn, type Stock, stocks } from "@/label/stock";
import { removeColumn, renameColumn, type Table } from "@/label/table";
import { isTemplate, type TemplateId } from "@/label/templates";
import { usePictures } from "@/ui/label-canvas";
import { useLocale } from "@/use-locale";
import { aside, type EarlierWork, readEarlier } from "./earlier";
import { designOf, listingOf, newProject, onStock, own, paperOf, planOf, type Project, readProject, sizeKey, startWith, stillFree, tableOf, usualPaper, withTable, workOf } from "./project";
import { putBack, shelves, useEarlier, without } from "./shelf";

/** What another page sent along: a table from the home page, or a design or a sheet named in the address. `typed` when the visitor has put words of their own into it. */
function arrival(): { project: Project; typed: boolean } | undefined {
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
  if (parcel.used) project = { ...project, used: stillFree(parcel.used.filter((place) => place >= 0 && place < placesOn(project.stock)), project.stock) };
  return { project, typed: parcel.table !== undefined };
}

/** Every picture a project shows: the ones on the label, and the files its column names. */
function picturesIn({ design, table }: Project): string[] {
  if (typeof design === "string") return [];
  return design.parts.flatMap((part) => {
    if (part.kind !== "picture") return [];
    const column = columnAt(table?.columns ?? [], part.from);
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
  open: (table: Table) => set((now) => withTable(now, table).project),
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
export type Kept = { project: unknown; pictures: readonly Picture[] };
/** The draft of a sample that nobody has changed says so. It need not be kept when other work takes its place. */
const untouched = (data: unknown): boolean => typeof data === "object" && data !== null && (data as { untouched?: unknown }).untouched === true;

export function useProject() {
  const language = useLocale();
  const doc = useHistory<Project>(newProject);
  const { value: project, set, reset } = doc;
  const act = useMemo(() => actions(set), [set]);

  /** True once there is something here that would be a pity to lose. */
  const [touched, setTouched] = useState(false);
  const worth = touched || doc.canUndo;
  /** True once somebody has worked on it, and not only looked at a sample. */
  const [begun, setBegun] = useState(false);
  const mine = begun || doc.canUndo;
  const [opening, setOpening] = useState(false);

  // Pictures are heavy, so they are written only when others come onto the label.
  const loaded = usePictures();
  // biome-ignore lint/correctness/useExhaustiveDependencies: a picture that arrives later has to be looked up again
  const pictures = useMemo(() => packed(picturesIn(project)), [project.design, project.table, loaded]);
  /** What lies on the bench, for whatever happens later. */
  const bench = useRef({ project, pictures, mine });
  useEffect(() => {
    bench.current = { project, pictures, mine };
  });

  const shelf = useEarlier();
  /** Work that has to make room for other work waits on a shelf of its own. */
  const putAside = async ({ project: data, pictures }: Kept): Promise<EarlierWork | undefined> => {
    const work = workOf(data);
    if (!work) return undefined;
    const id = (data as Partial<Project>).work || newId();
    const entry: EarlierWork = { ...work, id, at: Date.now(), project: { ...(data as Project), work: id }, pictures };
    await shelf.put(aside(entry));
    return entry;
  };
  const came = useRef<"parcel" | "nothing" | undefined>(undefined);
  const [unpacked, setUnpacked] = useState(false);
  useEffect(() => {
    if (came.current) return;
    const parcel = arrival();
    came.current = parcel ? "parcel" : "nothing";
    reset(parcel?.project ?? newProject("product", usualPaper()));
    if (parcel) setTouched(true);
    if (parcel?.typed) setBegun(true);
    setUnpacked(true);
  }, [reset]);

  const bringBack = async ({ project: data, pictures }: Kept): Promise<boolean> => {
    const old = readProject(data);
    if (!old) return false;
    // Undo leads back to what was open, as long as this tab is. After that the shelf does.
    const open = bench.current;
    if (open.mine) await putAside(open);
    await restorePictures(pictures);
    set(old.work && old.work !== open.project.work ? old : { ...old, work: newId() });
    return true;
  };
  const openEarlier = async (work: EarlierWork) => {
    if (await bringBack(work)) toast.success(t("Your earlier work is open again."), { id: "opened", action: { label: t("Undo"), onClick: doc.undo } });
    else toast.info(t("There is no earlier work in this browser."), { id: "opened" });
  };
  const draft = useDraft<unknown>(
    shelves.draft,
    worth ? (mine ? project : { ...project, untouched: true }) : null,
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
        // Where only a sample lies on the bench, work of the visitor's own may be waiting beside it.
        const waiting = untouched(data) ? readEarlier(await readKey<unknown>(shelves.earlier).catch(() => undefined))[0] : parcel ? await putAside(kept) : undefined;
        if (!parcel) {
          await restorePictures(kept.pictures);
          reset(old);
          setTouched(true);
          setBegun(!untouched(data));
        }
        if (waiting) toast.info(t("Your earlier work is still here."), { id: "earlier", duration: 15_000, action: { label: t("Open it"), onClick: () => void openEarlier(waiting) } });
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
    /** Another table under the same design. Returns the columns that had to be guessed. */
    openTable: (table: Table) => {
      const { moved } = withTable(bench.current.project, table);
      act.open(table);
      return moved;
    },
    /** The work with its pictures, for a file. */
    whole: (): Kept => ({ project: { ...own(project), query: "" }, pictures }),
    bringBack,
    startOver: () => set(newProject("product", paperOf(project.stock))),
    /** Work that made room for the one that is open now. */
    earlier: shelf.list.filter(({ id }) => id !== project.work),
    openEarlier,
    forgetEarlier: (work: EarlierWork) => {
      const at = shelf.list.findIndex(({ id }) => id === work.id);
      void shelf.put(without(work));
      toast.info(t("Deleted “{name}”.", { name: work.name }), { id: "earlier", action: { label: t("Undo"), onClick: () => void shelf.put(putBack(work, at)) } });
    },
  };
}
