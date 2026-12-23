"use client";
import { useMemo, useRef, useState } from "react";
import { rtl, t } from "@/i18n";
import { fileName, save, toast } from "@/kit";
import { ruler } from "@/label/canvas";
import { change } from "@/label/design";
import { field } from "@/label/fields";
import { partAt } from "@/label/hit";
import { inspect, strangers } from "@/label/inspect";
import { pictureOf } from "@/label/pictures";
import { spotOf } from "@/label/place";
import { switchRows, toCsv } from "@/label/table";
import { useAwake, useFonts, usePictures } from "@/ui/label-canvas";
import { measure } from "@/ui/words";
import { useLocale } from "@/use-locale";
import { type Bench, BenchContext, type Popup, type Tab } from "./bench";
import { type Load, useCarry } from "./carry";
import { correctionOf } from "./correction";
import { Divider, usualHeight } from "./divider";
import { Grid } from "./grid";
import { Inspector } from "./inspector";
import { Leaf, Verdict, Zoom } from "./leaf-bar";
import { OwnSheetWindow } from "./own-sheet";
import { nameOf } from "./parts";
import { stillFree } from "./project";
import { PrinterWindow } from "./printer";
import { Rail } from "./rail";
import { useDesigns, usePrinters, useStocks } from "./shelf";
import { SheetCards } from "./sheet-cards";
import { SheetView } from "./sheet-view";
import { SourceBar } from "./source-bar";
import { Stage, type StageHandle } from "./stage";
import { StageNote } from "./stage-note";
import { Tabs } from "./tabs";
import { Export, MoreMenu, Toolbar } from "./toolbar";
import { bitOf, useChecks } from "./use-checks";
import { useClipboard } from "./use-clipboard";
import { useExport } from "./use-export";
import { isPictureFile, useFiles } from "./use-files";
import { useFront } from "./use-front";
import { useKeys } from "./use-keys";
import { type Spot, useParts } from "./use-parts";
import { useProject } from "./use-project";
import { useRows } from "./use-rows";
import { useSource } from "./use-source";
import { DesignWindow, EarlierWindow, PasteWindow, RenameWindow, TroubleWindow } from "./windows";
import { packWork } from "./work-file";
import "./editor.css";
import "./panels.css";
import "./source.css";

