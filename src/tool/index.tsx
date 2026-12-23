"use client";
import { useEffect, useMemo, useState, useRef, Fragment } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import {
  defaults,
  pageCanvas,
  printSettings,
  sampleData,
  type Settings,
} from "./print";
import { Work, describe, save, UploadFile, Save, Tabs, Field } from "./ui";
import {
  sheet,
  sizes,
  SheetError,
  layout,
  printRows,
  searchFilter,
  sourceOrder,
  type Style,
  type Stock,
} from "./labels";
import type { WorkBook } from "xlsx";

function sheetCount(page: number, total: number) {
  return t("Sheet {page} / {total}", { page, total });
}

export default function LabelFlow() {
  const lang = useLocale();
  const [imported, set] = useState<ReturnType<typeof sheet>>(),
    [textSource, setTextSource] = useState(false),
    [order, setOrder] = useState(sourceOrder),
    [zoomed, zoom] = useState(false),
    [loading, setLoading] = useState(false),
    [config, change] = useState<Settings>(defaults),
    [selectedPage, turn] = useState(0),
    [error, tell] = useState(""),
    [busy, progress] = useState<{ page: number; total: number } | null>(null),
    [paste, write] = useState(""),
    [book, remember] = useState<WorkBook>(),
    [tab, select] = useState("");
  const ref = useRef<HTMLCanvasElement>(null);
  const revision = useRef(0);
  const cancelled = useRef(false);
  const records = useMemo(() => imported ?? sampleData(lang), [imported, lang]),
    headers = records.headers.map((value, i) =>
      records.generated[i] ? t("Column {number}", { number: i + 1 }) : value,
    ),
    rows = useMemo(
      () => printRows(records.rows, order, lang),
      [records, order, lang],
    ),
    s = useMemo(() => printSettings(config, lang), [config, lang]),
    m = layout(s.kind, s.letter, s.margin, s.gap, s.format),
    fixed = s.kind === "Labels" && s.format !== "free",
    pages = Math.max(
      1,
      Math.ceil((rows.length * s.copies + s.offset) / m.count),
    ),
    page = Math.min(selectedPage, pages - 1),
    missingColumn = s.slots.some(
      (v, i) =>
        v === -2 &&
        Array.from(s.patterns[i].matchAll(/\{(\d+)\}/g)).some(
          ([, code]) => Number(code) < 1 || Number(code) > headers.length,
        ),
    ),
    disabled = !!busy || loading || !rows.length || missingColumn;
  const size = new Intl.NumberFormat(lang, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const filter = (patch: Partial<typeof order>) => {
    turn(0);
    setOrder({ ...order, ...patch });
  };
  const search = (query: string) =>
    filter(searchFilter(query, lang, imported ? undefined : records.rows));
  const edit = (patch: Partial<Settings>) => {
    turn(0);
    change((old) => ({ ...old, ...patch }));
  };
  useEffect(() => {
    let active = true;
    function paint() {
      if (active && ref.current) pageCanvas(ref.current, rows, s, page, 5);
    }
    paint();
    document.fonts.ready.then(paint);
    return () => {
      active = false;
    };
  }, [rows, s, page]);
  async function read(b: WorkBook, name: string, version: number, csv = false) {
    const XLSX = await import("xlsx"),
      ws = b.Sheets[name];
    if (version !== revision.current) return;
    if (!ws?.["!ref"]) throw new SheetError("The sheet is empty.");
    const r = XLSX.utils.decode_range(ws["!ref"]);
    if (r.e.r - r.s.r > 500 || r.e.c - r.s.c >= 80)
      throw new SheetError(
        "Choose a worksheet with a header row, up to 500 data rows and no more than 80 columns.",
      );
    const data = sheet(
      XLSX.utils
        .sheet_to_json<string[]>(ws, {
          header: 1,
          defval: "",
          blankrows: false,
          raw: false,
          skipHidden: true,
        })
        .map((row) =>
          row
            .filter((_, i) => !ws["!cols"]?.[i + r.s.c]?.hidden)
            .map((cell) => String(cell ?? "")),
        ),
    );
    set(data);
    setTextSource(csv);
    setOrder(sourceOrder);
    edit({
      slots: [0, 1, 2].map((i) => (i < data.headers.length ? i : -1)),
      patterns: data.headers.length > 1 ? defaults.patterns : ["{1}", "", ""],
      copies: 1,
    });
    remember(b);
    select(name);
    tell("");
  }
  async function open(file?: File) {
    const version = ++revision.current;
    setLoading(true);
    try {
      if (file && !/\.(csv|tsv|txt|xlsx?|ods)$/i.test(file.name))
        throw new SheetError("Choose a CSV, TSV, text, Excel or ODS file.");
      if (file && file.size > 8000000)
        throw new SheetError("Choose a file no larger than 8 MB.");
      const XLSX = await import("xlsx"),
        csv = !file || /\.(csv|tsv|txt)$/i.test(file.name);
      const data = file
        ? csv
          ? await file.text()
          : await file.arrayBuffer()
        : paste;
      if (version !== revision.current) return;
      if (
        typeof data === "string" &&
        (data.includes("\0") || data.includes("\uFFFD"))
      )
        throw new SheetError("Use a UTF-8 text file.");
      const b = XLSX.read(data, {
        type: csv ? "string" : "array",
        raw: true,
        cellFormula: false,
        cellHTML: false,
        cellStyles: true,
      });
      const names = b.SheetNames.filter(
        (_, i) => !b.Workbook?.Sheets?.[i]?.Hidden,
      );
      if (!names.length) throw new SheetError("No worksheets are visible.");
      // Keep the current workbook and its selection together until a sheet
      // has been read successfully. Ignore blank cover sheets.
      const first = names.find((n) => {
        const ref = b.Sheets[n]?.["!ref"];
        if (!ref) return false;
        const { s, e } = XLSX.utils.decode_range(ref);
        return e.r > s.r && e.r - s.r <= 500 && e.c - s.c < 80;
      });
      await read(b, first ?? names[0], version, csv);
    } catch (e) {
      if (version === revision.current) tell(describe(e));
    } finally {
      if (version === revision.current) setLoading(false);
    }
  }
  async function pdf(proof = false) {
    if (disabled) return;
    cancelled.current = false;
    const total = proof ? 1 : pages;
    try {
      progress({ page: 0, total });
      const kind = t(s.kind);
      const suffix = proof
        ? "-" + t("Sheet").toLocaleLowerCase(lang) + "-" + (page + 1)
        : "";
      const slug = kind.toLocaleLowerCase(lang).replace(/\s+/g, "-");
      const filename = "labelflow-" + slug + suffix + ".pdf";
      const title =
        "LabelFlow — " + kind + (proof ? " · " + sheetCount(page + 1, pages) : "");
      await document.fonts.ready;
      const { PDFDocument } = await import("pdf-lib"),
        doc = await PDFDocument.create(),
        k = 72 / 25.4,
        canvas = document.createElement("canvas");
      doc.setLanguage(lang);
      doc.setTitle(title);
      doc.setCreator("LabelFlow");
      for (let i = 0; i < total; i++) {
        if (cancelled.current) return;
        progress({ page: i + 1, total });
        pageCanvas(canvas, rows, s, proof ? page : i, total > 60 ? 5 : 8);
        const jpg = await doc.embedJpg(canvas.toDataURL("image/jpeg", 0.96));
        const pdfPage = doc.addPage([m.width * k, m.height * k]);
        pdfPage.drawImage(jpg, {
          width: pdfPage.getWidth(),
          height: pdfPage.getHeight(),
        });
        await new Promise((r) => setTimeout(r, 0));
      }
      if (cancelled.current) return;
      const bytes = await doc.save();
      if (cancelled.current) return;
      save(bytes, filename, "application/pdf");
    } catch {
      tell("Unable to create the PDF. Try exporting fewer records.");
    } finally {
      progress(null);
    }
  }
  return (
    <Work
      title="Print studio"
      subtitle="One design for every row in your spreadsheet."
      actions={
        <>
          <UploadFile
            label="Open data file"
            accept=".csv,.tsv,.txt,.xlsx,.xls,.ods"
            onFile={open}
          />
          {busy && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                cancelled.current = true;
              }}
            >
              Cancel export
            </button>
          )}
          <Save disabled={disabled} onClick={() => pdf()}>
            <span translate="no">
              {!busy
                ? t("Download PDF")
                : busy.page
                  ? sheetCount(busy.page, busy.total)
                  : t("Preparing…")}
            </span>
          </Save>
        </>
      }
      reset={() => {
        ++revision.current;
        cancelled.current = true;
        setLoading(false);
        zoom(false);
        setOrder(sourceOrder);
        set(undefined);
        setTextSource(false);
        turn(0);
        change(defaults);
        tell("");
        write("");
        remember(undefined);
      }}
      error={error && t(error)}
      onFile={open}
    >
      <div className="bench-grid">
        <section className="panel stack">
          <div className="row bench-space">
            <Tabs
              items={Object.keys(sizes)}
              choose={(v) => edit({ kind: v as Style, offset: 0, copies: 1 })}
              active={s.kind}
            />
            <div className="row">
              <button
                type="button"
                className="btn"
                disabled={!page}
                aria-label="Previous sheet"
                onClick={() => turn(page - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <span className="sheet-count" translate="no">
                {sheetCount(page + 1, pages)}
              </span>
              <button
                type="button"
                className="btn"
                disabled={page >= pages - 1}
                aria-label="Next sheet"
                onClick={() => turn(page + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
          <section
            className={zoomed ? "bench-stage zoomed" : "bench-stage"}
            tabIndex={zoomed ? 0 : undefined}
            aria-label="Sheet preview"
          >
            <canvas ref={ref} aria-label={t("Print preview")} translate="no" />
          </section>
          <div className="row bench-space">
            <strong aria-live="polite" translate="no">
              {plural(rows.length, "{count} record", "{count} records")}
              {" · "}
              {t("{count} per page", { count: m.count })}
            </strong>
            <code translate="no" dir="ltr">
              {size.format(m.cellW)} × {size.format(m.cellH)} {t("mm")}
            </code>
            <div className="row">
              <button
                type="button"
                className="btn"
                aria-pressed={zoomed}
                onClick={() => zoom(!zoomed)}
              >
                {zoomed ? "Fit sheet" : "Zoom"}
              </button>
              <button
                type="button"
                className="btn"
                disabled={disabled}
                onClick={() => pdf(true)}
              >
                Download this sheet
              </button>
            </div>
          </div>
          {!rows.length && (
            <p className="bench-tip" role="status">
              No matching records. Clear the filter to print.
            </p>
          )}
          <details>
            <summary>Preview source rows</summary>
            <section
              style={{ overflow: "auto", maxHeight: 260 }}
              tabIndex={0}
              aria-label="Source data"
            >
              <table translate="no">
                <thead>
                  <tr>
                    {headers.map((h, i) => (
                      <th key={i} dir="auto" style={{ padding: 8 }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr key={i}>
                      {row.map((v, j) => (
                        <td
                          key={j}
                          dir="auto"
                          style={{ padding: 8, whiteSpace: "nowrap" }}
                        >
                          {v}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </details>
        </section>
        <aside className="panel stack bench-tools">
          <span className="eyebrow">Data source</span>
          {book && (
            <Field label="Worksheet">
              <select
                className="field"
                value={tab}
                disabled={loading}
                onChange={(e) =>
                  read(book, e.target.value, ++revision.current, textSource)
                    .catch((e) => tell(describe(e)))
                }
              >
                <option disabled value="">
                  Choose a sheet
                </option>
                {book.SheetNames.filter(
                  (_, i) => !book.Workbook?.Sheets?.[i]?.Hidden,
                ).map((n) => (
                  <option key={n} value={n} translate="no" dir="auto">
                    {textSource && n === "Sheet1"
                      ? t("Sheet {number}", { number: 1 })
                      : n}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <details>
            <summary>Paste a table or CSV</summary>
            <div className="stack">
              <textarea
                className="field"
                value={paste}
                onChange={(e) => write(e.target.value)}
                rows={5}
                maxLength={500000}
                translate="no"
                dir="auto"
                placeholder={t("Name,Team") + "\n" + t("Alex,Design")}
                aria-label={t("Table data")}
              />
              <button
                type="button"
                className="btn"
                disabled={!paste.trim()}
                onClick={() => open()}
              >
                Use pasted data
              </button>
            </div>
          </details>
          <p className="muted">
            Drop CSV, Excel or ODS here. Include headers and up to 500 rows.
          </p>
          <details>
            <summary>Filter and sort</summary>
            <div className="stack">
              <Field label="Find records">
                <input
                  type="search"
                  dir="auto"
                  className="field"
                  translate="no"
                  value={order.query}
                  onChange={(e) => search(e.target.value)}
                />
              </Field>
              <Field label="Sort by">
                <select
                  className="field"
                  value={order.sort}
                  onChange={(e) => filter({ sort: +e.target.value })}
                >
                  <option value="-1">Source order</option>
                  {headers.map((v, i) => (
                    <option key={i} value={i} translate="no" dir="auto">
                      {v}
                    </option>
                  ))}
                </select>
              </Field>
              {order.sort >= 0 && (
                <label className="row">
                  <input
                    type="checkbox"
                    checked={order.reverse}
                    onChange={(e) => filter({ reverse: e.target.checked })}
                  />
                  Descending
                </label>
              )}
              <label className="row">
                <input
                  type="checkbox"
                  checked={order.unique}
                  onChange={(e) => filter({ unique: e.target.checked })}
                />
                Skip duplicate rows
              </label>
              <p role="status" translate="no">
                {plural(
                  records.rows.length,
                  "{shown} / {count} record",
                  "{shown} / {count} records",
                  { shown: rows.length },
                )}
              </p>
              <button
                type="button"
                className="btn"
                onClick={() => filter(sourceOrder)}
              >
                Clear filters
              </button>
            </div>
          </details>
          <hr />
          <h2>Design</h2>
          <Field label="Heading">
            <input
              translate="no"
              className="field"
              value={s.event}
              dir="auto"
              maxLength={90}
              onChange={(e) => edit({ event: e.target.value })}
            />
          </Field>
          {s.kind === "Certificates" && (
            <>
              <Field label="Certificate title">
                <input
                  translate="no"
                  className="field"
                  value={s.award}
                  dir="auto"
                  maxLength={90}
                  onChange={(e) => edit({ award: e.target.value })}
                />
              </Field>
              <Field label="Recipient introduction">
                <input
                  translate="no"
                  className="field"
                  value={s.recipient}
                  dir="auto"
                  maxLength={90}
                  onChange={(e) => edit({ recipient: e.target.value })}
                />
              </Field>
            </>
          )}
          {s.slots.map((value, i) => (
            <Fragment key={i}>
              <Field label={["Main line", "Second line", "Footer"][i]}>
                <select
                  className="field"
                  value={value}
                  onChange={(e) =>
                    edit({
                      slots: s.slots.map((v, j) =>
                        j === i ? +e.target.value : v,
                      ),
                    })
                  }
                >
                  <option value="-1">Leave empty</option>
                  <option value="-2">Combine columns or text</option>
                  {headers.map((v, j) => (
                    <option key={j} value={j} translate="no" dir="auto">
                      {v}
                    </option>
                  ))}
                </select>
              </Field>
              {value === -2 && (
                <Field label={["Main text", "Second text", "Footer text"][i]}>
                  <input
                    className="field"
                    translate="no"
                    maxLength={120}
                    value={s.patterns[i]}
                    dir="auto"
                    onChange={(e) =>
                      edit({
                        patterns: s.patterns.map((v, j) =>
                          i === j ? e.target.value : v,
                        ),
                      })
                    }
                  />
                </Field>
              )}
            </Fragment>
          ))}
          {s.slots.includes(-2) && (
            <details open>
              <summary>Column codes</summary>
              <p
                className="muted"
                translate="no"
                style={{
                  overflowWrap: "anywhere",
                  maxHeight: 120,
                  overflow: "auto",
                }}
              >
                {headers.map((h, j) => (
                  <Fragment key={j}>
                    {j > 0 && " · "}
                    <bdi dir="ltr">{"{" + (j + 1) + "}"}</bdi>{" "}
                    <bdi>{h}</bdi>
                  </Fragment>
                ))}
              </p>
            </details>
          )}
          {missingColumn && (
            <p className="bench-error" role="alert">
              One of the codes refers to a missing column. Use a code from
              the list above.
            </p>
          )}
          {s.kind === "Badges" && (
            <label className="row">
              <input
                type="checkbox"
                checked={s.serial}
                onChange={(e) => edit({ serial: e.target.checked })}
              />
              Number badges
            </label>
          )}
          <div className="row bench-space">
            <label className="row">
              <input
                type="color"
                value={s.accent}
                onChange={(e) => edit({ accent: e.target.value })}
              />
              Accent
            </label>
            <label>
              <input
                type="checkbox"
                checked={s.borders}
                onChange={(e) => edit({ borders: e.target.checked })}
              />{" "}
              Cut guides
            </label>
          </div>
          <hr />
          <h2>Paper setup</h2>
          {s.kind === "Labels" && (
            <Field label="Label stock">
              <select
                className="field"
                value={s.format}
                onChange={(e) =>
                  edit({
                    format: e.target.value as Stock,
                    offset: 0,
                    borders: e.target.value === "free",
                  })
                }
              >
                <option value="free">Adjustable · 24 per sheet</option>
                <option value="a4">A4 · 21 labels · 63.5 × 38.1 mm</option>
                <option value="letter">
                  US Letter · 30 labels · 2⅝ × 1 in
                </option>
                <option value="shipping">
                  US Letter · 10 labels · 4 × 2 in
                </option>
              </select>
            </Field>
          )}
          {!fixed && (
            <>
              <Tabs
                items={["A4", "US Letter"]}
                active={s.letter ? "US Letter" : "A4"}
                choose={(v) => edit({ letter: v === "US Letter" })}
              />
              <Field label={"Margin · " + s.margin + " mm"}>
                <input
                  type="range"
                  min="3"
                  max="24"
                  value={s.margin}
                  onChange={(e) => edit({ margin: +e.target.value })}
                />
              </Field>
            </>
          )}
          {m.count > 1 && (
            <>
              {!fixed && (
                <Field label={"Spacing · " + s.gap + " mm"}>
                  <input
                    type="range"
                    max="10"
                    value={s.gap}
                    onChange={(e) => edit({ gap: +e.target.value })}
                  />
                </Field>
              )}
              <Field label={"Copies per record · " + s.copies}>
                <input
                  type="range"
                  min="1"
                  max="8"
                  value={s.copies}
                  onChange={(e) => edit({ copies: +e.target.value })}
                />
              </Field>
              <Field
                label={
                  s.offset === 1
                    ? "Skip 1 used spot on sheet 1"
                    : "Skip " + s.offset + " used spots on sheet 1"
                }
              >
                <input
                  type="range"
                  max={m.count - 1}
                  value={s.offset}
                  onChange={(e) => edit({ offset: +e.target.value })}
                />
              </Field>
            </>
          )}
          <p className="bench-tip">
            Print the PDF at actual size. Try a single page on plain paper to
            check alignment.
          </p>
        </aside>
      </div>
    </Work>
  );
}
