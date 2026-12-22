"use client";
import { useEffect, useLayoutEffect, useRef } from "react";
import type { Ready } from "@/label/draw";
import { LabelCanvas } from "@/ui/label-canvas";
import { useSize } from "@/ui/use-size";
import { bent, endOf, outline, radius, turned } from "./roll";
import "./press.css";

type Printed = { id: number; cells: readonly string[]; number: string };

const useDrawing = typeof window === "undefined" ? useEffect : useLayoutEffect;
/** Lengths on the machine, in mm: the strip, the gap between two labels, the first label edge. */
const thick = 66;
const gap = 4;
const edge = 4.5;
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
  const labels = useRef<SVGPathElement>(null);
  const marks = useRef<SVGPathElement>(null);
  const notch = useRef<SVGCircleElement>(null);
  const mm = useSize(ruler).width / 100;
  const place = useRef(count);
  const target = useRef(count);

  useDrawing(() => {
    target.current = count;
    if (!mm || !root.current) return;
    const reach = Number(getComputedStyle(root.current).getPropertyValue("--reach"));
    const paint = () => {
      // Every label sits at its place for `count`. What is still to come moves them all towards the roll.
      const ahead = (target.current - place.current) * pitch;
      const step = ahead % pitch;
      if (inked.current) inked.current.style.transform = `translateX(${ahead * mm}px)`;
      if (flat.current) flat.current.style.transform = `translateX(${step * mm}px)`;
      const starts = [1, 2, 3].map((unit) => rest + unit * pitch + step - reach);
      labels.current?.setAttribute("d", starts.map((start) => bent(start + 1, start + w - 1, edge + 1, edge + h - 1)).join(""));
      marks.current?.setAttribute("d", starts.map((start) => bent(start + w + 0.6, start + w + 3.4, thick - 6.8, thick - 0.8)).join(""));
      const { x, y } = turned(place.current * pitch, thick, 0.4);
      notch.current?.setAttribute("cx", x.toFixed(2));
      notch.current?.setAttribute("cy", y.toFixed(2));
    };
    // Somebody who asked for less motion sees the result at once. After a long pause only the last labels run through.
    place.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? count : Math.max(place.current, count - 4);
    paint();
    let frame = 0;
    let last = 0;
    const run = (now: number) => {
      const time = last ? Math.min(50, now - last) : 16;
      last = now;
      const left = target.current - place.current;
      place.current = Math.min(target.current, place.current + (time / pace) * Math.max(1, left));
      paint();
      if (place.current < target.current) frame = requestAnimationFrame(run);
    };
    if (place.current < count) frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
  }, [count, mm, pitch, w, h, rest]);

  const at = (units: number) => `calc(${(rest + units * pitch).toFixed(2)} * var(--mm))`;
  const box = { width: `calc(${w} * var(--mm))`, height: `calc(${h} * var(--mm))` };
  const shade = (from: number, to: number) => bent((from * Math.PI * radius) / 180, (to * Math.PI * radius) / 180, 0, thick);
  return (
    <div className="press" ref={root}>
      <div className="press-strip" aria-hidden="true">
        <div className="press-shadow" />
        <svg className="press-roll" viewBox={`${-radius} 0 ${2 * radius} ${thick}`} aria-hidden="true">
          <clipPath id="press-outline">
            <path d={outline(thick)} />
          </clipPath>
          <rect className="press-stick" x={-6} y={-13} width={12} height={40} rx={1.5} />
          <path className="press-body" d={outline(thick)} />
          <path ref={labels} className="press-turn" clipPath="url(#press-outline)" />
          <path ref={marks} className="press-mark" />
          <path className="press-shade" d={shade(38, 90)} />
          <path className="press-shade" d={shade(58, 90)} />
          <path className="press-shade" d={shade(74, 90)} />
          <ellipse className="press-end" {...endOf(thick, 1)} />
          {[0.94, 0.86, 0.78, 0.7, 0.62, 0.54].map((part) => (
            <ellipse key={part} className="press-ring" {...endOf(thick, part)} />
          ))}
          <ellipse className="press-tube" {...endOf(thick, 0.46)} />
          <ellipse className="press-hole" {...endOf(thick, 0.34)} />
          <circle ref={notch} className="press-hole" r={1.3} />
          <rect className="press-stick" x={-6} y={thick + 8} width={12} height={18} rx={1.5} />
        </svg>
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
        <div className="press-ruler" ref={ruler} />
      </div>
      <div className="press-head">
        <div className="press-case" aria-hidden="true" translate="no">
          <span>LabelFlow</span>
        </div>
        {children}
      </div>
    </div>
  );
}
