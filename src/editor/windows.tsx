"use client";
import { Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { plural, rtl, t } from "@/i18n";
import { toast } from "@/kit";
import { newId } from "@/label/design";
import { prepare } from "@/label/draw";
import { numberAt } from "@/label/fields";
import { packed } from "@/label/pictures";
import { hasHeader, most, parseText, widthOf } from "@/label/table";
import { Dialog } from "@/ui/dialog";
import { Check } from "@/ui/field";
import { LabelCanvas } from "@/ui/label-canvas";
import { useLocale } from "@/use-locale";
import { useBench } from "./bench";
import { type EarlierWork, mostEarlier } from "./earlier";
import { designOf, readProject, tableOf } from "./project";
import { putFirst, type SavedDesign } from "./shelf";
import type { Trouble } from "./use-export";

/** What to say when the browser refuses to keep something. */
export const notKept = () => toast.error(t("This browser does not let the page keep anything."), { id: "kept", description: t("Private windows often do that. Save your work as a file instead.") });

export function PasteWindow({ onClose, onUse }: { onClose: () => void; onUse: (text: string, header: boolean) => string | undefined }) {
  const [text, setText] = useState("");
  const [header, setHeader] = useState<boolean | null>(null);
  const [wrong, setWrong] = useState<string | undefined>();
  const cells = useMemo(() => parseText(text).filter((row) => row.some((cell) => cell.trim())), [text]);
  const named = header ?? hasHeader(cells);
  const rows = Math.max(0, cells.length - (named ? 1 : 0));
  const use = () => {
    const problem = onUse(text, named);
    if (problem) setWrong(problem);
    else onClose();
  };
  return (
    <Dialog
      title="Paste a table or CSV"
      onClose={onClose}
      foot={
        <button type="button" className="btn" disabled={!rows} onClick={use}>
          Use pasted data
        </button>
      }
    >
      <p>Copy the cells in Excel, Google Sheets or Numbers and paste them here. Text with commas or semicolons works too.</p>
      <div className="field">
        <label htmlFor="paste-cells" className="unseen">
          Table data
        </label>
        <textarea
          id="paste-cells"
          className="paste-cells"
          // biome-ignore lint/a11y/noAutofocus: the window has this one purpose
          autoFocus
          rows={9}
          wrap="off"
          spellCheck={false}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setWrong(undefined);
          }}
        />
      </div>
      <p className="says" data-bad={wrong || (cells.length && !rows) ? "" : undefined} role="status">
        <span translate="no">
          {wrong ??
            (rows
              ? `${plural(rows, "{count} row", "{count} rows")}, ${plural(widthOf(cells), "{count} column", "{count} columns")}`
              : cells.length
                ? t("This table has column names but no rows yet.")
                : t("Up to {count} rows at a time.", { count: most.rows }))}
        </span>
      </p>
      <Check label="The first row holds the column names" checked={named} onChange={setHeader} />
    </Dialog>
  );
}

export function RenameWindow({ column, onClose }: { column: number; onClose: () => void }) {
  const { plan, act } = useBench();
  const [name, setName] = useState(plan.table.columns[column] ?? "");
  return (
    <Dialog
      title="Rename the column"
      onClose={onClose}
      foot={
        <button type="submit" form="rename" className="btn" disabled={!name.trim()}>
          Rename
        </button>
      }
    >
      <form
        id="rename"
        className="field"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          act.renameColumn(column, name);
          onClose();
        }}
      >
        <label htmlFor="column-name">Name of the column</label>
        {/* biome-ignore lint/a11y/noAutofocus: the window has this one purpose */}
        <input id="column-name" autoFocus autoComplete="off" maxLength={80} value={name} onFocus={(event) => event.target.select()} onChange={(event) => setName(event.target.value)} />
      </form>
      <p>Texts and codes that use this column follow along.</p>
    </Dialog>
  );
}

