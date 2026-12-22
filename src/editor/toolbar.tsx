"use client";
import { ChevronDown, Download, Ellipsis, FileDown, FolderOpen, History, Redo2, RotateCcw, Undo2, X } from "lucide-react";
import { useState } from "react";
import { t } from "@/i18n";
import { type Draft, fileName, type History as Steps, SendMenu } from "@/kit";
import { Menu, MenuItem } from "@/ui/menu";
import type { Tab } from "./bench";
import type { Project } from "./project";
import type { Progress } from "./use-export";

type Props = {
  title: string;
  name: string;
  onName: (name: string) => void;
  doc: Steps<Project>;
  draft: Draft;
  /** Something was changed, so there is something to keep. */
  worth: boolean;
  tab: Tab;
  onTab: (tab: Tab) => void;
};

export function Toolbar({ title, name, onName, doc, draft, worth, tab, onTab, children }: Props & { children: React.ReactNode }) {
  return (
    <div className="bar">
      <PdfName title={title} name={name} onName={onName} />
      <div className="bar-group">
        <button type="button" className="icon-button" aria-label={t("Undo")} title={t("Undo")} disabled={!doc.canUndo} onClick={doc.undo}>
          <Undo2 className="flip" size={21} aria-hidden="true" />
        </button>
        <button type="button" className="icon-button" aria-label={t("Redo")} title={t("Redo")} disabled={!doc.canRedo} onClick={doc.redo}>
          <Redo2 className="flip" size={21} aria-hidden="true" />
        </button>
      </div>
      <p className="bar-kept" role="status">
        {draft.refused ? "Not kept in this browser" : draft.savedAt && worth ? "Kept on this device" : ""}
      </p>
      <fieldset className="views">
        <legend className="unseen">What the middle shows</legend>
        <button type="button" aria-pressed={tab !== "sheet"} onClick={() => onTab("label")}>
          Label
        </button>
        <button type="button" aria-pressed={tab === "sheet"} onClick={() => onTab("sheet")}>
          Sheet
        </button>
      </fieldset>
      {children}
    </div>
  );
}

/** The name of the PDF, written where a print shop would write it on the job. */
function PdfName({ title, name, onName }: { title: string; name: string; onName: (name: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <div className="pdf-name">
      <input
        aria-label={t("Name of the PDF")}
        title={t("Name of the PDF")}
        dir="auto"
        autoComplete="off"
        spellCheck={false}
        maxLength={120}
        value={typed ?? title}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setTyped(event.target.value)}
        onBlur={() => {
          // An empty name goes back to the name of the table.
          if (typed !== null && typed.trim() !== title) onName(typed.trim());
          setTyped(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          // While a name is being typed, undo belongs to the field.
          if (typed !== null && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") event.stopPropagation();
          if (event.key !== "Escape") return;
          event.stopPropagation();
          setTyped(null);
        }}
      />
      <span aria-hidden="true">{typed ?? (name || title)}</span>
    </div>
  );
}

type MoreProps = { onOpen: () => void; onFile: () => void; /** Only while there is some. */ onEarlier?: () => void; onNew: () => void; sheets: number; onSheet: () => void; busy: boolean };
export function MoreMenu({ onOpen, onFile, onEarlier, onNew, sheets, onSheet, busy }: MoreProps) {
  return (
    <Menu className="icon-button bar-more" side="end" name={t("More")} button={<Ellipsis size={22} aria-hidden="true" />}>
      {sheets > 1 && (
        <MenuItem icon={<Download size={18} />} disabled={busy} onClick={onSheet}>
          Download this sheet
        </MenuItem>
      )}
      <MenuItem icon={<FolderOpen size={18} />} onClick={onOpen}>
        Open a table or saved work
      </MenuItem>
      <MenuItem icon={<FileDown size={18} />} onClick={onFile}>
        Save the work as a file
      </MenuItem>
      {onEarlier && (
        <MenuItem icon={<History size={18} />} onClick={onEarlier}>
          Open your earlier work
        </MenuItem>
      )}
      <hr />
      <MenuItem icon={<RotateCcw size={18} />} onClick={onNew}>
        Start again with the sample
      </MenuItem>
    </Menu>
  );
}

type ExportProps = {
  title: string;
  progress: Progress | null;
  waiting: boolean;
  /** Why there is nothing to download, if so. */
  nothing: boolean;
  sheets: number;
  onDownload: () => void;
  onSheet: () => void;
  onCancel: () => void;
  make: () => Promise<File>;
};

/** The red button. It stays where it is, and says how far it is while it works. */
export function Export({ title, progress, waiting, nothing, sheets, onDownload, onSheet, onCancel, make }: ExportProps) {
  if (progress || waiting) {
    const { done, all } = progress ?? { done: 0, all: 0 };
    return (
      <div className="press-busy">
        <span className="press-fill" style={{ transform: `scaleX(${all ? done / all : 0})` }} />
        <p role="status" translate="no">
          {waiting ? t("Checking the labels…") : all ? t("{done} of {all} labels", { done, all }) : t("Preparing…")}
        </p>
        <button type="button" aria-label={t("Cancel export")} title={t("Cancel export")} onClick={onCancel}>
          <X size={20} strokeWidth={2.5} aria-hidden="true" />
        </button>
      </div>
    );
  }
  return (
    <div className="press-group">
      <SendMenu like={{ name: fileName(title, "pdf"), type: "application/pdf" }} make={async () => [await make()]} className="btn small second bar-send" disabled={nothing} />
      <div className="press-button">
        <button type="button" className="press-main" disabled={nothing} title={nothing ? t("There is no label to print. Switch on at least one row.") : undefined} onClick={onDownload}>
          <Download size={20} strokeWidth={2.25} aria-hidden="true" />
          <span>Download PDF</span>
        </button>
        {sheets > 1 && (
          <Menu className="press-more" side="end" name={t("Other downloads")} disabled={nothing} button={<ChevronDown size={20} strokeWidth={2.5} aria-hidden="true" />}>
            <MenuItem icon={<Download size={18} />} onClick={onSheet}>
              Download this sheet
            </MenuItem>
          </Menu>
        )}
      </div>
    </div>
  );
}
