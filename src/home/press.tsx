"use client";
import { useEffect, useLayoutEffect, useRef } from "react";
import type { Ready } from "@/label/draw";
import { LabelCanvas } from "@/ui/label-canvas";
import { useSize } from "@/ui/use-size";
import "./press.css";

export type Printed = { id: number; cells: readonly string[]; number: string };

const useDrawing = typeof window === "undefined" ? useEffect : useLayoutEffect;
/** Lengths on the machine, in mm. */
const gap = 4;
const radius = 38;
/** Time for one label, in ms. */
const pace = 360;

type Props = {
  ready: Ready;
  /** The last few labels, oldest first. The last one lies right after the print head. */
  printed: readonly Printed[];
  /** How many labels have left the machine. */
  count: number;
  leftwards: boolean;
  children: React.ReactNode;
};

/** A roll of labels that runs through a print head. */
export function Press({ ready, printed, count, leftwards, children }: Props) {
  const { w, h } = ready.design;
  const pitch = w + gap;
  // The label after the head rests 14 mm away from it, so it can be read completely.
  const rest = -(14 + w);
  const root = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLDivElement>(null);
  const flat = useRef<HTMLDivElement>(null);
  const inked = useRef<HTMLDivElement>(null);
  const curve = useRef<HTMLDivElement>(null);
  const mm = useSize(ruler).width / 100;
  const place = useRef(count);
  const target = useRef(count);
  const frame = useRef(0);

  useDrawing(() => {
    target.current = count;
    if (!mm || !root.current) return;
    const reach = Number(getComputedStyle(root.current).getPropertyValue("--reach"));
    const paint = () => {
      // Every label sits at its place for `count`. What is still to come moves them all to the right.
      const ahead = (target.current - place.current) * pitch * mm;
      const step = ahead % (pitch * mm);
      if (inked.current) inked.current.style.transform = `translateX(${ahead}px)`;
      if (flat.current) flat.current.style.transform = `translateX(${step}px)`;
      const roll = curve.current;
      if (!roll) return;
      // On the roll the paper bends away, so equal lengths look shorter towards the edge.
      const R = radius * mm;
      const bend = (at: number) => R * Math.sin(Math.min(Math.PI / 2, Math.max(0, at / R)));
      const first = (rest - reach + pitch) * mm;
      for (const [index, child] of [...roll.children].entries()) {
        const unit = Math.floor(index / 2);
        const from = first + unit * pitch * mm + step + (index % 2 ? w * mm + 0.6 * mm : 0);
        const to = from + (index % 2 ? 2.8 * mm : w * mm);
        const [left, right] = [bend(from), bend(to)];
        const style = (child as HTMLElement).style;
        style.transform = `translateX(${left}px)`;
        style.width = `${Math.max(0, right - left)}px`;
        style.visibility = right - left > 0.5 ? "visible" : "hidden";
      }
    };
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    cancelAnimationFrame(frame.current);
    if (still) place.current = count;
    // After a long pause in another tab, only the last labels run through.
    place.current = Math.max(place.current, count - 4);
    paint();
    let last = 0;
    const run = (now: number) => {
      const time = last ? Math.min(50, now - last) : 16;
      last = now;
      const left = target.current - place.current;
      place.current = Math.min(target.current, place.current + (time / pace) * Math.max(1, left));
      paint();
      if (place.current < target.current) frame.current = requestAnimationFrame(run);
    };
    if (place.current < count) frame.current = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame.current);
  }, [count, mm, pitch, w, rest]);

  const at = (units: number) => `calc(${(rest + units * pitch).toFixed(2)} * var(--mm))`;
  const box = { width: `calc(${w} * var(--mm))`, height: `calc(${h} * var(--mm))` };
  return (
    <div className="press" ref={root}>
      <div className="press-strip" aria-hidden="true">
        <div className="press-shadow" />
        <div className="press-core" />
        <div className="press-liner" />
        <div className="press-flat">
          <div ref={flat}>
            {[-4, -3, -2, -1, 0, 1, 2, 3].map((unit) => (
              <div key={unit} className="press-blank" style={{ left: at(unit), ...box }} />
            ))}
          </div>
        </div>
        <div className="press-ink">
          <div ref={inked}>
            {printed.map(({ id, cells, number }) => (
              <div key={id} className="press-label" style={{ left: at(id - count + 1), ...box }}>
                <LabelCanvas ready={ready} cells={cells} number={number} scale={mm} leftwards={leftwards} />
              </div>
            ))}
          </div>
        </div>
        <div className="press-roll">
          <div ref={curve}>
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <i key={index} className={index % 2 ? "press-mark" : "press-turn"} />
            ))}
          </div>
        </div>
        <div className="press-ruler" ref={ruler} />
      </div>
      <div className="press-head">
        <span className="press-name" aria-hidden="true" translate="no">
          LabelFlow
        </span>
        {children}
      </div>
    </div>
  );
}
