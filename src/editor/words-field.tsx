"use client";
import { Plus } from "lucide-react";
import { useId, useRef } from "react";
import { t } from "@/i18n";
import { field, numberField } from "@/label/fields";
import { useBench } from "./bench";

/** A text that can hold columns. The buttons below put a column where the cursor stands. */
export function WordsField({ label, value, onChange, rows = 2 }: { label: string; value: string; onChange: (text: string) => void; rows?: number }) {
  const { plan } = useBench();
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const insert = (words: string) => {
    const box = area.current;
    if (!box) return;
    const from = document.activeElement === box ? box.selectionStart : value.length;
    const to = document.activeElement === box ? box.selectionEnd : value.length;
    onChange(value.slice(0, from) + words + value.slice(to));
    box.focus();
    requestAnimationFrame(() => box.setSelectionRange(from + words.length, from + words.length));
  };
  return (
    <div className="words">
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <textarea ref={area} id={id} data-write="" rows={Math.min(6, Math.max(rows, value.split("\n").length))} value={value} spellCheck={false} onChange={(event) => onChange(event.target.value)} />
      </div>
      <fieldset className="chips">
        <legend className="unseen">Put a column into the text</legend>
        {plan.table.columns.map((name) => (
          <button key={name} type="button" className="chip" data-user-content="" onMouseDown={(event) => event.preventDefault()} onClick={() => insert(field(name))}>
            <Plus size={14} aria-hidden="true" />
            {name}
          </button>
        ))}
        <button type="button" className="chip" onMouseDown={(event) => event.preventDefault()} onClick={() => insert(field(numberField))}>
          <Plus size={14} aria-hidden="true" />
          <span>{t("Running number")}</span>
        </button>
      </fieldset>
    </div>
  );
}
