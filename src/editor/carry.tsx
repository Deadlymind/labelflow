"use client";
import { type ReactNode, type RefObject, useState } from "react";
import type { Tool } from "./parts";
import type { StageHandle } from "./stage";

/** Something that is carried from a list onto the label. */
export type Load = { tool: Tool; name: string; column?: string };
type Ghost = { load: Load; x: number; y: number; at?: { x: number; y: number } };

/** Lets people pull tools and columns onto the label. With a finger, a tap does the same, so that lists still scroll. */
export function useCarry(hold: RefObject<StageHandle | null>, drop: (load: Load, at: { x: number; y: number }) => void, say: (load: Load, at?: { x: number; y: number }) => string) {
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const start = (load: Load) => (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || event.pointerType === "touch") return;
    const from = { x: event.clientX, y: event.clientY };
    let carrying = false;
    const move = (now: PointerEvent) => {
      if (!carrying && Math.hypot(now.clientX - from.x, now.clientY - from.y) < 6) return;
      carrying = true;
      setGhost({ load, x: now.clientX, y: now.clientY, at: hold.current?.placeAt(now.clientX, now.clientY) });
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("keydown", key, true);
      setGhost(null);
    };
    const up = (now: PointerEvent) => {
      end();
      if (!carrying) return;
      // The click that would follow belongs to the drag, not to the button.
      const swallow = (click: MouseEvent) => {
        click.stopPropagation();
        click.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, true));
      const at = hold.current?.placeAt(now.clientX, now.clientY);
      if (at) drop(load, at);
    };
    const key = (press: KeyboardEvent) => {
      if (press.key !== "Escape") return;
      press.stopPropagation();
      end();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", end);
    window.addEventListener("keydown", key, true);
  };
  const shadow: ReactNode = ghost && (
    <div className="ghost" data-over={ghost.at ? "" : undefined} style={{ left: ghost.x, top: ghost.y }} aria-hidden="true" translate="no">
      {say(ghost.load, ghost.at)}
    </div>
  );
  return { start, shadow };
}