export function DesignWindow({ onClose }: { onClose: () => void }) {
  const { plan, designs, keepDesigns } = useBench();
  const { design } = plan;
  const [name, setName] = useState(design.name || plan.title);
  const same = designs.find((one) => one.name.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase());
  const keep = async () => {
    const pictures = packed(design.parts.flatMap((part) => (part.kind === "picture" && part.from === undefined ? [part.picture] : [])));
    const saved: SavedDesign = { id: same?.id ?? newId(), name: name.trim(), design: { ...design, name: name.trim() }, pictures };
    onClose();
    if (await keepDesigns(putFirst(saved))) toast.success(t("Saved “{name}”", { name: saved.name }), { id: "kept", description: t("You find it under Designs, on this device.") });
    else notKept();
  };
  return (
    <Dialog
      title="Save this design"
      onClose={onClose}
      foot={
        <button type="submit" form="keep-design" className="btn" disabled={!name.trim()}>
          <span>{same ? "Replace the saved design" : "Save the design"}</span>
        </button>
      }
    >
      <form
        id="keep-design"
        className="field"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) void keep();
        }}
      >
        <label htmlFor="design-name">Name of the design</label>
        {/* biome-ignore lint/a11y/noAutofocus: the window has this one purpose */}
        <input id="design-name" autoFocus autoComplete="off" maxLength={60} value={name} onFocus={(event) => event.target.select()} onChange={(event) => setName(event.target.value)} />
      </form>
      <p>{same ? "A design with this name is already there." : "It keeps its parts, its pictures and the names of its columns. With another table it looks for columns that fit."}</p>
    </Dialog>
  );
}

/** The first label of a piece of work, because several can have one name. Its pictures are left out: their names may mean others in the work that is open. */
function Miniature({ project: data }: Pick<EarlierWork, "project">) {
  const drawn = useMemo(() => {
    const project = readProject(data);
    if (!project) return undefined;
    const [design, table] = [designOf(project), tableOf(project)];
    const ready = prepare({ ...design, parts: design.parts.filter(({ kind }) => kind !== "picture") }, table.columns);
    return { ready, cells: table.rows[0]?.cells ?? [], number: numberAt(project.numbering, 0) };
  }, [data]);
  if (!drawn) return null;
  const { w, h } = drawn.ready.design;
  const scale = Math.min(76 / w, 48 / h);
  return (
    <span className="tile-ground">
      <span className="tile-label" style={{ width: w * scale, height: h * scale }}>
        <LabelCanvas {...drawn} scale={scale} leftwards={rtl()} />
      </span>
    </span>
  );
}

/** The pieces of work that made room for others. */
export function EarlierWindow({ works, onClose, onOpen, onForget }: { works: readonly EarlierWork[]; onClose: () => void; onOpen: (work: EarlierWork) => void; onForget: (work: EarlierWork) => void }) {
  const day = new Intl.DateTimeFormat(useLocale(), { dateStyle: "medium", timeStyle: "short" });
  return (
    <Dialog title="Your earlier work" onClose={onClose}>
      <p translate="no">{t("When other work takes its place, it is kept here. The latest {count} stay.", { count: mostEarlier })}</p>
      {!works.length && <p>There is no earlier work in this browser.</p>}
      <ul className="works">
        {works.map((work) => (
          <li key={work.id}>
            <button type="button" onClick={() => onOpen(work)}>
              <Miniature project={work.project} />
              <span>
                <strong data-user-content="">{work.name || t("Your table")}</strong>
                <small translate="no">
                  {plural(work.rows, "{count} row", "{count} rows")}
                  {work.at > 0 && ` · ${day.format(work.at)}`}
                </small>
              </span>
            </button>
            <button type="button" className="icon-button" aria-label={t("Delete “{name}”", { name: work.name })} title={t("Delete “{name}”", { name: work.name })} onClick={() => onForget(work)}>
              <Trash2 size={18} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

/** What will be wrong on the paper, before anything is printed. */
export function TroubleWindow({ trouble, sends, onClose, onShow, onAnyway }: { trouble: Trouble; /** The file goes to another app instead of being saved. */ sends: boolean; onClose: () => void; onShow: () => void; onAnyway: () => void }) {
  return (
    <Dialog
      title="Before you print"
      onClose={onClose}
      foot={
        <>
          <button type="button" className="btn second" onClick={onAnyway}>
            {sends ? <span>Send anyway</span> : <span>Download anyway</span>}
          </button>
          <button type="button" className="btn" onClick={onShow}>
            Show the first one
          </button>
        </>
      }
    >
      <ul className="troubles" translate="no">
        {trouble.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </Dialog>
  );
}
