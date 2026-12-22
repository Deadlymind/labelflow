"use client";
import { Grid2x2, Table2, Tag } from "lucide-react";
import { t } from "@/i18n";
import type { Tab } from "./bench";

const tabs = [
  { id: "label", name: "Label", icon: Tag },
  { id: "table", name: "Table", icon: Table2 },
  { id: "sheet", name: "Sheet", icon: Grid2x2 },
] as const;

/** On a phone, label, table and sheet take turns. */
export function Tabs({ tab, onTab }: { tab: Tab; onTab: (tab: Tab) => void }) {
  return (
    <nav className="tabs" aria-label={t("Parts of the editor")}>
      {tabs.map(({ id, name, icon: Icon }) => (
        <button key={id} type="button" aria-pressed={tab === id} onClick={() => onTab(id)}>
          <Icon size={22} aria-hidden="true" />
          <span>{name}</span>
        </button>
      ))}
    </nav>
  );
}
