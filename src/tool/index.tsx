"use client";
import { useEffect, useState, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Work, describe, save, UploadFile, Save, Tabs, Field } from "./ui";
import { sheet, sizes, example, layout, type Style } from "./labels";
import type { WorkBook } from "xlsx";
const defaults = {
  kind: "Badges" as Style,
  letter: false,
  margin: 10,
  gap: 4,
  accent: "#245cc4",
  event: "CREATIVE ASSEMBLY   /   26",
  slots: [0, 1, 2],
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
  const m = layout(s.kind, s.letter, s.margin, s.gap);
  c.width = Math.round(m.width * res);
  c.height = Math.round(m.height * res);
  const ctx = c.getContext("2d")!;
  ctx.scale(res, res);
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, m.width, m.height);
  const { cellW: w, cellH: h, count } = m;
  for (let i = 0; i < count; i++) {
    const n = index * count + i - s.offset;
    if (!rows[n]) continue;
    const [title, line, tag] = s.slots.map((v) => rows[n][v] || "");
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
        "Certificate of recognition",
        0.5,
        0.337,
        0.076,
        "#20283a",
        600,
        "center",
        w * 0.84,
        "Georgia",
      );
      text("Presented to", 0.5, 0.443, 0.033, "#536078", 500, "center");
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
    [config, change] = useState(defaults),
    [page, turn] = useState(0),
    [error, tell] = useState(""),
    [busy, progress] = useState(""),
    [paste, write] = useState(""),
    [book, remember] = useState<WorkBook>(),
    [tab, select] = useState("");
  const ref = useRef<HTMLCanvasElement>(null);
  const { rows, headers } = records,
    s = config,
    m = layout(s.kind, s.letter, s.margin, s.gap),
    pages = Math.ceil((rows.length + s.offset) / m.count);
  const edit = (patch: Partial<Settings>) => {
    turn(0);
    change({ ...s, ...patch });
  };
  useEffect(() => {
    let active = true;
    function paint() {
      if (active && ref.current)
        pageCanvas(ref.current, records.rows, config, page, 5);
    }
    paint();
    document.fonts.ready.then(paint);
    return () => {
      active = false;
    };
  }, [records, config, page]);
  async function read(b: WorkBook, name: string) {
    const XLSX = await import("xlsx"),
      ws = b.Sheets[name];
    if (!ws?.["!ref"]) throw Error("The sheet is empty.");
    const r = XLSX.utils.decode_range(ws["!ref"]);
    if (r.e.r - r.s.r > 500 || r.e.c - r.s.c >= 80)
      throw Error(
        "Choose a sheet with 500 rows or fewer plus a header, up to 80 columns.",
      );
    const data = sheet(
      XLSX.utils.sheet_to_json<string[]>(ws, {
        header: 1,
        defval: "",
        blankrows: false,
        raw: false,
        skipHidden: true,
      }),
    );
    set(data);
    edit({ slots: [0, 1, 2].map((i) => (i < data.headers.length ? i : -1)) });
    remember(b);
    select(name);
    tell("");
  }
  async function open(file?: File) {
    try {
      if (file && file.size > 8000000)
        throw Error("Choose a file smaller than 8 MB.");
      const XLSX = await import("xlsx"),
        csv = !file || /\.(csv|tsv|txt)$/i.test(file.name);
      const data = file
        ? csv
          ? await file.text()
          : await file.arrayBuffer()
        : paste;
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
      remember(b);
      select("");
      await read(b, names[0]);
    } catch (e) {
      tell(describe(e));
    }
  }
  async function pdf() {
    try {
      progress("Preparing…");
      await document.fonts.ready;
      const { PDFDocument } = await import("pdf-lib"),
        doc = await PDFDocument.create(),
        k = 72 / 25.4,
        canvas = document.createElement("canvas");
      for (let i = 0; i < pages; i++) {
        progress("Sheet " + (i + 1) + " / " + pages);
        pageCanvas(canvas, rows, s, i, pages > 60 ? 5 : 8);
        const jpg = await doc.embedJpg(canvas.toDataURL("image/jpeg", 0.96));
        const page = doc.addPage([m.width * k, m.height * k]);
        page.drawImage(jpg, {
          width: page.getWidth(),
          height: page.getHeight(),
        });
        await new Promise((r) => setTimeout(r, 0));
      }
      save(
        await doc.save(),
        "labelflow-" + s.kind.toLowerCase() + ".pdf",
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
          <Save disabled={!!busy} onClick={pdf}>
            {busy || "Download PDF"}
          </Save>
        </>
      }
      reset={() => {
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
              choose={(v) => edit({ kind: v as Style, offset: 0 })}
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
              <code>
                Sheet {page + 1} / {pages}
              </code>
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
          <div className="bench-stage">
            <canvas
              ref={ref}
              style={{
                width: "100%",
                maxWidth: s.kind === "Certificates" ? 920 : 490,
              }}
              aria-label="Print preview"
            />
          </div>
          <div className="row bench-space">
            <strong>
              {rows.length} records · {m.count} per page
            </strong>
            <code>
              {m.cellW.toFixed(1)} × {m.cellH.toFixed(1)} mm
            </code>
          </div>
          <details>
            <summary>Preview source rows</summary>
            <div style={{ overflow: "auto", maxHeight: 260 }}>
              <table>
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
            </div>
          </details>
        </section>
        <aside className="panel stack bench-tools">
          <span className="eyebrow">Data source</span>
          {book && (
            <Field label="Worksheet">
              <select
                className="field"
                value={tab}
                onChange={(e) =>
                  read(book, e.target.value).catch((e) => tell(describe(e)))
                }
              >
                <option disabled value="">
                  Choose a sheet
                </option>
                {book.SheetNames.filter(
                  (_, i) => !book.Workbook?.Sheets?.[i]?.Hidden,
                ).map((n) => (
                  <option key={n}>{n}</option>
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
          <hr />
          <h2>Design</h2>
          <Field label="Heading">
            <input
              className="field"
              value={s.event}
              maxLength={90}
              onChange={(e) => edit({ event: e.target.value })}
            />
          </Field>
          {s.slots.map((value, i) => (
            <Field key={i} label={["Main line", "Second line", "Footer"][i]}>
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
                {headers.map((v, j) => (
                  <option key={j} value={j}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
          ))}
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
          {m.count > 1 && (
            <>
              <Field label={"Spacing · " + s.gap + " mm"}>
                <input
                  type="range"
                  max="10"
                  value={s.gap}
                  onChange={(e) => edit({ gap: +e.target.value })}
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
