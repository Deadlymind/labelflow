"use client";
import { BookmarkPlus, ChevronLeft, Copy, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { plural, rtl, t } from "@/i18n";
import { toast } from "@/kit";
import { bind, duplicate, type Part, remove, resize } from "@/label/design";
import { prepare, type Ready, type Values } from "@/label/draw";
import { pictureOf, restorePictures } from "@/label/pictures";
import { placesOn } from "@/label/stock";
import { templates } from "@/label/templates";
import { LabelCanvas } from "@/ui/label-canvas";
import { measure } from "@/ui/words";
import { useLocale } from "@/use-locale";
import { useBench } from "./bench";
import { Card, PartCard, PlaceCard } from "./part-cards";
import { toolOf, tools } from "./parts";
import { designOf, startWith } from "./project";
import { putBack, type SavedDesign, without } from "./shelf";

const none: ReadonlySet<string> = new Set();

/** What can be changed about the thing in front: the whole label, or the parts that are chosen on it. */
export function Inspector() {
  const { design, selection } = useBench();
  const chosen = design.parts.filter((part) => selection.has(part.id));
  if (!chosen.length) return <WholeLabel />;
  return (
    <>
      <PartsHead parts={chosen} />
      {chosen.length === 1 && <PartCard key={chosen[0].id} part={chosen[0]} />}
      <PlaceCard parts={chosen} />
    </>
  );
}

function PartsHead({ parts }: { parts: readonly Part[] }) {
  const { act, plan, select } = useBench();
  const ids = new Set(parts.map((part) => part.id));
  const { icon: Icon, name } = tools[toolOf(parts[0])];
  return (
    <div className="parts-head">
      <button type="button" className="icon-button" aria-label={t("Back to the whole label")} title={t("Back to the whole label")} onClick={() => select(none)}>
        <ChevronLeft className="flip" size={22} aria-hidden="true" />
      </button>
      {parts.length === 1 && <Icon size={21} strokeWidth={2.25} aria-hidden="true" />}
      <h3>{parts.length === 1 ? name : plural(parts.length, "{count} part", "{count} parts")}</h3>
      <button
        type="button"
        className="icon-button"
        aria-label={t("Duplicate")}
        title={t("Duplicate")}
        onClick={() => {
          const copy = duplicate(plan.design, ids);
          act.design(() => copy.design);
          select(new Set(copy.ids));
        }}
      >
        <Copy size={19} aria-hidden="true" />
      </button>
      <button type="button" className="icon-button" aria-label={t("Delete")} title={t("Delete")} onClick={() => act.design((design) => remove(design, ids))}>
        <Trash2 size={19} aria-hidden="true" />
      </button>
    </div>
  );
}

/** A design in small, with the row that is in front. */
function Tile({ ready, values, name, own, on, onClick }: { ready: Ready; values: Values; name: string; own?: boolean; on: boolean; onClick: () => void }) {
  const { w, h } = ready.design;
  const scale = Math.min(110 / w, 76 / h);
  return (
    <button type="button" className="tile" aria-pressed={on} onClick={onClick}>
      <span className="tile-ground">
        <span className="tile-label" style={{ width: w * scale, height: h * scale }}>
          <LabelCanvas ready={ready} cells={values.cells} number={values.number} scale={scale} leftwards={rtl()} />
        </span>
      </span>
      <span data-user-content={own ? "" : undefined} translate="no">
        {name}
      </span>
    </button>
  );
}

function WholeLabel() {
  const language = useLocale();
  const { act, plan, project, design, values, select, undo, open, go, designs, keepDesigns, checks } = useBench();
  const { table } = plan;
  // Every design as it would look with this table on this sheet.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only what changes the looks of a template counts
  const starts = useMemo(
    () =>
      templates.map((id) => {
        const drawn = designOf(startWith(project, id));
        return { id, name: drawn.name, ready: prepare(drawn, table.columns) };
      }),
    [project.table, project.stock, project.chosen, table, language],
  );
  const kept = useMemo(
    () =>
      designs.map((saved) => {
        const { w, h } = project.stock;
        const cells = table.rows.slice(0, 60).map((row) => row.cells);
        return { saved, ready: prepare(resize(bind(saved.design, table.columns, cells).design, w, h), table.columns) };
      }),
    [designs, project.stock, table],
  );

  const put = (name: string, change: () => void) => {
    const mine = typeof project.design !== "string" && project.design.parts.length > 0;
    change();
    select(none);
    // Only when there was something of the visitor's own that has gone.
    if (mine) toast.info(t("The label starts again with “{name}”.", { name }), { id: "design", action: { label: t("Undo"), onClick: undo } });
  };
  const apply = async ({ name, pictures }: SavedDesign, ready: Ready) => {
    await restorePictures(pictures, "free");
    put(name, () => act.design(() => ready.design));
  };
  const forget = (saved: SavedDesign) => {
    void keepDesigns(without(saved));
    toast.info(t("Deleted “{name}”.", { name: saved.name }), { id: "design", action: { label: t("Undo"), onClick: () => void keepDesigns(putBack(saved, designs.indexOf(saved))) } });
  };
  const flawed = new Set(checks.list.map(({ finding }) => finding.part));
  return (
    <>
      <Card
        title="Designs"
        tools={
          design.parts.length > 0 && (
            <button type="button" className="text-button" onClick={() => open({ kind: "design" })}>
              <BookmarkPlus size={18} aria-hidden="true" />
              <span>Save this one</span>
            </button>
          )
        }
      >
        <div className="tiles">
          {kept.map(({ saved, ready }) => (
            <div key={saved.id} className="tile-own">
              <Tile ready={ready} values={values} name={saved.name} own on={false} onClick={() => void apply(saved, ready)} />
              <button type="button" className="icon-button" aria-label={t("Delete “{name}”", { name: saved.name })} title={t("Delete “{name}”", { name: saved.name })} onClick={() => forget(saved)}>
                <Trash2 size={16} aria-hidden="true" />
              </button>
            </div>
          ))}
          {starts.map(({ id, name, ready }) => (
            <Tile key={id} ready={ready} values={values} name={name} on={project.design === id} onClick={() => put(name, () => act.template(id))} />
          ))}
        </div>
      </Card>
      {design.parts.length > 0 && (
        <Card title="On this label">
          <ul className="parts">
            {design.parts.toReversed().map((part) => {
              const { icon: Icon, name } = tools[toolOf(part)];
              const says = wordsOf(part);
              return (
                <li key={part.id}>
                  <button type="button" data-flawed={flawed.has(part.id) ? "" : undefined} onClick={() => select(new Set([part.id]))}>
                    <Icon size={18} aria-hidden="true" />
                    {says ? <span data-user-content="">{says}</span> : <span>{name}</span>}
                    {part.kind === "box" && part.fill && <i style={{ background: part.fill }} />}
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      <Card title="Size">
        <p>
          <span translate="no">{measure(project.stock.w, project.stock.h)}</span>
          {project.stock.kind === "roll" ? <span>One label after the other, from a roll</span> : <span translate="no">{plural(placesOn(project.stock), "{count} on a sheet", "{count} on a sheet")}</span>}
        </p>
        <button type="button" className="btn small second" onClick={() => go("sheet")}>
          Choose the sheet
        </button>
      </Card>
    </>
  );
}

const wordsOf = (part: Part): string => {
  if (part.kind === "text" || part.kind === "code") return part.text.replace(/\s+/g, " ").trim();
  if (part.kind === "picture") return part.from ? `{${part.from}}` : (pictureOf(part.picture)?.name ?? "");
  return "";
};