export function Editor() {
  const language = useLocale();
  const { project, plan, doc, draft, known, act, openTable, whole, bringBack, startOver, earlier, openEarlier, forgetEarlier } = useProject();
  const { table, shown, jobs, sheets } = plan;
  const { stock, numbering } = project;

  const [tab, setTab] = useState<Tab>("label");
  const [popup, open] = useState<Popup | null>(null);
  const close = () => open(null);
  const [zoom, setZoom] = useState({ label: 1, sheet: 1 });
  /** Between all of it and eight times as large. */
  const zoomTo = (next: (old: number) => number) => setZoom((old) => ({ ...old, [view]: Math.min(8, Math.max(1, next(old[view]))) }));
  const [scale, setScale] = useState(0);
  const [tall, setTall] = useState(usualHeight);
  const view = tab === "sheet" ? "sheet" : "label";

  const front = useFront(plan, project);
  const { place, values } = front;
  const parts = useParts(plan, act, () => setTab((now) => (now === "sheet" ? "label" : now)));
  const some = parts.selection.size > 0 && view === "label";

  const checks = useChecks(plan.ready, jobs, numbering);
  const missing = useMemo(() => strangers(plan.design, table.columns), [plan.design, table.columns]);
  const fonts = useFonts();
  const pictures = usePictures();
  const awake = useAwake();
  // biome-ignore lint/correctness/useExhaustiveDependencies: letters and pictures that arrive change what fits
  const flaws = useMemo(() => (place.row && awake ? inspect(parts.ready, values, ruler, pictureOf) : []), [parts.ready, values, place.row, awake, fonts, pictures]);
  const marked = useMemo(() => new Set(flaws.map((finding) => finding.part)), [flaws]);

  const printed = useMemo(() => jobs.reduce((sum, { copy }) => sum + (copy ? 0 : 1), 0), [jobs]);
  const blank = !plan.design.parts.length;
  // An empty sheet with lines to cut along can still be of use.
  const nothing = !jobs.length ? t("There is no label to print. Switch on at least one row.") : blank && plan.guides !== "lines" ? t("There is nothing on the label yet. Put a text, a code or a picture on it.") : undefined;

  const [sheet, setSheet] = useState(0);
  const sheetAt = Math.min(sheet, Math.max(0, sheets - 1));
  /** The sheet in sight, or the one that holds the label in front. */
  const sheetNow = view === "sheet" || place.index < 0 ? sheetAt : spotOf(place.index, stock, plan.free).sheet;
  const go = (next: Tab) => {
    if (next === "sheet" && tab !== "sheet") setSheet(sheetNow);
    setTab(next);
    parts.setLive(null);
  };
  const leaf = (by: number) => {
    if (view === "sheet") setSheet(Math.min(sheets - 1, Math.max(0, sheetAt + by)));
    else front.show(by > 0 ? Math.floor(place.rank) + by : Math.ceil(place.rank) + by);
  };
  /** Shows a label with one of its parts chosen. */
  const showPart = (part: string, index?: number) => {
    if (index !== undefined) front.show(index);
    parts.select(new Set([part]));
    go("label");
  };

  const designs = useDesigns();
  const stocks = useStocks();
  const printers = usePrinters();
  const correction = useMemo(() => correctionOf(printers.list, stock), [printers.list, stock]);
  // The place where something was sent off says what comes next.
  const sending = useRef(false);
  const out = useExport({
    job: { ready: plan.ready, stock, jobs, free: plan.free, numbering, correction, guides: plan.guides, title: plan.title, language, leftwards: rtl() },
    checks,
    plan,
    missing,
    onTrouble: (trouble, then) => open({ kind: "trouble", trouble, then, sends: sending.current }),
  });
  const showCell = (row: number, column: string | null) => {
    front.go(row, column === null ? undefined : Math.max(0, table.columns.indexOf(column)));
    go("table");
  };
  /** Leads to the first label with something wrong, or to the row or the setting that is to blame. */
  const showTrouble = ({ first }: { first: number }) => {
    if (first < 0) {
      const [stranger] = missing;
      const [guess] = plan.guesses;
      if (stranger) showPart(stranger.part);
      else if (guess) showCell(guess.row.id, project.copiesFrom);
      else go("sheet");
      return;
    }
    // A code with a cross comes before a word that is cut.
    const crossed = (checks.marks[first] & bitOf.crossed) !== 0;
    const { row } = jobs[first];
    const found = checks.list.find(({ row: id, every, finding }) => (every || id === row.id) && (crossed ? finding.about === "crossed" : finding.about !== "small"));
    showPart(found?.finding.part ?? plan.design.parts[0]?.id ?? "", first);
  };

  const source = useSource(table, (next) => {
    const moved = openTable(next);
    front.go(next.rows[0]?.id ?? 1, 0);
    front.setTyping(null);
    setSheet(0);
    return moved;
  }, doc.undo);
  const intake = useFiles({ onTable: source.open, parts, bringBack, undo: doc.undo });
  const showEarlier = () => {
    const [only] = earlier;
    if (earlier.length > 1) open({ kind: "earlier" });
    else if (only) void openEarlier(only);
  };
  const saveWork = async () => save(await packWork(whole()), fileName(plan.title, "labelflow"), { next: [] });
  const again = () => {
    startOver();
    parts.deselect();
    front.go(1, 0);
    setSheet(0);
    toast.info(t("The sample is back."), { id: "opened", action: { label: t("Undo"), onClick: doc.undo } });
  };

  // A column that is let go over words takes their place. Everywhere else it becomes a part of its own.
  const stage = useRef<StageHandle | null>(null);
  const wordsAt = (at: Spot) => {
    const under = partAt(plan.design, at.x, at.y, 0.5);
    return under?.kind === "text" || under?.kind === "code" ? under : undefined;
  };
  const carry = useCarry(
    stage,
    ({ tool, column }: Load, at) => {
      if (column === undefined) return parts.use(tool, at);
      const under = wordsAt(at);
      if (!under) return parts.put(tool, { column, at });
      act.design((now) => change(now, under.id, (part) => (part.kind === "text" || part.kind === "code" ? { ...part, text: field(column) } : part)));
      parts.select(new Set([under.id]));
    },
    ({ name, column }, at) => (column === undefined ? t(name) : at && wordsAt(at) ? t("Show {name} here", { name }) : name),
  );

  const rows = useRows({ plan, project, act, undo: doc.undo, front, parts, pull: carry.start, open });
  useClipboard({ parts, act, some, onLabel: () => setTab("label"), onTable: source.paste });
  useKeys({ view, able: nothing === undefined, plan, act, doc, parts, some, go, leaf, open, onOpen: intake.pick, onDownload: (thisSheet) => download(thisSheet ? sheetNow : undefined), onSaveWork: () => void saveWork(), onEarlier: earlier.length ? showEarlier : undefined });

  const download = (only?: number) => {
    sending.current = false;
    out.ask(only);
  };
  const send = (then: () => void) => {
    sending.current = true;
    return out.clear(then);
  };

  const bench: Bench = {
    project,
    plan,
    act,
    undo: doc.undo,
    design: parts.design,
    ready: parts.ready,
    selection: parts.selection,
    select: parts.select,
    values,
    checks,
    flaws,
    designs: designs.list,
    keepDesigns: designs.put,
    stocks: stocks.list,
    keepStocks: stocks.put,
    printers: printers.list,
    keepPrinters: printers.put,
    takePictures: parts.takePictures,
    open,
    go,
    showCell,
  };

  return (
    <BenchContext value={bench}>
      <h1 className="unseen">Editor</h1>
      {intake.field}
      {parts.field}
      <div
        className="bench"
        data-tab={tab}
        data-waiting={known ? undefined : ""}
        style={{ "--table": `${tall}px`, ...(known && { "--label-w": stock.w, "--label-h": stock.h }) } as React.CSSProperties}
      >
        <Toolbar title={plan.title} name={project.name} onName={(name) => act.settings({ name })} doc={doc} draft={draft} worth={doc.canUndo || draft.savedAt !== null} tab={tab} onTab={go}>
          <MoreMenu onOpen={intake.pick} onFile={() => void saveWork()} onEarlier={earlier.length ? showEarlier : undefined} onNew={again} sheets={sheets} onSheet={() => download(sheetNow)} busy={out.busy || nothing !== undefined} />
          <Export title={plan.title} busy={out.busy} meter={out.meter} waiting={out.waiting} nothing={nothing} sheets={sheets} onDownload={() => download()} onSheet={() => download(sheetNow)} onCancel={out.cancel} make={out.file} onSend={send} />
        </Toolbar>

        <Rail onAdd={(tool) => parts.use(tool)} carry={carry.start} />

        <section
          className="bench-stage"
          aria-label={view === "sheet" ? t("Sheet") : t("Label")}
          onDrop={(event) => {
            // Pictures land where they are let go. Everything else goes the usual way.
            const files = [...event.dataTransfer.files];
            const at = stage.current?.placeAt(event.clientX, event.clientY);
            if (view !== "label" || !at || !files.length || !files.every(isPictureFile)) return;
            event.preventDefault();
            void parts.putPictures(files, at);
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
              guides={plan.guides}
              sheet={sheetAt}
              sheets={sheets}
              zoom={zoom.sheet}
              onZoom={(by) => zoomTo((old) => old * by)}
              onScale={setScale}
              current={place.index}
              onUse={(spot) => {
                const used = stillFree(project.used.includes(spot) ? project.used.filter((one) => one !== spot) : [...project.used, spot], stock);
                act.settings({ used });
                if (!used.length && project.used.length > 1) toast.info(t("This sheet is used up, so the labels start on a new one."), { id: "used", action: { label: t("Undo"), onClick: doc.undo } });
              }}
              onShow={(index) => {
                front.show(index);
                go("label");
              }}
              onSheet={setSheet}
            />
          ) : (
            <>
              <Stage
                ready={parts.ready}
                labels={front.labels}
                index={place.rank}
                round={stock.round}
                waiting={!known}
                zoom={zoom.label}
                onZoom={(by) => zoomTo((old) => old * by)}
                onScale={setScale}
                leftwards={rtl()}
                selection={parts.selection}
                marked={marked}
                dimmed={place.row !== undefined && place.index < 0}
                onSelect={parts.select}
                onLive={parts.setLive}
                onChange={(next) => act.design(() => next)}
                onLeaf={leaf}
                onWrite={() => {
                  const area = document.querySelector<HTMLTextAreaElement>("[data-write]");
                  area?.focus();
                  area?.select();
                }}
                hold={stage}
              />
              <StageNote
                rows={table.rows.length > 0}
                listed={shown.length > 0}
                off={place.index < 0}
                blank={blank}
                onAddRow={() => rows.onAddRow()}
                onClearFilters={() => act.settings({ query: "", unique: false })}
                onSwitchOn={() => place.row && rows.onSwitch(place.row.id, false)}
              />
            </>
          )}
        </section>

        <div className="leaf-bar">
          <button type="button" className="leaf-size" translate="no" title={t("Choose the sheet")} onClick={() => go("sheet")}>
            {measure(stock.w, stock.h)}
          </button>
          {view === "sheet" ? <Leaf kind="sheet" at={sheets ? sheetAt : -1} count={sheets} onGo={setSheet} /> : <Leaf kind="label" at={place.index} count={jobs.length} onGo={front.show} />}
          <div className="leaf-end">
            <Verdict checks={checks} missing={missing} guesses={plan.guesses} count={jobs.length} left={plan.left} blank={blank} onShow={({ index, finding }) => showPart(finding.part, index)} onPart={(part) => showPart(part)} onRow={(row) => showCell(row, project.copiesFrom)} onSheet={() => go("sheet")} />
            <Zoom scale={scale} zoom={zoom[view]} onZoom={(next) => zoomTo(() => next)} />
          </div>
        </div>

        <section className="source" aria-label={t("Table data")}>
          <Divider value={tall} onChange={setTall} />
          <SourceBar
            table={table}
            shown={shown.length}
            printed={printed}
            order={plan.order}
            source={source.source}
            reading={source.reading}
            sample={project.table === null}
            onQuery={(query) => act.settings({ query }, "query")}
            onOrder={({ unique, sorted }) => act.settings({ ...(unique === undefined ? {} : { unique }), ...(sorted === false ? { sort: null } : {}) })}
            onOpen={intake.pick}
            onPaste={() => open({ kind: "paste" })}
            onSource={source.change}
            onAddRow={() => rows.onAddRow()}
            onAddColumn={rows.onAddColumn}
            onAll={() => act.table((now) => switchRows(now, new Set(now.rows.map((row) => row.id)), false))}
            onCsv={() => save(new Blob([toCsv(table)], { type: "text/csv" }), fileName(table.name.replace(/\.[a-z0-9]{2,5}$/i, "") || plan.title, "csv"), {})}
            onSample={again}
          />
          <Grid table={table} rows={shown} order={plan.order} copies={project.copiesFrom === null ? -1 : table.columns.indexOf(project.copiesFrom)} marks={checks.rows} focus={front.focus} typing={front.typing} {...rows} />
        </section>

        <aside className="inspector" aria-label={view === "sheet" ? t("Paper and copies") : parts.chosen.length === 1 ? t(nameOf(parts.chosen[0])) : t("Design")}>
          {view === "sheet" ? <SheetCards /> : <Inspector />}
        </aside>

        <Tabs tab={tab} onTab={go} />
      </div>
      {carry.shadow}
      {popup?.kind === "paste" && <PasteWindow onClose={close} onUse={source.paste} />}
      {popup?.kind === "rename" && <RenameWindow column={popup.column} onClose={close} />}
      {popup?.kind === "design" && <DesignWindow onClose={close} />}
      {popup?.kind === "sheet" && <OwnSheetWindow onClose={close} />}
      {popup?.kind === "printer" && <PrinterWindow onClose={close} />}
      {popup?.kind === "earlier" && (
        <EarlierWindow
          works={earlier}
          onClose={close}
          onForget={forgetEarlier}
          onOpen={(work) => {
            close();
            void openEarlier(work);
          }}
        />
      )}
      {popup?.kind === "trouble" && (
        <TroubleWindow
          trouble={popup.trouble}
          sends={popup.sends}
          onClose={close}
          onAnyway={() => {
            close();
            popup.then();
          }}
          onShow={() => {
            close();
            showTrouble(popup.trouble);
          }}
        />
      )}
    </BenchContext>
  );
}
