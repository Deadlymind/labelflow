"use client";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ArrowDownToLine,
  ArrowUpToLine,
  BringToFront,
  Check as Tick,
  ImagePlus,
  RotateCw,
  SendToBack,
  TextAlignCenter,
  TextAlignEnd,
  TextAlignStart,
  TriangleAlert,
} from "lucide-react";
import { type ReactNode, useMemo, useRef } from "react";
import { faces, families } from "@/fonts";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import { ruler } from "@/label/canvas";
import { type CodeKind, codeKinds, codeNames, encode, type Level, levels, problemOf, survives } from "@/label/codes";
import { mend } from "@/label/codes/ean13";
import { change, type CodePart, type Design, type Edge, fonts, type LinePart, line, type Part, type PicturePart, restack, type ShapePart, spread, type TextPart, type Turn } from "@/label/design";
import { settingOf, textIn } from "@/label/draw";
import { columnAt, fieldsOf } from "@/label/fields";
import { hasPicture, pictureOf } from "@/label/pictures";
import { faceFor } from "@/label/text";
import { Check, Choice, ColourField, NumberField, Pick, SliderField } from "@/ui/field";
import { useFonts, usePictures } from "@/ui/label-canvas";
import { explain, figure } from "@/ui/words";
import { useBench } from "./bench";
import { WordsField } from "./words-field";

