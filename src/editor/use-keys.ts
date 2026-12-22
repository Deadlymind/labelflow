"use client";
// Everything the editor can do from the keyboard and from the list of commands.
import { rtl } from "@/i18n";
import { type Command, type History, useCommands } from "@/kit";
import { remove, restack } from "@/label/design";
import type { Popup, Tab } from "./bench";
import type { Plan, Project } from "./project";
import type { Parts } from "./use-parts";
import type { Actions } from "./use-project";

type Wish = {
  view: "label" | "sheet";
  /** There is something to print. */
  able: boolean;
  plan: Plan;
  act: Actions;
  doc: History<Project>;
  parts: Parts;
  /** There are chosen parts in sight. */
  some: boolean;
  go: (tab: Tab) => void;
  leaf: (by: number) => void;
  open: (popup: Popup) => void;
  onOpen: () => void;
  onDownload: (thisSheet?: boolean) => void;
  onSaveWork: () => void;
  onEarlier?: () => void;
};

const steps = [
  ["left", -1, 0],
  ["right", 1, 0],
  ["up", 0, -1],
  ["down", 0, 1],
] as const;
const chosen = "With a part chosen";
/** The list of keys names it all the time, or nobody would find out that it exists. It runs only when there is something to do. */
const listed = (command: Command, able: boolean) => (able ? command : { ...command, id: `${command.id}-key`, run: undefined });

export function useKeys({ view, able, plan, act, doc, parts, some, go, leaf, open, onOpen, onDownload, onSaveWork, onEarlier }: Wish): void {
  const { selection } = parts;
  const sheet = view === "sheet";
  const filled = plan.design.parts.length > 0;
  const [on, back] = rtl() ? (["left", "right"] as const) : (["right", "left"] as const);
  const forParts: Command[] = [
    { id: "duplicate", title: "Duplicate", group: chosen, keys: "mod+d", whileWriting: false, run: parts.copy },
    { id: "delete", title: "Delete", group: chosen, keys: ["delete", "backspace"], run: () => act.design((now) => remove(now, selection)) },
    { id: "front", title: "Bring to the front", group: chosen, keys: "mod+]", run: () => act.design((now) => restack(now, selection, "front")) },
    { id: "back", title: "Send to the back", group: chosen, keys: "mod+[", run: () => act.design((now) => restack(now, selection, "back")) },
    { id: "deselect", title: "Choose nothing", group: chosen, keys: "escape", run: parts.deselect, onlyKeys: true },
  ];
  useCommands([
    { id: "export", title: "Download PDF", group: "File", keys: "mod+s", run: () => onDownload(), when: able, also: "print export" },
    { id: "export-sheet", title: "Download this sheet", group: "File", run: () => onDownload(true), when: able && plan.sheets > 1 },
    { id: "open", title: "Open data file", group: "File", keys: "mod+o", run: onOpen, also: "csv excel xlsx import table" },
    { id: "paste-table", title: "Paste a table", group: "File", run: () => open({ kind: "paste" }) },
    { id: "work-file", title: "Save the work as a file", group: "File", run: onSaveWork, also: "backup project" },
    { id: "earlier", title: "Open your earlier work", group: "File", run: () => onEarlier?.(), when: onEarlier !== undefined },
    listed({ id: "undo", title: "Undo", group: "Edit", keys: "mod+z", run: doc.undo }, doc.canUndo),
    listed({ id: "redo", title: "Redo", group: "Edit", keys: ["mod+shift+z", "mod+y"], run: doc.redo }, doc.canRedo),
    { id: "all", title: "Choose every part", group: "Edit", keys: "mod+a", whileWriting: false, run: () => parts.select(new Set(plan.design.parts.map((part) => part.id))), when: !sheet && filled },
    ...forParts.map((command) => listed(command, some)),
    { id: "nudge", title: "Move the part", group: chosen, keys: "← → ↑ ↓" },
    { id: "nudge-far", title: "Move the part further", group: chosen, keys: "shift+← → ↑ ↓" },
    ...steps.flatMap(([key, x, y]) => [
      { id: `nudge-${key}`, title: "", keys: key, run: () => parts.nudge(x * 0.5, y * 0.5), when: some, onlyKeys: true },
      { id: `nudge-far-${key}`, title: "", keys: `shift+${key}`, run: () => parts.nudge(x * 5, y * 5), when: some, onlyKeys: true },
    ]),
    { id: "next", title: sheet ? "Next sheet" : "Next label", group: "View", keys: on, run: () => leaf(1), when: !some },
    { id: "previous", title: sheet ? "Previous sheet" : "Previous label", group: "View", keys: back, run: () => leaf(-1), when: !some },
    { id: "view", title: sheet ? "Show the label" : "Show the sheet", group: "View", run: () => go(sheet ? "label" : "sheet") },
    { id: "sheet-own", title: "Describe your own sheet", group: "Paper", run: () => open({ kind: "sheet" }) },
    { id: "printer", title: "Match your printer", group: "Paper", run: () => open({ kind: "printer" }), also: "calibrate offset test sheet" },
    { id: "keep-design", title: "Save this design", group: "Edit", run: () => open({ kind: "design" }), when: filled },
  ]);
}
