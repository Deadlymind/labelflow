"use client";
import { t } from "@/i18n";

const limits = { low: 150, high: 520 };
export const usualHeight = 250;

/** Gives the table more or less of the window. */
export function Divider({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const set = (next: number) => onChange(Math.round(Math.min(limits.high, Math.max(limits.low, next))));
  return (
    // biome-ignore lint/a11y/useSemanticElements: a separator that can be moved is not a line between paragraphs
    <div
      className="divider"
      role="separator"
      aria-orientation="horizontal"
      aria-label={t("Height of the table")}
      aria-valuenow={value}
      aria-valuemin={limits.low}
      aria-valuemax={limits.high}
      tabIndex={0}
      onKeyDown={(event) => {
        const by = { ArrowUp: 24, ArrowDown: -24 }[event.key];
        if (!by) return;
        event.preventDefault();
        event.stopPropagation();
        set(value + by);
      }}
      onDoubleClick={() => onChange(usualHeight)}
      onPointerDown={(event) => {
        event.preventDefault();
        const from = { y: event.clientY, value };
        const bar = event.currentTarget;
        bar.setPointerCapture(event.pointerId);
        const move = (now: PointerEvent) => set(from.value + from.y - now.clientY);
        const end = () => {
          bar.removeEventListener("pointermove", move);
          bar.removeEventListener("pointerup", end);
          bar.removeEventListener("pointercancel", end);
        };
        bar.addEventListener("pointermove", move);
        bar.addEventListener("pointerup", end);
        bar.addEventListener("pointercancel", end);
      }}
    />
  );
}