/** A white label with controls on it. */
export function Card({ title, tools, children, className = "" }: { title?: string; tools?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || tools) && (
        <header>
          {title && <h3>{title}</h3>}
          {tools && <div className="card-tools">{tools}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

function useEdit<T extends Part>(part: T) {
  const { act } = useBench();
  // Everything that changes the same thing again within a moment is one step back.
  return (patch: Partial<T>) => act.design((design) => change(design, part.id, (one) => ({ ...one, ...patch }) as Part), `${part.id} ${Object.keys(patch).join(" ")}`);
}

export function PartCard({ part }: { part: Part }) {
  if (part.kind === "text") return <TextCard part={part} />;
  if (part.kind === "code") return <CodeCard part={part} />;
  if (part.kind === "picture") return <PictureCard part={part} />;
  if (part.kind === "line") return <LineCard part={part} />;
  return <BoxCard part={part} />;
}

/** What is wrong with a part of the label in front, if anything. */
function Flaw({ part }: { part: Part }) {
  const { flaws } = useBench();
  return flaws
    .filter((finding) => finding.part === part.id)
    .map((finding) => (
      <p key={finding.text} className="says" data-bad="" role="status">
        <TriangleAlert size={18} aria-hidden="true" />
        <span translate="no">{explain(finding)}</span>
      </p>
    ));
}

function TextCard({ part }: { part: TextPart }) {
  const { ready, values } = useBench();
  const edit = useEdit(part);
  useFonts();
  const text = textIn(ready, part, values);
  const setting = text.trim() ? settingOf(part, text, ruler) : undefined;
  const [light, heavy] = faces[part.font].weights;
  return (
    <>
      <Card>
        <WordsField label="Text" value={part.text} onChange={(next) => edit({ text: next })} />
        <Flaw part={part} />
        <Check label="Break long texts into lines" checked={part.wrap} onChange={(wrap) => edit({ wrap })} />
      </Card>
      <Card>
        <fieldset className="faces">
          <legend>Typeface</legend>
          <div>
            {fonts.map((font) => {
              const { name, weights } = faces[font];
              return (
                <label key={font} title={name} translate="no">
                  <input type="radio" name="face" checked={part.font === font} aria-label={name} onChange={() => edit({ font, weight: Math.min(weights[1], Math.max(weights[0], part.weight)) })} />
                  <span style={{ fontFamily: families[faceFor(font, "")], fontWeight: Math.min(weights[1], 800) }}>Ag</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <SliderField label="Type size" value={part.size} min={3} max={240} onChange={(size) => edit({ size })} />
        <SliderField label="Boldness" value={part.weight} min={light} max={heavy} step={50} onChange={(weight) => edit({ weight })} />
        {setting?.shrunk && !setting.spills && <p className="hint" translate="no">{t("This one is set at {size} pt, so that it fits.", { size: figure(setting.points) })}</p>}
        <div className="pair">
          <Choice
            legend="Text runs"
            value={part.align}
            onChange={(align) => edit({ align })}
            options={[
              { value: "left", label: "From the left", icon: <TextAlignStart size={18} /> },
              { value: "center", label: "In the middle", icon: <TextAlignCenter size={18} /> },
              { value: "right", label: "From the right", icon: <TextAlignEnd size={18} /> },
            ]}
          />
          <Choice
            legend="Text stands"
            value={part.stand}
            onChange={(stand) => edit({ stand })}
            options={[
              { value: "top", label: "At the top", icon: <AlignVerticalJustifyStart size={18} /> },
              { value: "middle", label: "In the middle", icon: <AlignVerticalJustifyCenter size={18} /> },
              { value: "bottom", label: "At the bottom", icon: <AlignVerticalJustifyEnd size={18} /> },
            ]}
          />
        </div>
        <ColourField label="Colour" value={part.colour} onChange={(colour) => colour && edit({ colour })} />
      </Card>
    </>
  );
}

function CodeCard({ part }: { part: CodePart }) {
  const { ready, values, plan, act, flaws } = useBench();
  const edit = useEdit(part);
  const text = textIn(ready, part, values);
  // What a scanner reads, not what the table says: spaces in an EAN are gone, for example.
  const scanned = problemOf(part.code, text, part.level) ? undefined : encode(part.code, text, part.level).text;
  // Numbers can be put right in the table when the code shows one column and nothing else.
  const [only] = fieldsOf(part.text);
  const column = part.code === "ean13" && part.text.trim() === `{${only}}` ? plan.table.columns.findIndex((name) => name.toLocaleLowerCase() === only.toLocaleLowerCase()) : -1;
  const mended = useMemo(() => (column < 0 ? [] : mend(plan.table.rows.map((row) => row.cells[column] ?? ""))), [column, plan.table]);
  const short = mended.filter((number) => number?.added).length;
  const wrong = mended.filter((number) => number && !number.added).length;
  const correct = (added: boolean) =>
    act.table((table) => {
      const right = mend(table.rows.map((row) => row.cells[column] ?? ""));
      const rows = table.rows.map((row, index) => {
        const number = right[index];
        return number?.added === added ? { ...row, cells: row.cells.with(column, number.digits) } : row;
      });
      return { ...table, rows };
    });
  const kind = (code: CodeKind) => {
    if ((code === "qr") === (part.code === "qr")) return edit({ code });
    // Bars are wide, QR codes are square. The square grows downwards as far as there is a margin left.
    const free = plan.design.h - part.y - Math.min(3, plan.design.h * 0.05);
    const side = Number(Math.max(part.h, Math.min(part.w * 0.45, free)).toFixed(2));
    edit(code === "qr" ? { code, w: side, h: side } : { code, w: Number(Math.min(plan.design.w - part.x, Math.max(part.w * 1.9, 30)).toFixed(2)), h: Number((part.h * 0.6).toFixed(2)), readable: true });
  };
  return (
    <>
      <Card>
        <Choice legend="Kind of code" value={part.code} onChange={kind} options={codeKinds.map((value) => ({ value, label: codeNames[value], plain: true }))} />
        <WordsField label="Text of the code" rows={1} value={part.text} onChange={(next) => edit({ text: next })} />
        <Flaw part={part} />
        {scanned !== undefined && !flaws.some((finding) => finding.part === part.id) && (
          <p className="says" role="status">
            <Tick size={18} strokeWidth={3} aria-hidden="true" />
            <span translate="no">{t("Scans as {text}", { text: scanned.length > 60 ? `${scanned.slice(0, 58)}…` : scanned })}</span>
          </p>
        )}
        {short > 0 && (
          <button type="button" className="btn small" onClick={() => correct(true)}>
            {plural(short, "Complete {count} number in the table", "Complete {count} numbers in the table")}
          </button>
        )}
        {wrong > 0 && (
          <>
            <button type="button" className="btn small second" onClick={() => correct(false)}>
              {plural(wrong, "Change the last digit of {count} number", "Change the last digit of {count} numbers")}
            </button>
            <p className="hint">Compare them with the pack first. If another digit is wrong, this makes the code of another product.</p>
          </>
        )}
      </Card>
      <Card>
        {part.code === "qr" ? (
          <>
            <Choice<Level> legend="Still scans when this much is damaged" value={part.level} onChange={(level) => edit({ level })} options={levels.map((level) => ({ value: level, label: `${survives[level]} %`, plain: true }))} />
            <p className="hint">More safety needs more and smaller squares.</p>
          </>
        ) : (
          <Check label="Print the text below the bars" checked={part.readable} onChange={(readable) => edit({ readable })} />
        )}
        <Check label="Leave the code out where its text is empty" checked={part.optional === true} onChange={(on) => edit({ optional: on || undefined })} />
        <ColourField label="Colour" value={part.colour} onChange={(colour) => colour && edit({ colour })} />
      </Card>
    </>
  );
}

/** The column whose cells match the most file names. */
export function columnOfPictures(names: readonly string[], columns: readonly string[], rows: readonly { cells: readonly string[] }[]): string | undefined {
  const plain = (name: string) => name.trim().replace(/^.*[\\/]/, "").replace(/\.[a-z0-9]{2,5}$/i, "").toLocaleLowerCase();
  const wanted = new Set(names.map(plain));
  let [best, most]: [string | undefined, number] = [undefined, 0];
  columns.forEach((name, column) => {
    const hits = new Set(rows.map((row) => plain(row.cells[column] ?? "")).filter((cell) => cell && wanted.has(cell))).size;
    if (hits > most) [best, most] = [name, hits];
  });
  return most * 2 >= wanted.size ? best : undefined;
}
/** For people who chose several pictures and meant one for each row. */
export const sayNoMatch = () => toast.info(t("None of these names stand in the table."), { id: "picture", description: t("To print one for each row, write the file names into a column.") });

function PictureCard({ part }: { part: PicturePart }) {
  const { plan, takePictures } = useBench();
  const edit = useEdit(part);
  usePictures();
  const files = useRef<HTMLInputElement>(null);
  const { columns, rows } = plan.table;
  const column = columnAt(columns, part.from);
  const matched = column < 0 ? 0 : rows.filter((row) => hasPicture(row.cells[column] ?? "")).length;
  const take = async (list: FileList | null) => {
    const pictures = await takePictures([...(list ?? [])]);
    const [first] = pictures;
    if (!first) return;
    if (part.from !== undefined) return;
    const match = pictures.length > 1 ? columnOfPictures(pictures.map(({ name }) => name), columns, rows) : undefined;
    edit(match ? { from: match } : { picture: first.id, h: Number(((part.w * first.h) / first.w).toFixed(2)) });
    if (pictures.length > 1 && !match) sayNoMatch();
  };
  const known = pictureOf(part.picture);
  return (
    <Card>
      <input
        ref={files}
        type="file"
        hidden
        multiple
        accept="image/*"
        onChange={(event) => {
          void take(event.target.files);
          event.target.value = "";
        }}
      />
      <Pick
        label="Which picture"
        value={part.from === undefined ? "" : `=${part.from}`}
        onChange={(value) => edit({ from: value ? value.slice(1) : undefined })}
      >
        <option value="">{t("The same on every label")}</option>
        {columns.map((name) => (
          <option key={name} value={`=${name}`}>
            {t("By the file names in “{column}”", { column: name })}
          </option>
        ))}
      </Pick>
      <Flaw part={part} />
      {part.from === undefined ? (
        <button type="button" className="btn small second" onClick={() => files.current?.click()}>
          <ImagePlus size={18} aria-hidden="true" />
          <span>{known ? "Choose another picture" : "Choose a picture"}</span>
        </button>
      ) : (
        <>
          <button type="button" className="btn small second" onClick={() => files.current?.click()}>
            <ImagePlus size={18} aria-hidden="true" />
            <span>Add the picture files</span>
          </button>
          <p className="says" data-bad={matched < rows.length ? "" : undefined} role="status">
            <span>{t("{count} of {all} rows have their picture.", { count: matched, all: rows.length })}</span>
          </p>
          <p className="hint">A cell with “rae chen” or “rae chen.jpg” finds the file rae chen.jpg.</p>
        </>
      )}
      <Choice
        legend="In its frame"
        value={part.fit}
        onChange={(fit) => edit({ fit })}
        options={[
          { value: "contain", label: "Show all of it" },
          { value: "cover", label: "Fill the frame" },
        ]}
      />
    </Card>
  );
}

function LineCard({ part }: { part: LinePart }) {
  const edit = useEdit(part);
  const flat = part.w >= part.h;
  return (
    <Card>
      <Choice
        legend="Line"
        value={part.dash}
        onChange={(dash) => edit({ dash })}
        options={[
          { value: "solid", label: "Solid" },
          { value: "dashed", label: "Dashed" },
          { value: "dotted", label: "Dotted" },
        ]}
      />
      <NumberField label="Line thickness" unit="mm" min={0.05} max={20} step={0.1} digits={2} value={flat ? part.h : part.w} onChange={(thick) => edit(flat ? { h: thick } : { w: thick })} />
      <ColourField label="Colour" value={part.colour} onChange={(colour) => colour && edit({ colour })} />
    </Card>
  );
}

function BoxCard({ part }: { part: ShapePart }) {
  const edit = useEdit(part);
  return (
    <Card>
      <ColourField label="Filling" none="No filling" value={part.fill} onChange={(fill) => edit({ fill })} />
      <ColourField label="Outline" none="No outline" value={part.colour} onChange={(colour) => edit({ colour })} />
      <div className="pair">
        <NumberField label="Line thickness" unit="mm" min={0} max={20} step={0.1} digits={2} value={part.thick} onChange={(thick) => edit({ thick })} />
        <NumberField label="Round corners" unit="mm" min={0} max={200} step={0.5} value={part.round} onChange={(round) => edit({ round })} />
      </div>
      <Check label="Oval" checked={part.oval === true} onChange={(oval) => edit({ oval })} />
    </Card>
  );
}

const edges: readonly { edge: Edge; label: string; icon: ReactNode }[] = [
  { edge: "left", label: "Align left edges", icon: <AlignStartVertical size={19} /> },
  { edge: "centre", label: "Centre side to side", icon: <AlignCenterVertical size={19} /> },
  { edge: "right", label: "Align right edges", icon: <AlignEndVertical size={19} /> },
  { edge: "top", label: "Align top edges", icon: <AlignStartHorizontal size={19} /> },
  { edge: "middle", label: "Centre top to bottom", icon: <AlignCenterHorizontal size={19} /> },
  { edge: "bottom", label: "Align bottom edges", icon: <AlignEndHorizontal size={19} /> },
];

function Tool({ label, icon, onClick, disabled }: { label: string; icon: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="icon-button" aria-label={t(label)} title={t(label)} onClick={onClick} disabled={disabled}>
      {icon}
    </button>
  );
}

/** Where a part sits, for people who measure, and everything about its neighbours. */
export function PlaceCard({ parts }: { parts: readonly Part[] }) {
  const { act, plan } = useBench();
  const ids = useMemo(() => new Set(parts.map((part) => part.id)), [parts]);
  const all = (how: (design: Design) => Design, label?: string) => act.design(how, label);
  const [part] = parts;
  const single = parts.length === 1;
  const move = (patch: Partial<Part>) => all((design) => change(design, part.id, (one) => ({ ...one, ...patch }) as Part), `${part.id} ${Object.keys(patch).join(" ")}`);
  const flat = part.kind === "line" && part.w >= part.h;
  return (
    <Card title={single ? "Place" : "Line up"}>
      {single && (
        <div className="places">
          <NumberField label="From the left" unit="mm" step={0.5} digits={2} min={-500} max={1500} value={part.x} onChange={(x) => move({ x })} />
          <NumberField label="From the top" unit="mm" step={0.5} digits={2} min={-500} max={1500} value={part.y} onChange={(y) => move({ y })} />
          {part.kind === "line" ? (
            <NumberField label="Length" unit="mm" step={0.5} digits={2} min={0.5} max={1200} value={flat ? part.w : part.h} onChange={(length) => move(flat ? { w: length } : { h: length })} />
          ) : (
            <>
              <NumberField label="Width" unit="mm" step={0.5} digits={2} min={0.5} max={1200} value={part.w} onChange={(w) => move(part.kind === "code" && part.code === "qr" ? { w, h: w } : { w })} />
              <NumberField label="Height" unit="mm" step={0.5} digits={2} min={0.5} max={1200} value={part.h} onChange={(h) => move(part.kind === "code" && part.code === "qr" ? { h, w: h } : { h })} />
            </>
          )}
        </div>
      )}
      <div className="tool-row">
        {edges.map(({ edge, label, icon }) => (
          <Tool key={edge} label={label} icon={icon} onClick={() => all((design) => line(design, ids, edge))} />
        ))}
      </div>
      <div className="tool-row">
        <Tool label="Bring to the front" icon={<BringToFront size={19} />} onClick={() => all((design) => restack(design, ids, "front"))} />
        <Tool label="One step forward" icon={<ArrowUpToLine size={19} />} onClick={() => all((design) => restack(design, ids, "forward"))} />
        <Tool label="One step back" icon={<ArrowDownToLine size={19} />} onClick={() => all((design) => restack(design, ids, "backward"))} />
        <Tool label="Send to the back" icon={<SendToBack size={19} />} onClick={() => all((design) => restack(design, ids, "back"))} />
        {single && part.kind !== "line" && part.kind !== "box" && (
          <Tool
            label="Turn by a quarter"
            icon={<RotateCw size={19} />}
            onClick={() => {
              // The contents turn inside the frame, so the frame turns with them around its middle.
              const [w, h] = [part.h, part.w];
              move({ turn: (((part.turn ?? 0) + 90) % 360) as Turn, w, h, x: Number(Math.max(0, Math.min(plan.design.w - w, part.x + (part.w - w) / 2)).toFixed(2)), y: Number(Math.max(0, Math.min(plan.design.h - h, part.y + (part.h - h) / 2)).toFixed(2)) });
            }}
          />
        )}
        {single && part.kind === "line" && <Tool label="Turn by a quarter" icon={<RotateCw size={19} />} onClick={() => move({ w: part.h, h: part.w, x: Number((part.x + (part.w - part.h) / 2).toFixed(2)), y: Number((part.y + (part.h - part.w) / 2).toFixed(2)) })} />}
        {parts.length > 2 && (
          <>
            <Tool label="Same gaps side to side" icon={<AlignHorizontalSpaceAround size={19} />} onClick={() => all((design) => spread(design, ids, "x"))} />
            <Tool label="Same gaps top to bottom" icon={<AlignVerticalSpaceAround size={19} />} onClick={() => all((design) => spread(design, ids, "y"))} />
          </>
        )}
      </div>
    </Card>
  );
}
