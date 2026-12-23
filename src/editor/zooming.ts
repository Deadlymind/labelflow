import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";

/** A place on the paper, from 0 to 1, and where in the window it belongs. */
type Grip = { u: number; v: number; x: number; y: number };
type Props = {
  /** What scrolls once there is more than it can show. */
  box: RefObject<HTMLElement | null>;
  /** What becomes larger and smaller in it. */
  paper: RefObject<HTMLElement | null>;
  /** Pixels for each millimetre. */
  scale: number;
  /** By which factor the scale should change. */
  onZoom: (by: number) => void;
  /** Two fingers are down, so whatever one of them has begun is over. */
  onPinch?: () => void;
};

const useDrawing = typeof window === "undefined" ? useEffect : useLayoutEffect;
const apart = ([a, b]: TouchList) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
const between = ([a, b]: TouchList) => ({ x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 });

/**
 * Two fingers, or Ctrl with the wheel, zoom at the place they are at, and two fingers move the paper as well.
 * With the buttons, the middle of the view stays where it is.
 */
export function useZooming({ box, paper, scale, onZoom, onPinch }: Props): void {
  const held = useRef<Grip | null>(null);
  const letGo = useRef<number | undefined>(undefined);
  const middle = useRef<Pick<Grip, "u" | "v"> | null>(null);
  const latest = useRef({ onZoom, onPinch });
  useEffect(() => {
    latest.current = { onZoom, onPinch };
  });

  const tools = useRef({
    /** For the next scale. At the largest and the smallest one there is none, and later on nobody means this place any more. */
    hold: (grip: Grip | null) => {
      held.current = grip;
      window.clearTimeout(letGo.current);
      letGo.current = window.setTimeout(() => {
        held.current = null;
      }, 200);
    },
    grip: (x: number, y: number): Grip | null => {
      const rect = paper.current?.getBoundingClientRect();
      return rect?.width && rect.height ? { x, y, u: (x - rect.left) / rect.width, v: (y - rect.top) / rect.height } : null;
    },
    centre: () => {
      const rect = box.current?.getBoundingClientRect();
      return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : { x: 0, y: 0 };
    },
    /** Scrolls until the place on the paper is where it belongs. */
    bring: ({ u, v, x, y }: Grip) => {
      const rect = paper.current?.getBoundingClientRect();
      if (!box.current || !rect) return;
      box.current.scrollLeft += rect.left + u * rect.width - x;
      box.current.scrollTop += rect.top + v * rect.height - y;
    },
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: only another scale moves the paper
  useDrawing(() => {
    const { grip, centre, bring } = tools.current;
    const at = centre();
    const keep = held.current ?? (middle.current && { ...middle.current, ...at });
    held.current = null;
    if (keep) bring(keep);
    middle.current = grip(at.x, at.y);
  }, [scale]);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const { hold, grip, centre, bring } = tools.current;
    let fingers: { apart: number; at: Grip } | null = null;
    const scrolled = () => {
      const at = centre();
      middle.current = grip(at.x, at.y);
    };
    const start = (event: TouchEvent) => {
      fingers = null;
      if (event.touches.length !== 2) return;
      const { x, y } = between(event.touches);
      const at = grip(x, y);
      if (!at) return;
      event.preventDefault();
      fingers = { apart: apart(event.touches), at };
      latest.current.onPinch?.();
    };
    const move = (event: TouchEvent) => {
      if (!fingers || event.touches.length !== 2) return;
      event.preventDefault();
      const now = apart(event.touches);
      const at = { ...fingers.at, ...between(event.touches) };
      // At once for the scale there is, and once more as soon as there is another one.
      bring(at);
      hold(at);
      if (now > 10 && fingers.apart > 10) latest.current.onZoom(now / fingers.apart);
      fingers = { apart: now, at: fingers.at };
    };
    const end = () => {
      fingers = null;
    };
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      hold(grip(event.clientX, event.clientY));
      latest.current.onZoom(Math.exp(-event.deltaY / 240));
    };
    element.addEventListener("scroll", scrolled, { passive: true });
    element.addEventListener("touchstart", start, { passive: false });
    element.addEventListener("touchmove", move, { passive: false });
    element.addEventListener("touchend", end);
    element.addEventListener("touchcancel", end);
    element.addEventListener("wheel", wheel, { passive: false });
    return () => {
      element.removeEventListener("scroll", scrolled);
      element.removeEventListener("touchstart", start);
      element.removeEventListener("touchmove", move);
      element.removeEventListener("touchend", end);
      element.removeEventListener("touchcancel", end);
      element.removeEventListener("wheel", wheel);
    };
  }, [box]);
}
