"use client";
import { useEffect, useMemo, useState, useRef, Fragment } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Work, describe, save, UploadFile, Save, Tabs, Field } from "./ui";
import {
  sheet,
  sizes,
  example,
  layout,
  mergeLine,
  printRows,
  sourceOrder,
  type Style,
  type Stock,
} from "./labels";
import type { WorkBook } from "xlsx";
const defaults = {
  kind: "Badges" as Style,
  letter: false,
  margin: 10,
  gap: 4,
  accent: "#245cc4",
  event: "CREATIVE ASSEMBLY   /   26",
  slots: [0, 1, 2],
  patterns: ["{1} {2}", "", ""],
  award: "Certificate of recognition",
  recipient: "Presented to",
  format: "free" as Stock,
  serial: true,
  copies: 1,
  borders: true,
  offset: 0,
};
type Settings = typeof defaults;
function pageCanvas(
  c: HTMLCanvasElement,
  rows: string[][],
  s: Settings,
  index: number,
  res: number,
) {
  const m = layout(s.kind, s.letter, s.margin, s.gap, s.format);
  c.width = Math.round(m.width * res);
  c.height = Math.round(m.height * res);
  const ctx = c.getContext("2d")!;
  ctx.scale(res, res);
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, m.width, m.height);
  const { cellW: w, cellH: h, count } = m;
  for (let i = 0; i < count; i++) {
    const n = Math.floor((index * count + i - s.offset) / s.copies);
    if (!rows[n]) continue;
    const [title, line, tag] = s.slots.map((v, j) =>
      v === -2 ? mergeLine(s.patterns[j], rows[n]) : rows[n][v] || "",
    );
    const { x, y } = m.xy(i);
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    const rect = (x: number, y: number, w: number, h: number, col: string) => {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w, h);
    };
    const text = (
      txt: string,
      x: number,
      y: number,
      f: number,
      col: string,
      weight = 500,
      align: CanvasTextAlign = "left",
      max = w * 0.84,
      font = "DM Sans Variable",
    ) => {
      ctx.fillStyle = col;
      ctx.textAlign = align;
      ctx.font = weight + " " + h * f + 'px "' + font + '",sans-serif';
      ctx.fillText(txt, x * w, y * h, max);
    };
    if (s.kind === "Badges") {
      rect(0, 0, w, h * 0.235, s.accent);
      for (let j = 0; j < 4; j++) {
        ctx.beginPath();
        ctx.arc(w * 0.89, h * 0.114, h * (0.035 + j * 0.021), 0, 7);
        ctx.strokeStyle = "#ffffffaa";
        ctx.lineWidth = 0.55;
        ctx.stroke();
      }
      text(s.event, 0.066, 0.151, 0.062, "#fff", 700, "left", w * 0.71);
      text(
        title,
        0.066,
        0.49,
        0.132,
        "#171d2a",
        740,
        "left",
        w * 0.87,
        "Space Grotesk Variable",
      );
      text(line, 0.066, 0.621, 0.077, "#495566");
      rect(w * 0.066, h * 0.74, w * 0.866, 0.23, "#dfdfdf");
      text(
        tag.toUpperCase(),
        0.066,
        0.895,
        0.069,
        s.accent,
        730,
        "left",
        w * 0.66,
      );
      if (s.serial)
        text(
          String(n + 1).padStart(3, "0"),
          0.93,
          0.895,
          0.066,
          "#5a6574",
          500,
          "right",
          w * 0.17,
          "Courier New",
        );
    } else if (s.kind === "Labels") {
      rect(0, 0, w * 0.027, h, s.accent);
      text(s.event, 0.085, 0.19, 0.095, s.accent, 700);
      text(title, 0.085, 0.455, 0.173, "#172135", 700);
      text(line, 0.085, 0.67, 0.127, "#384359");
      text(tag, 0.085, 0.856, 0.107, "#384359");
    } else {
      rect(0, 0, w, h, s.accent);
      rect(2, 2, w - 4, h - 4, "#fffcf6");
      ctx.strokeStyle = s.accent;
      ctx.lineWidth = 0.4;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      text(s.event, 0.5, 0.18, 0.033, s.accent, 700, "center");
      text(
        s.award,
        0.5,
        0.337,
        0.076,
        "#20283a",
        600,
        "center",
        w * 0.84,
        "Georgia",
      );
      text(s.recipient, 0.5, 0.443, 0.033, "#536078", 500, "center");
      text(
        title,
        0.5,
        0.59,
        0.106,
        s.accent,
        600,
        "center",
        w * 0.79,
        "Georgia",
      );
      text(line, 0.5, 0.697, 0.048, "#192037", 600, "center");
      rect(w * 0.42, h * 0.775, w * 0.16, 0.46, s.accent);
      text(tag, 0.5, 0.866, 0.036, s.accent, 600, "center");
    }
    if (s.borders) {
      ctx.strokeStyle = "#818a9b";
      ctx.lineWidth = 0.18;
      ctx.strokeRect(0, 0, w, h);
    }
    ctx.restore();
  }
}
export default function LabelFlow() {
  const [records, set] = useState(example),
    [order, setOrder] = useState(sourceOrder),
    [zoomed, zoom] = useState(false),
    [loading, setLoading] = useState(false),
    [config, change] = useState(defaults),
    [page, turn] = useState(0),
    [error, tell] = useState(""),
    [busy, progress] = useState<React.ReactNode>(""),
    [paste, write] = useState(""),
    [book, remember] = useState<WorkBook>(),
    [tab, select] = useState("");
  const ref = useRef<HTMLCanvasElement>(null);
  const revision = useRef(0);
  const cancelled = useRef(false);
  const { headers } = records,
    rows = useMemo(() => printRows(records.rows, order), [records, order]),
    s = config,
    m = layout(s.kind, s.letter, s.margin, s.gap, s.format),
    fixed = s.kind === "Labels" && s.format !== "free",
    pages = Math.max(
      1,
      Math.ceil((rows.length * s.copies + s.offset) / m.count),
    ),
    missingColumn = s.slots.some(
      (v, i) =>
        v === -2 &&
        Array.from(s.patterns[i].matchAll(/\{(\d+)\}/g)).some(
          ([, code]) => Number(code) < 1 || Number(code) > headers.length,
        ),
    ),
    disabled = !!busy || loading || !rows.length || missingColumn;
  const filter = (patch: Partial<typeof order>) => {
    turn(0);
    setOrder({ ...order, ...patch });
  };
  const edit = (patch: Partial<Settings>) => {
    turn(0);
    change((old) => ({ ...old, ...patch }));
  };
  useEffect(() => {
    let active = true;
    function paint() {
      if (active && ref.current) pageCanvas(ref.current, rows, config, page, 5);
    }
    paint();
    document.fonts.ready.then(paint);
    return () => {
      active = false;
    };
  }, [rows, config, page]);
  async function read(b: WorkBook, name: string, version: number) {
    const XLSX = await import("xlsx"),
      ws = b.Sheets[name];
    if (version !== revision.current) return;
    if (!ws?.["!ref"]) throw Error("The sheet is empty.");
    const r = XLSX.utils.decode_range(ws["!ref"]);
    if (r.e.r - r.s.r > 500 || r.e.c - r.s.c >= 80)
      throw Error(
        "Choose a sheet with 500 rows or fewer plus a header, up to 80 columns.",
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
        throw Error("Choose a CSV, TSV, text, Excel or ODS file.");
      if (file && file.size > 8000000)
        throw Error("Choose a file smaller than 8 MB.");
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
        throw Error("Use a UTF-8 text file.");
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
      if (!names.length) throw Error("No visible sheet.");
      // Keep the current workbook and its selection together until a sheet
      // has been read successfully. Ignore blank cover sheets.
      const first = names.find((n) => {
        const ref = b.Sheets[n]?.["!ref"];
        if (!ref) return false;
        const { s, e } = XLSX.utils.decode_range(ref);
        return e.r > s.r && e.r - s.r <= 500 && e.c - s.c < 80;
      });
      await read(b, first ?? names[0], version);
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
      progress("Preparing…");
      await document.fonts.ready;
      const { PDFDocument } = await import("pdf-lib"),
        doc = await PDFDocument.create(),
        k = 72 / 25.4,
        canvas = document.createElement("canvas");
      for (let i = 0; i < total; i++) {
        if (cancelled.current) return;
        progress(<span>Sheet {i + 1} / {total}</span>);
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
      save(
        bytes,
        "labelflow-" +
          s.kind.toLowerCase() +
          (proof ? "-sheet-" + (page + 1) : "") +
          ".pdf",
        "application/pdf",
      );
    } catch (e) {
      tell(describe(e));
    } finally {
      progress("");
    }
  }
  return (
    <Work
      title="Print studio"
      subtitle="One design for every row in your spreadsheet."
      actions={
        <>
          <UploadFile
            label="Open data"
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
            {busy || "Download PDF"}
          </Save>
        </>
      }
      reset={() => {
        ++revision.current;
        cancelled.current = true;
        setLoading(false);
        zoom(false);
        setOrder(sourceOrder);
        set(example);
        turn(0);
        change(defaults);
        tell("");
        write("");
        remember(undefined);
      }}
      error={error}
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
              <span className="sheet-count">
                Sheet {page + 1} / {pages}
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
            <canvas ref={ref} aria-label="Print preview" />
          </section>
          <div className="row bench-space">
            <strong aria-live="polite">
              {rows.length} records · {m.count} per page
            </strong>
            <code>
              {m.cellW.toFixed(1)} × {m.cellH.toFixed(1)} mm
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
                      <th key={i} style={{ padding: 8 }}>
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
                  read(book, e.target.value, ++revision.current).catch((e) =>
                    tell(describe(e)),
                  )
                }
              >
                <option disabled value="">
                  Choose a sheet
                </option>
                {book.SheetNames.filter(
                  (_, i) => !book.Workbook?.Sheets?.[i]?.Hidden,
                ).map((n) => (
                  <option key={n} value={n} translate="no">
                    {n}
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
                placeholder={"Name,Team\nAlex,Design"}
                aria-label="Table data"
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
                  className="field"
                  translate="no"
                  value={order.query}
                  onChange={(e) => filter({ query: e.target.value })}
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
                    <option key={i} value={i} translate="no">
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
              <p role="status">
                {rows.length} / {records.rows.length} records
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
                  maxLength={90}
                  onChange={(e) => edit({ award: e.target.value })}
                />
              </Field>
              <Field label="Recipient introduction">
                <input
                  translate="no"
                  className="field"
                  value={s.recipient}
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
                    <option key={j} value={j} translate="no">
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
                {headers.map((h, j) => "{" + (j + 1) + "} " + h).join(" · ")}
              </p>
            </details>
          )}
          {missingColumn && (
            <p className="bench-error" role="alert">
              A column code is outside the table. Use a code from the list
              above.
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
              <Field label={"Skip " + s.offset + " used spots on sheet 1"}>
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
