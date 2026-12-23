"use client";
import { type Key, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { rtl } from "@/i18n";
import { around, change, type Design, type Part, partOf, type Rect } from "@/label/design";
import type { Ready } from "@/label/draw";
import { partAt, partsIn } from "@/label/hit";
import { type Guide, type Handle, moveBox, sizeBox } from "@/label/snap";
import { LabelCanvas } from "@/ui/label-canvas";
import { useSize } from "@/ui/use-size";
import { figure, measure } from "@/ui/words";
import { useZooming } from "./zooming";
import "./stage.css";

type Shown = { cells: readonly string[]; number: string };
/** Lets the rest of the editor find a place on the label, for things that are dropped there. */
export type StageHandle = { placeAt: (x: number, y: number) => { x: number; y: number } | undefined };

type Props = {
  ready: Ready;
  /** The label in the middle at 0, and the ones around it. */
  labels: readonly { offset: number; key: Key; shown: Shown }[];
  /** Counts up when the roll moves on. */
  index: number;
  round: number;
  /** It is not clear yet what lies on the bench, so the label stays empty. */
  waiting: boolean;
  /** 1 fills the stage. */
  zoom: number;
  onZoom: (by: number) => void;
  onScale: (scale: number) => void;
  leftwards: boolean;
  selection: ReadonlySet<string>;
  /** Parts that will not come out right on this label. */
  marked: ReadonlySet<string>;
  /** This label is not printed. */
  dimmed: boolean;
  onSelect: (ids: ReadonlySet<string>) => void;
  /** The design while something is dragged, and null once that is over. */
  onLive: (design: Design | null) => void;
  onChange: (design: Design) => void;
  onLeaf: (by: number) => void;
  /** Somebody wants to write into the chosen part. */
  onWrite: () => void;
  hold: RefObject<StageHandle | null>;
};

type Press = { id: number; /** On the label, in mm. */ x: number; y: number; /** In the window. */ px: number; py: number; touch: boolean; add: boolean; from: Design };
type Gesture = Press & ({ kind: "press"; part?: Part } | { kind: "move"; ids: ReadonlySet<string> } | { kind: "size"; part: Part; handle: Handle } | { kind: "band" } | { kind: "swipe" } | { kind: "pan"; left: number; top: number });

const useDrawing = typeof window === "undefined" ? useEffect : useLayoutEffect;
const nobody: ReadonlySet<string> = new Set();
const tidy = (value: number) => Number(value.toFixed(2));
const quiet = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Lines are pulled at their ends, everything else at eight places. */
function handlesOf(part: Part, scale: number): Handle[] {
  if (part.kind === "line") return part.w >= part.h ? ["w", "e"] : ["n", "s"];
  const [w, h] = [part.w * scale, part.h * scale];
  return ["nw", "ne", "se", "sw", ...(w > 60 ? (["n", "s"] as const) : []), ...(h > 44 ? (["w", "e"] as const) : [])];
}
const keepsShape = (part: Part, handle: Handle) => (part.kind === "code" && part.code === "qr") || (part.kind === "picture" && handle.length === 2) || (part.kind === "box" && part.oval === true && Math.abs(part.w - part.h) < 0.05);

export function Stage({ ready, labels, index, round, waiting, zoom, onZoom, onScale, leftwards, selection, marked, dimmed, onSelect, onLive, onChange, onLeaf, onWrite, hold }: Props) {
  const { design } = ready;
  const { w, h } = design;
  const box = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const { width, height } = useSize(box);

  // The same numbers as in stage.css, which gives the label its place until this has run.
  const small = width < 620;
  const pad = small ? 13 : 24;
  const side = small ? 26 : Math.min(150, width * 0.1);
  const fit = width && !waiting ? Math.max(0.4, Math.min((width - 2 * side) / w, (height - 2 * pad - (small ? 22 : 56)) / h, 15)) : 0;
  const scale = fit * zoom;
  const zoomed = zoom > 1.001;
  const pitch = w * scale + (small ? 16 : 28);
  const way = rtl() ? -1 : 1;
  useEffect(() => onScale(scale), [onScale, scale]);

  const gesture = useRef<Gesture | null>(null);
  const live = useRef<Design | null>(null);
  const [guides, setGuides] = useState<readonly Guide[]>([]);
  const [band, setBand] = useState<Rect | null>(null);
  const [tag, setTag] = useState("");
  const [hover, setHover] = useState<string | null>(null);
  /** How far a finger has pulled the roll, in pixels. */
  const pulled = useRef(0);

  // The roll moves on: the new label slides into the middle from the side it came from.
  const now = labels.find(({ offset }) => offset === 0)?.key;
  const before = useRef({ index, now });
  useDrawing(() => {
    const by = index - before.current.index;
    // Copies and sorting move a label along the roll without anybody leafing.
    const other = now !== before.current.now;
    before.current = { index, now };
    const from = pulled.current + Math.sign(by) * Math.min(2, Math.abs(by)) * pitch * way;
    pulled.current = 0;
    if (!strip.current || !by || !other || quiet()) return;
    const run = strip.current.animate([{ transform: `translateX(${from}px)` }, { transform: "none" }], { duration: 230, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" });
    return () => run.cancel();
  }, [index, now]);

  const place = (x: number, y: number) => {
    const rect = label.current?.getBoundingClientRect();
    return rect && scale ? { x: (x - rect.left) / scale, y: (y - rect.top) / scale } : undefined;
  };
  useEffect(() => {
    hold.current = {
      placeAt: (x, y) => {
        const at = place(x, y);
        return at && at.x >= 0 && at.y >= 0 && at.x <= w && at.y <= h ? at : undefined;
      },
    };
  });

  const show = (next: Design) => {
    live.current = next;
    onLive(next);
  };
  const stop = () => {
    gesture.current = null;
    live.current = null;
    onLive(null);
    setGuides([]);
    setBand(null);
    setTag("");
    if (strip.current) strip.current.style.transform = "";
  };

  useZooming({ box, paper: label, scale, onZoom, onPinch: stop });

  // Escape takes back what is being dragged.
  const latest = useRef({ stop });
  useEffect(() => {
    latest.current = { stop };
  });
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !gesture.current) return;
      event.stopPropagation();
      event.preventDefault();
      latest.current.stop();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, []);

  const chosen = design.parts.filter((part) => selection.has(part.id));
  const single = chosen.length === 1 ? chosen[0] : undefined;

  const down = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || gesture.current) return;
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (target?.closest("button")) return;
    const at = place(event.clientX, event.clientY);
    if (!at) return;
    // Whatever was being written is finished now, and the keys belong to the label.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const touch = event.pointerType === "touch";
    const press: Press = { ...at, id: event.pointerId, px: event.clientX, py: event.clientY, touch, add: event.shiftKey || event.ctrlKey || event.metaKey, from: design };
    const handle = target?.dataset.grip as Handle | undefined;
    gesture.current = handle && single ? { ...press, kind: "size", part: single, handle } : { ...press, kind: "press", part: partAt(design, at.x, at.y, (touch ? 12 : 5) / scale, selection) };
    event.currentTarget.setPointerCapture(event.pointerId);
    setHover(null);
  };

  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    const now = gesture.current;
    if (!now) {
      if (event.pointerType !== "mouse") return;
      const at = place(event.clientX, event.clientY);
      setHover((at && partAt(design, at.x, at.y, 5 / scale, selection)?.id) ?? null);
      return;
    }
    if (event.pointerId !== now.id) return;
    const [px, py] = [event.clientX - now.px, event.clientY - now.py];
    let active: Gesture = now;
    if (now.kind === "press") {
      if (Math.hypot(px, py) < (now.touch ? 8 : 4)) return;
      const { part } = now;
      if (part && (!now.touch || selection.has(part.id))) {
        const ids = selection.has(part.id) ? selection : new Set([...(now.add ? selection : []), part.id]);
        if (ids !== selection) onSelect(ids);
        active = { ...now, kind: "move", ids };
      } else if (!now.touch) active = { ...now, kind: "band" };
      // A label that is larger than the screen is moved. One that fits makes room for the next.
      else active = zoomed && box.current ? { ...now, kind: "pan", left: box.current.scrollLeft, top: box.current.scrollTop } : { ...now, kind: "swipe" };
      gesture.current = active;
    }
    const { from } = now;
    const [dx, dy] = [px / scale, py / scale];
    const scene = (ids: ReadonlySet<string>) => ({ label: from, others: from.parts.filter((part) => !ids.has(part.id)), reach: 7 / scale, free: event.altKey });
    if (active.kind === "move") {
      const { ids } = active;
      const frame = around(from.parts.filter((part) => ids.has(part.id)));
      // With Shift, a part keeps to its row or its column.
      const [flat, tall] = event.shiftKey ? [Math.abs(px) >= Math.abs(py), Math.abs(px) < Math.abs(py)] : [true, true];
      const step = moveBox(frame, flat ? dx : 0, tall ? dy : 0, scene(ids));
      const [sx, sy] = [flat ? step.dx : 0, tall ? step.dy : 0];
      setGuides(step.guides.filter((guide) => (guide.axis === "x" ? flat : tall)));
      setTag(`${figure(frame.x + sx)}, ${figure(frame.y + sy)} mm`);
      show(change(from, ids, (part) => ({ ...part, x: tidy(part.x + sx), y: tidy(part.y + sy) })));
    } else if (active.kind === "size") {
      const { part, handle } = active;
      const sized = sizeBox(part, handle, dx, dy, scene(new Set([part.id])), keepsShape(part, handle) !== event.shiftKey, part.kind === "line" ? 0.5 : 1.5);
      const next = { x: tidy(sized.box.x), y: tidy(sized.box.y), w: tidy(sized.box.w), h: tidy(sized.box.h) };
      setGuides(sized.guides);
      setTag(part.kind === "line" ? `${figure(Math.max(next.w, next.h))} mm` : measure(next.w, next.h));
      show(change(from, part.id, (one) => ({ ...one, ...next })));
    } else if (active.kind === "band") {
      setBand({ x: now.x + Math.min(0, dx), y: now.y + Math.min(0, dy), w: Math.abs(dx), h: Math.abs(dy) });
    } else if (active.kind === "pan") {
      box.current?.scrollTo(active.left - px, active.top - py);
    } else if (active.kind === "swipe" && strip.current) {
      strip.current.style.transform = `translateX(${px}px)`;
    }
  };

  const up = (event: React.PointerEvent<HTMLDivElement>) => {
    const now = gesture.current;
    if (!now || event.pointerId !== now.id) return;
    const result = live.current;
    const caught = now.kind === "band" && band ? partsIn(design, band).map((part) => part.id) : [];
    stop();
    if (now.kind === "press") {
      if (!now.part) {
        if (!now.add) onSelect(nobody);
      } else if (now.add) {
        const next = new Set(selection);
        if (!next.delete(now.part.id)) next.add(now.part.id);
        onSelect(next);
      } else onSelect(new Set([now.part.id]));
    } else if (now.kind === "band") onSelect(new Set([...(now.add ? selection : []), ...caught]));
    else if (now.kind === "swipe") {
      const far = event.clientX - now.px;
      if (Math.abs(far) > 40) {
        pulled.current = far;
        onLeaf(far * way < 0 ? 1 : -1);
        // At the end of the roll nothing moves on, and the pull is over all the same.
        requestAnimationFrame(() => {
          pulled.current = 0;
        });
      }
    } else if (result) onChange(result);
  };

  const at = ({ x, y, w: wide, h: high }: Rect) => ({ left: x * scale, top: y * scale, width: wide * scale, height: high * scale });
  const frame = chosen.length > 1 ? around(chosen) : single;
  const hovered = hover && !selection.has(hover) ? partOf(design, hover) : undefined;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a drawing surface for the pointer. The list of parts and the fields beside it do the same with the keyboard.
    <div
      ref={box}
      className="stage"
      data-hold={selection.size ? "" : undefined}
      data-zoomed={zoomed ? "" : undefined}
      // Zoomed in, the arrow keys scroll the label once it has the focus.
      tabIndex={zoomed ? 0 : undefined}
      style={{ cursor: hover ? "move" : undefined }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={stop}
      onPointerLeave={() => setHover(null)}
      onDoubleClick={() => {
        if (single?.kind === "text" || single?.kind === "code") onWrite();
      }}
    >
      <div className="stage-room" style={{ minWidth: w * scale + 2 * side * Math.min(1, zoom), minHeight: h * scale + 2 * pad + 12 }}>
        <div ref={strip} className="stage-strip" style={scale ? { width: w * scale, height: h * scale } : undefined}>
          {labels.map(({ offset, key, shown }) => (
            <div key={key} className="stage-unit" style={{ "--at": offset * way } as React.CSSProperties}>
              <div ref={offset ? undefined : label} className="stage-label" data-now={offset ? undefined : ""} data-dimmed={!offset && dimmed ? "" : undefined} style={scale ? { borderRadius: Math.min(round, 6) * scale } : undefined}>
                <LabelCanvas ready={ready} cells={shown.cells} number={shown.number} scale={scale} leftwards={leftwards} />
              </div>
              <i className="stage-mark" />
            </div>
          ))}
          <div className="stage-hands" aria-hidden="true">
            {design.parts.map((part) => marked.has(part.id) && <div key={part.id} className="hand-mark" style={at(part)} />)}
            {hovered && <div className="hand-over" style={at(hovered)} />}
            {chosen.length > 1 && chosen.map((part) => <div key={part.id} className="hand-over" style={at(part)} />)}
            {guides.map((guide) => (
              <div key={guide.axis} className="hand-guide" style={guide.axis === "x" ? { left: guide.at * scale, top: guide.from * scale - 12, height: (guide.to - guide.from) * scale + 24, width: 0 } : { top: guide.at * scale, left: guide.from * scale - 12, width: (guide.to - guide.from) * scale + 24, height: 0 }} />
            ))}
            {frame && (
              <div className="hand-frame" style={at(frame)}>
                {single && handlesOf(single, scale).map((handle) => <span key={handle} className="hand-grip" data-grip={handle} />)}
                {tag && <b className="hand-tag">{tag}</b>}
              </div>
            )}
            {band && <div className="hand-band" style={at(band)} />}
          </div>
        </div>
      </div>
    </div>
  );
}
