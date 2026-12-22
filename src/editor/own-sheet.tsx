"use client";
import { useState } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { newId } from "@/label/design";
import { divided, papers, problemsOf, round, type Stock } from "@/label/stock";
import { Dialog } from "@/ui/dialog";
import { Choice, NumberField, Pick } from "@/ui/field";
import { explain, measure } from "@/ui/words";
import { useBench } from "./bench";
import { SheetDrawing, type Span } from "./drawing";
import { notKept } from "./windows";

type Kind = "sheet" | "plain" | "roll";
type Form = { kind: Kind; name: string; pageW: number; pageH: number; cols: number; rows: number; w: number; h: number; left: number; top: number; gapX: number; gapY: number; round: number; margin: number; gap: number };
type Measure = keyof Omit<Form, "kind" | "name">;

const sizes: readonly { id: string; name: string; w: number; h: number }[] = [
  { id: "a4", name: "A4", ...papers.a4 },
  { id: "a4-l", name: "A4, landscape", w: papers.a4.h, h: papers.a4.w },
  { id: "letter", name: "US Letter", ...papers.letter },
  { id: "letter-l", name: "US Letter, landscape", w: papers.letter.h, h: papers.letter.w },
  { id: "a5", name: "A5", w: 148, h: 210 },
];

/** Starts with the sheet in use, because most own sheets are almost like another one. */
function formOf(stock: Stock): Form {
  const { page, cols, rows, w, h, left, top, across, down } = stock;
  const roll = stock.kind === "roll";
  const [gapX, gapY] = [cols > 1 ? round(across - w) : 2.5, rows > 1 ? round(down - h) : 0];
  return {
    kind: roll ? "roll" : stock.plain ? "plain" : "sheet",
    name: stock.name ?? "",
    pageW: roll ? papers.a4.w : page.w,
    pageH: roll ? papers.a4.h : page.h,
    cols: roll ? 2 : cols,
    rows: roll ? 4 : rows,
    w: round(w),
    h: round(h),
    left: round(left),
    top: round(top),
    gapX: roll ? 2.5 : gapX,
    gapY: roll ? 0 : gapY,
    round: stock.round,
    margin: stock.plain ? round(left) : 10,
    gap: stock.plain ? gapX : 4,
  };
}

export function stockFrom(form: Form, id: string): Stock {
  const page = { w: form.pageW, h: form.pageH };
  const name = form.name.trim() || t("My sheet");
  if (form.kind === "roll") return { id, name, kind: "roll", page: { w: form.w, h: form.h }, cols: 1, rows: 1, w: form.w, h: form.h, round: form.round, left: 0, top: 0, across: form.w, down: form.h };
  if (form.kind === "plain") return { ...divided(id, page, form.cols, form.rows, form.margin, form.gap), name };
  const { cols, rows, w, h, left, top, round: corner } = form;
  return { id, name, kind: "sheet", page, cols, rows, w, h, round: corner, left, top, across: w + form.gapX, down: h + form.gapY };
}

/** The line in the drawing for a measure. */
function spanOf(key: Measure | null, stock: Stock): Span | undefined {
  const { page, left, top, w, h, across, down, cols, rows } = stock;
  const [midX, midY] = [left + w / 2, top + h / 2];
  if (key === "pageW") return { from: [0, page.h / 2], to: [page.w, page.h / 2] };
  if (key === "pageH") return { from: [page.w / 2, 0], to: [page.w / 2, page.h] };
  if (key === "w") return { from: [left, midY], to: [left + w, midY] };
  if (key === "h") return { from: [midX, top], to: [midX, top + h] };
  if (key === "left" || key === "margin") return { from: [0, midY], to: [left, midY] };
  if (key === "top") return { from: [midX, 0], to: [midX, top] };
  if ((key === "gapX" || key === "gap") && cols > 1) return { from: [left + w, midY], to: [left + across, midY] };
  if (key === "gapY" && rows > 1) return { from: [midX, top + h], to: [midX, top + down] };
  return undefined;
}

