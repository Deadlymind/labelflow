"use client";
import { Grid2x2, Tag, Table2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { plural, rtl, t } from "@/i18n";
import { fileName, isWriting, save, toast, useCommands, useIntake } from "@/kit";
import { ruler } from "@/label/canvas";
import { add, change, type Design, duplicate, newId, readDesign, remove, restack } from "@/label/design";
import { inspect, prepare, strangers } from "@/label/draw";
import { field, numberAt } from "@/label/fields";
import { partAt } from "@/label/hit";
import { tableFiles } from "@/label/open";
import { addPicture, hasPicture, type Picture } from "@/label/pictures";
import { spotOf } from "@/label/place";
import { addColumn, addRow, parseText, pasteCells, type Row, removeRows, setCell, switchRows, toCsv } from "@/label/table";
import { useAwake, useFonts, usePictures } from "@/ui/label-canvas";
import { measure, reasonOf } from "@/ui/words";
import { useLocale } from "@/use-locale";
import { type Bench, BenchContext, type Popup, type Tab, useStable } from "./bench";
import { useCarry } from "./carry";
import { correctionOf } from "./correction";
import { Grid, type Typing } from "./grid";
import { Inspector } from "./inspector";
import { Leaf, Verdict, Zoom } from "./leaf-bar";
import { OwnSheetWindow } from "./own-sheet";
import { columnOfPictures } from "./part-cards";
import { newPart, type Tool, toolOf } from "./parts";
import { PrinterWindow } from "./printer";
import { Rail } from "./rail";
import { useDesigns, usePrinters, useStocks } from "./shelf";
import { SheetCards } from "./sheet-cards";
import { SheetView } from "./sheet-view";
import { SourceBar } from "./source-bar";
import { Stage, type StageHandle } from "./stage";
import { Export, MoreMenu, Toolbar } from "./toolbar";
import { useChecks } from "./use-checks";
import { useExport } from "./use-export";
import { useProject } from "./use-project";
import { unnamed, useSource } from "./use-source";
import { BrokenWindow, DesignWindow, PasteWindow, RenameWindow } from "./windows";
import { openWork, packWork, workFiles } from "./work-file";
import "./editor.css";
import "./panels.css";
import "./source.css";

const nothing: ReadonlySet<string> = new Set();
const isPictureFile = (file: File) => file.type.startsWith("image/");
type Spot = { x: number; y: number };
/** The label in front: its row, which copy of it, its place among all labels (-1 when it is not printed) and where it lies on the roll. */
type Front = { row: Row | undefined; copy: number; index: number; rank: number };

export function Editor() {
  const language = useLocale();
  const { project, plan, doc, draft, act, whole, bringBack, startOver } = useProject();
  const { table, shown, jobs, sheets } = plan;
  const { stock, numbering } = project;

  const [tab, setTab] = useState<Tab>("label");
  const [popup, setPopup] = useState<Popup | null>(null);
  const [zoom, setZoom] = useState({ label: 1, sheet: 1 });
  const [scale, setScale] = useState(0);
  const view = tab === "sheet" ? "sheet" : "label";

  // The label in front. When its row is filtered out, the first one takes its place.
  const [front, setFront] = useState({ row: 1, copy: 0, column: 0 });
  const place = useMemo((): Front => {
    let index = jobs.findIndex((job) => job.row.id === front.row && job.copy === front.copy);
    if (index < 0) index = jobs.findIndex((job) => job.row.id === front.row);
    if (index >= 0) return { row: jobs[index].row, copy: jobs[index].copy, index, rank: index };
    const listed = shown.findIndex((row) => row.id === front.row);
    if (listed < 0) return jobs.length ? { row: jobs[0].row, copy: 0, index: 0, rank: 0 } : { row: shown[0], copy: 0, index: -1, rank: -0.5 };
    // A row that is switched off lies between the labels around it.
    const after = new Set(shown.slice(listed + 1).map((row) => row.id));
    const next = jobs.findIndex((job) => after.has(job.row.id));
    return { row: shown[listed], copy: 0, index: -1, rank: (next < 0 ? jobs.length : next) - 0.5 };
  }, [jobs, shown, front]);
  const { row: frontRow } = place;
  const showLabel = useCallback(
    (index: number) => {
      const job = jobs[index];
      if (job) setFront((old) => ({ row: job.row.id, copy: job.copy, column: old.column }));
    },
    [jobs],
  );

  const [picked, setPicked] = useState(nothing);
  const selection = useMemo(() => {
    const there = plan.design.parts.filter((part) => picked.has(part.id)).map((part) => part.id);
    return there.length === picked.size ? picked : new Set(there);
  }, [plan.design, picked]);
  const [live, setLive] = useState<Design | null>(null);
  const [typing, setTyping] = useState<Typing | null>(null);
  const design = live ?? plan.design;
  const ready = useMemo(() => (live ? prepare(live, table.columns) : plan.ready), [live, plan.ready, table.columns]);

  const cells = useMemo(() => {
    if (!frontRow) return [];
    return typing?.row === frontRow.id ? table.columns.map((_, column) => (column === typing.column ? typing.text : (frontRow.cells[column] ?? ""))) : frontRow.cells;
  }, [frontRow, typing, table.columns]);
  const values = useMemo(() => ({ cells, number: numberAt(numbering, Math.max(0, Math.ceil(place.rank))) }), [cells, numbering, place.rank]);
  const labels = useMemo(() => {
    if (!frontRow) return [];
    const around = [-2, -1, 1, 2].flatMap((offset) => {
      const index = (offset < 0 ? Math.ceil(place.rank) : Math.floor(place.rank)) + offset;
      const job = jobs[index];
      return job ? [{ offset, key: `${job.row.id}.${job.copy}`, shown: { cells: job.row.cells, number: numberAt(numbering, index) } }] : [];
    });
    return [...around, { offset: 0, key: `${frontRow.id}.${place.copy}`, shown: values }];
  }, [frontRow, place, jobs, numbering, values]);

  const checks = useChecks(plan.ready, jobs, numbering);
  const fonts = useFonts();
  const pictures = usePictures();
  const awake = useAwake();
  // biome-ignore lint/correctness/useExhaustiveDependencies: letters and pictures that arrive change what fits
  const marked = useMemo(() => new Set(frontRow && awake ? inspect(ready, values, ruler, hasPicture).map((finding) => finding.part) : []), [ready, values, frontRow, awake, fonts, pictures]);
  const missing = useMemo(() => strangers(plan.design, table.columns), [plan.design, table.columns]);

  const [sheet, setSheet] = useState(0);
  const sheetAt = Math.min(sheet, Math.max(0, sheets - 1));
  const go = (next: Tab) => {
    if (next === "sheet" && tab !== "sheet" && place.index >= 0) setSheet(spotOf(place.index, stock, plan.free).sheet);
    setTab(next);
    setLive(null);
  };

  const designs = useDesigns();
  const stocks = useStocks();
  const printers = usePrinters();
  const correction = useMemo(() => correctionOf(printers.list, stock), [printers.list, stock]);
  const out = useExport({ ready: plan.ready, stock, jobs, free: plan.free, numbering, correction, cutLines: project.cutLines, title: plan.title, language, leftwards: rtl() });

  // The red button waits until every label has been looked at.
  const [asked, setAsked] = useState<{ sheet?: number } | null>(null);
  const download = (only?: number) => {
    if (out.progress || asked || !jobs.length) return;
    if (document.activeElement instanceof HTMLElement && isWriting(document.activeElement)) document.activeElement.blur();
    setTimeout(() => setAsked({ sheet: only }));
  };
  useEffect(() => {
    if (!asked || checks.busy) return;
    setAsked(null);
    if (checks.stops) setPopup({ kind: "broken", sheet: asked.sheet });
    else void out.download(asked.sheet);
  }, [asked, checks, out]);

  const source = useSource((next) => {
    act.open(next);
    setFront({ row: next.rows[0]?.id ?? 1, copy: 0, column: 0 });
    setSheet(0);
    setTyping(null);
  }, doc.undo);

  const stage = useRef<StageHandle | null>(null);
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
  const put = (tool: Tool, more: { column?: string; text?: string; picture?: Picture; at?: Spot } = {}) => {
    const part = newPart(tool, { design: plan.design, table, ...more });
    act.design((now) => add(now, part));
    setPicked(new Set([part.id]));
    if (tab === "sheet") setTab("label");
  };
  /** Several pictures whose names stand in the table are one picture that changes from label to label. */
  const putPictures = async (files: readonly File[], at?: Spot) => {
    const good = await takePictures(files);
    if (!good.length) return;
    const asked = plan.design.parts.some((part) => part.kind === "picture" && part.from !== undefined);
    const column = columnOfPictures(good.map(({ name }) => name), table.columns, table.rows);
    if (asked && column) {
      toast.success(plural(good.length, "Added {count} picture for the table", "Added {count} pictures for the table"), { id: "picture" });
      return;
    }
    const chosen = plan.design.parts.find((part) => selection.has(part.id));
    if (column && good.length > 1) put("picture", { column, picture: good[0], at });
    else if (!at && chosen?.kind === "picture" && selection.size === 1) act.design((now) => change(now, chosen.id, (part) => (part.kind === "picture" ? { ...part, from: undefined, picture: good[0].id, h: Number(((part.w * good[0].h) / good[0].w).toFixed(2)) } : part)));
    else put("picture", { picture: good[0], at });
  };

  const pictureInput = useRef<HTMLInputElement>(null);
  const pictureSpot = useRef<Spot | undefined>(undefined);
  const addTool = (tool: Tool, at?: Spot) => {
    if (tool !== "picture") return put(tool, { at });
    pictureSpot.current = at;
    pictureInput.current?.click();
  };

  const takeFiles = async (files: readonly File[], at?: Spot) => {
    const work = files.find((file) => file.name.toLowerCase().endsWith(workFiles));
    const images = files.filter(isPictureFile);
    const tables = files.filter((file) => file !== work && !isPictureFile(file));
    if (work) {
      try {
        if (await bringBack(await openWork(work))) toast.success(t("Opened {name}", { name: work.name }), { id: "opened", action: { label: t("Undo"), onClick: doc.undo } });
        else toast.error(t("{name} is not a file from LabelFlow, or it is damaged.", { name: work.name }), { id: "opened" });
      } catch (error) {
        toast.error(reasonOf(error, "This file could not be opened."), { id: "opened" });
      }
      return;
    }
    if (tables[0]) await source.open(tables[0]);
    if (images.length) await putPictures(images, at);
  };
  const intake = useIntake({ accept: `${tableFiles},${workFiles},image/*`, multiple: true, dropText: t("Drop a table to print it, or a picture to put it on the label"), onFiles: (files) => void takeFiles(files) });

  const carry = useCarry(
    stage,
    (load, at) => {
      const under = load.column === undefined ? undefined : partAt(plan.design, at.x, at.y, 0.5);
      if (load.column !== undefined && (under?.kind === "text" || under?.kind === "code")) {
        const words = field(load.column);
        act.design((now) => change(now, under.id, (part) => (part.kind === "text" || part.kind === "code" ? { ...part, text: words } : part)));
        setPicked(new Set([under.id]));
      } else if (load.column === undefined) addTool(load.tool, at);
      else put(load.tool, { column: load.column, at });
    },
    ({ name, column }, at) => {
      if (column === undefined) return t(name);
      const under = at && partAt(plan.design, at.x, at.y, 0.5);
      return under?.kind === "text" || under?.kind === "code" ? t("Show {name} here", { name }) : name;
    },
  );

  const chosen = plan.design.parts.filter((part) => selection.has(part.id));
  const nudge = (dx: number, dy: number) => act.design((now) => change(now, selection, (part) => ({ ...part, x: Number((part.x + dx).toFixed(2)), y: Number((part.y + dy).toFixed(2)) })), "nudge");
  const copyParts = () => {
    const made = duplicate(plan.design, selection);
    act.design(() => made.design);
    setPicked(new Set(made.ids));
  };
  const leaf = (by: number) => {
    if (view === "sheet") setSheet(Math.min(sheets - 1, Math.max(0, sheetAt + by)));
    else showLabel(by > 0 ? Math.floor(place.rank) + by : Math.ceil(place.rank) + by);
  };
  const side = rtl() ? -1 : 1;
  const saveWork = async () => save(await packWork(whole()), fileName(plan.title, "labelflow"), { next: [] });

  const some = selection.size > 0 && view === "label";
  const steps = [
    ["left", -1, 0],
    ["right", 1, 0],
    ["up", 0, -1],
    ["down", 0, 1],
  ] as const;
  useCommands([
    { id: "export", title: "Download PDF", group: "File", keys: "mod+s", run: () => download(), when: jobs.length > 0, also: "print export" },
    { id: "export-sheet", title: "Download this sheet", group: "File", run: () => download(sheetAt), when: sheets > 1 },
    { id: "open", title: "Open data file", group: "File", keys: "mod+o", run: intake.pick, also: "csv excel xlsx import table" },
    { id: "paste-table", title: "Paste a table", group: "File", run: () => setPopup({ kind: "paste" }) },
    { id: "work-file", title: "Save the work as a file", group: "File", run: () => void saveWork(), also: "backup project" },
    { id: "undo", title: "Undo", group: "Edit", keys: "mod+z", run: doc.undo, when: doc.canUndo },
    { id: "redo", title: "Redo", group: "Edit", keys: ["mod+shift+z", "mod+y"], run: doc.redo, when: doc.canRedo },
    { id: "all", title: "Choose every part", group: "Edit", keys: "mod+a", whileWriting: false, run: () => setPicked(new Set(plan.design.parts.map((part) => part.id))), when: view === "label" && plan.design.parts.length > 0 },
    { id: "duplicate", title: "Duplicate", group: "Edit", keys: "mod+d", whileWriting: false, run: copyParts, when: some },
    { id: "delete", title: "Delete", group: "Edit", keys: ["delete", "backspace"], run: () => act.design((now) => remove(now, selection)), when: some },
    { id: "front", title: "Bring to the front", group: "Edit", keys: "mod+]", run: () => act.design((now) => restack(now, selection, "front")), when: some },
    { id: "back", title: "Send to the back", group: "Edit", keys: "mod+[", run: () => act.design((now) => restack(now, selection, "back")), when: some },
    { id: "deselect", title: "Choose nothing", keys: "escape", run: () => setPicked(nothing), when: some, onlyKeys: true },
    ...steps.flatMap(([key, x, y]) => [
      { id: `nudge-${key}`, title: "Move the part", keys: key, run: () => nudge(x * 0.5, y * 0.5), when: some, onlyKeys: true },
      { id: `nudge-far-${key}`, title: "Move the part further", keys: `shift+${key}`, run: () => nudge(x * 5, y * 5), when: some, onlyKeys: true },
    ]),
    { id: "next", title: view === "sheet" ? "Next sheet" : "Next label", group: "View", keys: side > 0 ? "right" : "left", run: () => leaf(1), when: !some },
    { id: "previous", title: view === "sheet" ? "Previous sheet" : "Previous label", group: "View", keys: side > 0 ? "left" : "right", run: () => leaf(-1), when: !some },
    { id: "view", title: view === "sheet" ? "Show the label" : "Show the sheet", group: "View", run: () => go(view === "sheet" ? "label" : "sheet") },
    { id: "sheet-own", title: "Describe your own sheet", group: "Paper", run: () => setPopup({ kind: "sheet" }) },
    { id: "printer", title: "Match your printer", group: "Paper", run: () => setPopup({ kind: "printer" }), also: "calibrate offset test sheet" },
    { id: "keep-design", title: "Save this design", group: "Edit", run: () => setPopup({ kind: "design" }), when: plan.design.parts.length > 0 },
  ]);

  // Copying, cutting and pasting parts, and anything else that comes from the clipboard.
  const board = useStable({
    copy: (event: ClipboardEvent) => {
      if (!some || isWriting(event.target) || !getSelection()?.isCollapsed || document.querySelector("dialog:modal")) return;
      event.clipboardData?.setData("text/plain", JSON.stringify({ labelflow: 1, w: plan.design.w, h: plan.design.h, parts: chosen }));
      event.preventDefault();
      if (event.type === "cut") act.design((now) => remove(now, selection));
    },
    paste: (event: ClipboardEvent) => {
      if (event.defaultPrevented || isWriting(event.target) || event.clipboardData?.files.length || document.querySelector("dialog:modal")) return;
      const text = event.clipboardData?.getData("text/plain") ?? "";
      if (!text.trim()) return;
      event.preventDefault();
      if (text.startsWith('{"labelflow":')) {
        try {
          const parts = readDesign(JSON.parse(text))?.parts.map((part) => ({ ...part, id: newId(), x: part.x + 2, y: part.y + 2 }));
          if (!parts?.length) return;
          act.design((now) => add(now, ...parts));
          setPicked(new Set(parts.map((part) => part.id)));
          setTab("label");
        } catch {
          toast.error(t("The clipboard holds parts that cannot be read. Copy them again."), { id: "paste" });
        }
        return;
      }
      const lines = parseText(text).filter((line) => line.some((cell) => cell.trim()));
      // Several lines with the same number of cells are a table. Anything else is a text for the label.
      if (text.includes("\t") || (lines.length > 1 && lines[0].length > 1 && lines.every((line) => line.length === lines[0].length))) {
        const problem = source.paste(text);
        if (problem) toast.error(problem, { id: "opened" });
      } else put("text", { text: text.trim().slice(0, 2000) });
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

  const rows = useStable({
    onTyping: setTyping,
    onFocus: ({ row, column }: { row: number; column: number }) => setFront((old) => ({ row, column, copy: old.row === row ? old.copy : 0 })),
    onCell: ({ row, column, text }: Typing) => {
      const old = table.rows.find((one) => one.id === row);
      if (old && (old.cells[column] ?? "") !== text) act.table((now) => setCell(now, row, column, text));
    },
    onPaste: ({ row, column }: { row: number; column: number }, text: string) => {
      const block = parseText(text);
      setTyping(null);
      act.table((now) => pasteCells(now, row, column, block, shown, unnamed));
      toast.success(plural(block.length, "Pasted {count} row", "Pasted {count} rows"), { id: "paste", action: { label: t("Undo"), onClick: doc.undo } });
    },
    onSwitch: (row: number, off: boolean) => act.table((now) => switchRows(now, new Set([row]), off)),
    onAddRow: (after?: number) => {
      const added = addRow(table, after);
      act.table(() => added.table);
      setFront({ row: added.id, copy: 0, column: 0 });
      // A filter would hide the empty row again at once.
      if (project.query) act.settings({ query: "" });
      requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-cell="${added.id}:0"]`)?.focus());
    },
    onRemoveRow: (row: number) => {
      const at = shown.findIndex((one) => one.id === row);
      const next = shown[at + 1] ?? shown[at - 1];
      act.table((now) => removeRows(now, new Set([row])));
      if (next) setFront((old) => ({ ...old, row: next.id, copy: 0 }));
      toast.info(t("Deleted a row."), { id: "row", action: { label: t("Undo"), onClick: doc.undo } });
    },
    onAddColumn: () => {
      act.table((now) => addColumn(now, unnamed(now.columns.length + 1)));
      setPopup({ kind: "rename", column: table.columns.length });
    },
    onRename: (column: number) => setPopup({ kind: "rename", column }),
    onSort: (column: number | null, reverse: boolean) => act.settings({ sort: column === null ? null : table.columns[column], reverse }),
    onPlace: (column: number) => put("text", { column: table.columns[column] }),
    onCopies: (column: number | null) => act.settings({ copiesFrom: column === null ? null : table.columns[column] }),
    onCarry: (column: number, event: React.PointerEvent<HTMLElement>) => carry.start({ tool: "text", name: table.columns[column], column: table.columns[column] })(event),
    onRemoveColumn: (column: number) => {
      act.removeColumn(column);
      toast.info(t("Deleted the column “{name}”.", { name: table.columns[column] }), { id: "row", action: { label: t("Undo"), onClick: doc.undo } });
    },
  });
  const focus = useMemo(() => ({ row: frontRow?.id ?? 0, column: front.column }), [frontRow?.id, front.column]);
  const again = () => {
    startOver();
    setPicked(nothing);
    setFront({ row: 1, copy: 0, column: 0 });
    toast.info(t("The sample is back."), { id: "opened", action: { label: t("Undo"), onClick: doc.undo } });
  };

  const bench: Bench = {
    project,
    plan,
    act,
    undo: doc.undo,
    design,
    ready,
    selection,
    select: setPicked,
    values,
    checks,
    designs: designs.list,
    keepDesigns: designs.put,
    stocks: stocks.list,
    keepStocks: stocks.put,
    printers: printers.list,
    keepPrinters: printers.put,
    takePictures,
    open: setPopup,
    go,
  };
  const close = () => setPopup(null);
  const [tall, setTall] = useState(250);
  const empty = !table.rows.length ? "The sheet is empty." : !shown.length ? "No matching records. Clear the filter to print." : undefined;

  return (
    <BenchContext value={bench}>
      <h1 className="unseen">Editor</h1>
      {intake.field}
      <input
        ref={pictureInput}
        type="file"
        hidden
        multiple
        accept="image/*"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length) void putPictures(files, pictureSpot.current);
        }}
      />
      {/* biome-ignore lint/a11y/noStaticElementInteractions: only keeps the arrow keys of sliders and choices from moving parts as well */}
      <div
        className="bench"
        data-tab={tab}
        style={{ "--table": `${tall}px` } as React.CSSProperties}
        onKeyDown={(event) => {
          if (event.key.startsWith("Arrow") && event.target instanceof HTMLInputElement && /^(radio|range)$/.test(event.target.type)) event.stopPropagation();
        }}
      >
        <Toolbar title={plan.title} name={project.name} onName={(name) => act.settings({ name })} doc={doc} draft={draft} worth={doc.canUndo || draft.savedAt !== null} tab={tab} onTab={go}>
          <MoreMenu onOpen={intake.pick} onFile={() => void saveWork()} onNew={again} sheets={sheets} onSheet={() => download(sheetAt)} busy={!!out.progress} />
          <Export title={plan.title} progress={out.progress} waiting={!!asked} nothing={!jobs.length} sheets={sheets} onDownload={() => download()} onSheet={() => download(sheetAt)} onCancel={() => (asked ? setAsked(null) : out.cancel())} make={out.file} />
        </Toolbar>

        <Rail onAdd={(tool) => addTool(tool)} carry={carry.start} />

        <section
          className="bench-stage"
          aria-label={view === "sheet" ? t("Sheet") : t("Label")}
          onDrop={(event) => {
            // Pictures land where they are let go. Everything else goes the usual way.
            const files = [...event.dataTransfer.files];
            const at = stage.current?.placeAt(event.clientX, event.clientY);
            if (view !== "label" || !at || !files.length || !files.every(isPictureFile)) return;
            event.preventDefault();
            void putPictures(files, at);
          }}
        >
          {view === "sheet" ? (
            <SheetView
              ready={plan.ready}
              stock={stock}
              jobs={jobs}
              free={plan.free}
              used={project.used}
              numbering={numbering}
              cutLines={project.cutLines}
              sheet={sheetAt}
              sheets={sheets}
              zoom={zoom.sheet}
              onScale={setScale}
              current={place.index}
              onUse={(spot) => act.settings({ used: project.used.includes(spot) ? project.used.filter((one) => one !== spot) : [...project.used, spot] })}
              onShow={(index) => {
                showLabel(index);
                go("label");
              }}
            />
          ) : (
            <Stage
              ready={ready}
              labels={labels}
              index={place.rank}
              round={stock.round}
              zoom={zoom.label}
              onZoom={(by) => setZoom((old) => ({ ...old, label: Math.min(8, Math.max(1, old.label * by)) }))}
              onScale={setScale}
              leftwards={rtl()}
              selection={selection}
              marked={marked}
              dimmed={frontRow !== undefined && place.index < 0}
              onSelect={setPicked}
              onLive={setLive}
              onChange={(next) => act.design(() => next)}
              onLeaf={leaf}
              onWrite={() => {
                const area = document.querySelector<HTMLTextAreaElement>("[data-write]");
                area?.focus();
                area?.select();
              }}
              hold={stage}
            />
          )}
          {view === "label" && (empty || (frontRow && place.index < 0) || !plan.design.parts.length) && (
            <div className="stage-note">
              {empty ? (
                <>
                  <p>{empty}</p>
                  <button type="button" className="btn small" onClick={() => (table.rows.length ? act.settings({ query: "", unique: false }) : rows.onAddRow())}>
                    {table.rows.length ? "Clear filters" : "Add a row"}
                  </button>
                </>
              ) : !plan.design.parts.length ? (
                <p>This label is still empty. Put a text, a code or a picture on it.</p>
              ) : (
                <>
                  <p>This row is switched off, so it is not printed.</p>
                  <button type="button" className="btn small" onClick={() => frontRow && rows.onSwitch(frontRow.id, false)}>
                    Print it again
                  </button>
                </>
              )}
            </div>
          )}
        </section>

        <div className="leaf-bar">
          <button type="button" className="leaf-size" translate="no" title={t("Choose the sheet")} onClick={() => go("sheet")}>
            {measure(stock.w, stock.h)}
          </button>
          {view === "sheet" ? <Leaf kind="sheet" at={sheets ? sheetAt : -1} count={sheets} onGo={setSheet} /> : <Leaf kind="label" at={place.index} count={jobs.length} onGo={showLabel} />}
          <div className="leaf-end">
            <Verdict
              checks={checks}
              missing={missing}
              count={jobs.length}
              onShow={({ index, finding }) => {
                showLabel(index);
                setPicked(new Set([finding.part]));
                go("label");
              }}
              onPart={(part) => {
                setPicked(new Set([part]));
                go("label");
              }}
            />
            <Zoom scale={scale} zoom={zoom[view]} onZoom={(next) => setZoom((old) => ({ ...old, [view]: Math.min(8, Math.max(1, next)) }))} />
          </div>
        </div>

        <section className="source" aria-label={t("Table data")}>
          <Divider value={tall} onChange={setTall} />
          <SourceBar
            table={table}
            shown={shown.length}
            order={plan.order}
            source={source.source}
            reading={source.reading}
            sample={project.table === null}
            onQuery={(query) => act.settings({ query }, "query")}
            onOrder={({ unique, sorted }) => act.settings({ ...(unique === undefined ? {} : { unique }), ...(sorted === false ? { sort: null } : {}) })}
            onOpen={intake.pick}
            onPaste={() => setPopup({ kind: "paste" })}
            onSource={source.change}
            onAddRow={() => rows.onAddRow()}
            onAddColumn={rows.onAddColumn}
            onAll={() => act.table((now) => switchRows(now, new Set(now.rows.map((row) => row.id)), false))}
            onCsv={() => save(new Blob([toCsv(table)], { type: "text/csv" }), fileName(table.name.replace(/\.[a-z0-9]{2,5}$/i, "") || plan.title, "csv"), {})}
            onSample={again}
          />
          <Grid table={table} rows={shown} order={plan.order} copies={project.copiesFrom === null ? -1 : table.columns.indexOf(project.copiesFrom)} marks={checks.rows} focus={focus} typing={typing} {...rows} />
        </section>

        <aside className="inspector" aria-label={view === "sheet" ? t("Paper and copies") : chosen.length === 1 ? t(toolName(chosen[0])) : t("Design")}>
          {view === "sheet" ? <SheetCards /> : <Inspector />}
        </aside>

        <nav className="tabs" aria-label={t("Parts of the editor")}>
          {(
            [
              ["label", "Label", Tag],
              ["table", "Table", Table2],
              ["sheet", "Sheet", Grid2x2],
            ] as const
          ).map(([id, name, Icon]) => (
            <button key={id} type="button" aria-pressed={tab === id} onClick={() => go(id)}>
              <Icon size={22} aria-hidden="true" />
              <span>{name}</span>
            </button>
          ))}
        </nav>
      </div>
      {carry.shadow}
      {popup?.kind === "paste" && <PasteWindow onClose={close} onUse={source.paste} />}
      {popup?.kind === "rename" && <RenameWindow column={popup.column} onClose={close} />}
      {popup?.kind === "design" && <DesignWindow onClose={close} />}
      {popup?.kind === "sheet" && <OwnSheetWindow onClose={close} />}
      {popup?.kind === "printer" && <PrinterWindow onClose={close} />}
      {popup?.kind === "broken" && (
        <BrokenWindow
          count={checks.stops}
          onClose={close}
          onAnyway={() => {
            close();
            void out.download(popup.sheet);
          }}
          onShow={() => {
            close();
            const first = checks.list.find(({ finding }) => finding.weight === "stop");
            if (!first) return;
            showLabel(first.index);
            setPicked(new Set([first.finding.part]));
            go("label");
          }}
        />
      )}
    </BenchContext>
  );
}

const toolName = (part: Parameters<typeof toolOf>[0]): string => ({ text: "Text", bars: "Barcode", qr: "QR code", picture: "Picture", line: "Line", box: "Box" })[toolOf(part)];

/** Gives the table more or less of the window. */
function Divider({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const limits = { low: 150, high: 520 };
  const set = (next: number) => onChange(Math.round(Math.min(limits.high, Math.max(limits.low, next))));
  return (
    // biome-ignore lint/a11y/useSemanticElements: a separator that can be moved is not a line between paragraphs
    <div
      className="divider"
      role="separator"
      aria-orientation="horizontal"
      aria-label={t("Height of the table")}
      aria-valuenow={value}
      aria-valuemin={limits.low}
      aria-valuemax={limits.high}
      tabIndex={0}
      onKeyDown={(event) => {
        const by = { ArrowUp: 24, ArrowDown: -24 }[event.key];
        if (!by) return;
        event.preventDefault();
        event.stopPropagation();
        set(value + by);
      }}
      onDoubleClick={() => onChange(250)}
      onPointerDown={(event) => {
        event.preventDefault();
        const from = { y: event.clientY, value };
        const bar = event.currentTarget;
        bar.setPointerCapture(event.pointerId);
        const move = (now: PointerEvent) => set(from.value + from.y - now.clientY);
        const end = () => {
          bar.removeEventListener("pointermove", move);
          bar.removeEventListener("pointerup", end);
          bar.removeEventListener("pointercancel", end);
        };
        bar.addEventListener("pointermove", move);
        bar.addEventListener("pointerup", end);
        bar.addEventListener("pointercancel", end);
      }}
    />
  );
}
