"use client";
import { memo, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { canvasPen, fontsVersion, ruler, watchFonts } from "@/label/canvas";
import { drawLabel, type Ready, type Values } from "@/label/draw";
import { picturesVersion, watchPictures } from "@/label/pictures";

const zero = () => 0;
/** Changes when a typeface or a picture has arrived and labels have to be drawn again. */
export const useFonts = () => useSyncExternalStore(watchFonts, fontsVersion, zero);
export const usePictures = () => useSyncExternalStore(watchPictures, picturesVersion, zero);
const never = () => () => undefined;
/** False on the server and for the first moment in the browser, so that both begin with the same page. */
export const useAwake = () => useSyncExternalStore(never, () => true, () => false);
const useDrawing = typeof window === "undefined" ? useEffect : useLayoutEffect;

const most = 4096;
/** Sizes a canvas for this screen and gives its context in millimetres. */
export function millimetres(canvas: HTMLCanvasElement, w: number, h: number, scale: number): CanvasRenderingContext2D | null {
  const dots = Math.min(scale * Math.min(3, window.devicePixelRatio || 1), most / Math.max(w, h));
  const [width, height] = [Math.max(1, Math.round(w * dots)), Math.max(1, Math.round(h * dots))];
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const context = canvas.getContext("2d");
  context?.setTransform(width / w, 0, 0, height / h, 0, 0);
  context?.clearRect(0, 0, w, h);
  return context;
}

type Props = {
  ready: Ready;
  cells: readonly string[];
  number: string;
  /** Pixels on screen for each millimetre. */
  scale: number;
  leftwards?: boolean;
  className?: string;
};

/** One label, drawn by the same code that writes the PDF. */
export const LabelCanvas = memo(function LabelCanvas({ ready, cells, number, scale, leftwards, className }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const fonts = useFonts();
  const pictures = usePictures();
  const { w, h } = ready.design;
  // biome-ignore lint/correctness/useExhaustiveDependencies: fonts and pictures only say that it is time to draw again
  useDrawing(() => {
    if (!canvas.current || !(scale > 0)) return;
    const context = millimetres(canvas.current, w, h, scale);
    if (context) drawLabel(canvasPen(context), ready, { cells, number }, ruler, leftwards);
  }, [ready, cells, number, scale, leftwards, w, h, fonts, pictures]);
  // The words on it are in the table, the inspector or next to it, so it needs no text of its own.
  return <canvas ref={canvas} className={className} style={{ width: "100%", aspectRatio: `${w} / ${h}` }} />;
});

export type { Values };