export function OwnSheetWindow({ onClose }: { onClose: () => void }) {
  const { project, stocks, keepStocks, act } = useBench();
  const old = stocks.find((one) => one.id === project.stock.id);
  const [form, setForm] = useState(() => formOf(project.stock));
  const [lit, setLit] = useState<Measure | null>(null);
  const [id] = useState(() => old?.id ?? `own-${newId()}`);
  const stock = stockFrom(form, id);
  const problems = problemsOf(stock);
  const change = (patch: Partial<Form>) => setForm({ ...form, ...patch });
  const paper = sizes.find((one) => Math.abs(one.w - form.pageW) < 0.05 && Math.abs(one.h - form.pageH) < 0.05)?.id ?? "own";
  const [ownPaper, setOwnPaper] = useState(paper === "own");

  const number = (key: Measure, label: string, min = 0, max = 1200) => <NumberField key={key} label={label} unit="mm" step={0.5} digits={2} min={min} max={max} value={form[key]} onFocus={() => setLit(key)} onChange={(value) => setForm({ ...form, [key]: value })} />;
  const count = (key: "cols" | "rows", label: string) => <NumberField key={key} label={label} digits={0} min={1} max={60} value={form[key]} onFocus={() => setLit(key)} onChange={(value) => setForm({ ...form, [key]: value })} />;
  const row = lit === "cols" ? Array.from({ length: stock.cols }, (_, place) => place) : lit === "rows" ? Array.from({ length: stock.rows }, (_, place) => place * stock.cols) : [];

  const keep = async () => {
    onClose();
    act.stock(stock);
    if (await keepStocks([stock, ...stocks.filter((one) => one.id !== id)])) toast.success(t("Saved “{name}”", { name: stock.name ?? "" }), { id: "kept", description: t("You find it under Label stock, on this device.") });
    else notKept();
  };
  return (
    <Dialog
      title={old ? "Change your sheet" : "Your own sheet"}
      className="wide"
      onClose={onClose}
      foot={
        <>
          {problems[0] && (
            <p className="says" data-bad="" role="alert" translate="no">
              {explain(problems[0])}
            </p>
          )}
          <button type="button" className="btn" disabled={problems.length > 0} onClick={() => void keep()}>
            Use this sheet
          </button>
        </>
      }
    >
      <div className="own-sheet">
        <div className="own-drawing">
          <SheetDrawing stock={problems.length && !(stock.w > 0 && stock.h > 0 && stock.cols * stock.rows <= 400) ? project.stock : stock} span={spanOf(lit, stock)} lit={new Set(row)} />
          <p translate="no">{measure(stock.w, stock.h)}</p>
        </div>
        <div className="own-fields">
          <Choice<Kind>
            legend="What do you print on?"
            value={form.kind}
            onChange={(kind) => change({ kind })}
            options={[
              { value: "sheet", label: "Label sheet" },
              { value: "plain", label: "Plain paper" },
              { value: "roll", label: "Roll" },
            ]}
          />
          <div className="field">
            <label htmlFor="sheet-name">Name</label>
            <input id="sheet-name" autoComplete="off" maxLength={60} placeholder={t("My sheet")} value={form.name} onChange={(event) => change({ name: event.target.value })} />
          </div>
          {form.kind !== "roll" && (
            <Pick
              label="Paper"
              value={ownPaper ? "own" : paper}
              onChange={(next) => {
                const size = sizes.find((one) => one.id === next);
                setOwnPaper(!size);
                if (size) change({ pageW: size.w, pageH: size.h });
              }}
            >
              {sizes.map((size) => (
                <option key={size.id} value={size.id}>
                  {`${t(size.name)}, ${measure(size.w, size.h)}`}
                </option>
              ))}
              <option value="own">{t("Another size")}</option>
            </Pick>
          )}
          <div className="own-numbers">
            {form.kind !== "roll" && ownPaper && [number("pageW", "Paper width", 5), number("pageH", "Paper height", 5)]}
            {form.kind !== "roll" && [count("cols", "Labels side by side"), count("rows", "Labels below each other")]}
            {form.kind !== "plain" && [number("w", "Label width", 5), number("h", "Label height", 5)]}
            {form.kind === "sheet" && [number("left", "Left edge to first label"), number("top", "Upper edge to first label"), number("gapX", "Gap side to side"), number("gapY", "Gap below")]}
            {form.kind === "plain" && [number("margin", "Margin around", 0, 100), number("gap", "Gap between", 0, 100)]}
            {form.kind !== "plain" && number("round", "Round corners", 0, 100)}
          </div>
          {form.kind === "sheet" && (
            <button
              type="button"
              className="text-button"
              onClick={() => change({ left: Math.max(0, round((form.pageW - form.cols * form.w - (form.cols - 1) * form.gapX) / 2)), top: Math.max(0, round((form.pageH - form.rows * form.h - (form.rows - 1) * form.gapY) / 2)) })}
            >
              Centre the labels on the paper
            </button>
          )}
          <p className="hint">Inches work too: type 2.5 in and it becomes 63.5 mm.</p>
        </div>
      </div>
    </Dialog>
  );
}
