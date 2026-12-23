"use client";
import { type CSSProperties, type ReactNode, useId, useState } from "react";
import { locale, t } from "@/i18n";
import { readLength, readNumber, readWhole } from "@/label/read";
import { figure } from "./words";
import "./controls.css";

const written = (value: number, digits: number) => new Intl.NumberFormat(locale(), { maximumFractionDigits: digits, useGrouping: false, numberingSystem: "latn" }).format(value);

type NumberProps = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Digits after the point. */
  digits?: number;
  unit?: string;
  onFocus?: () => void;
  className?: string;
};

/** A number with its unit. Arrow keys count up and down, Shift takes bigger steps. */
export function NumberField({ label, value, onChange, min = -1e9, max = 1e9, step = 1, digits = 1, unit, onFocus, className = "" }: NumberProps) {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const reading = (text: string) => (unit === "mm" ? readLength(text) : digits ? readNumber(text) : readWhole(text));
  const read = typed === null ? value : reading(typed);
  const wrong = read === undefined || read < min || read > max;
  const tidy = (next: number) => Number(Math.min(max, Math.max(min, next)).toFixed(digits));
  return (
    <div className={`field ${className}`}>
      <label htmlFor={id}>{label}</label>
      <span className="field-box" data-wrong={wrong ? "" : undefined}>
        <input
          id={id}
          inputMode={min < 0 || digits ? "decimal" : "numeric"}
          autoComplete="off"
          value={typed ?? written(value, digits)}
          aria-invalid={wrong || undefined}
          aria-describedby={wrong ? `${id}-help` : undefined}
          onFocus={(event) => {
            event.currentTarget.select();
            onFocus?.();
          }}
          onChange={(event) => {
            setTyped(event.target.value);
            const next = reading(event.target.value);
            if (next !== undefined && next >= min && next <= max) onChange(tidy(next));
          }}
          onBlur={() => {
            // A number beyond the limits becomes the limit itself.
            if (read !== undefined && wrong) onChange(tidy(read));
            setTyped(null);
          }}
          onKeyDown={(event) => {
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
            event.preventDefault();
            const by = (event.key === "ArrowUp" ? step : -step) * (event.shiftKey ? 10 : 1);
            setTyped(null);
            onChange(tidy((read ?? value) + by));
          }}
        />
        {unit && <i translate="no">{unit}</i>}
      </span>
      {wrong && (
        <small id={`${id}-help`} className="field-help" role="alert" translate="no">
          {t("From {min} to {max}", { min: figure(min, digits), max: figure(max, digits) })}
        </small>
      )}
    </div>
  );
}

/** A slider with its number beside it. */
export function SliderField({ label, value, onChange, min, max, step = 1 }: { label: string; value: number; onChange: (value: number) => void; min: number; max: number; step?: number }) {
  return (
    <div className="slider">
      <NumberField label={label} value={value} onChange={onChange} min={min} max={max} step={step} digits={0} />
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} style={{ "--part": (value - min) / (max - min) } as CSSProperties} onChange={(event) => onChange(Number(event.target.value))} />
    </div>
  );
}

type Option<T> = { value: T; label: string; icon?: ReactNode; /** A name nobody translates. */ plain?: boolean };
/** A few choices side by side, one of them on. */
export function Choice<T extends string | number>({ legend, value, options, onChange, quiet, className = "" }: { legend: string; value: T | null; options: readonly Option<T>[]; onChange: (value: T) => void; /** Read the legend out, but do not show it. */ quiet?: boolean; className?: string }) {
  const name = useId();
  return (
    <fieldset className={`choice ${className}`}>
      <legend className={quiet ? "unseen" : undefined}>{legend}</legend>
      <div>
        {options.map((option) => (
          <label key={option.value} title={option.icon ? t(option.label) : undefined}>
            <input type="radio" name={name} checked={value === option.value} onChange={() => onChange(option.value)} aria-label={option.icon ? t(option.label) : undefined} />
            <span translate={option.plain ? "no" : undefined}>{option.icon ?? option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Check({ label, checked, onChange, help }: { label: string; checked: boolean; onChange: (checked: boolean) => void; help?: string }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>
        {label}
        {help && <small>{help}</small>}
      </span>
    </label>
  );
}

export function Pick({ label, value, onChange, children, quiet }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode; quiet?: boolean }) {
  const id = useId();
  return (
    <div className="field pick-one">
      <label htmlFor={id} className={quiet ? "unseen" : undefined}>
        {label}
      </label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        {children}
      </select>
    </div>
  );
}

/** The inks on the shelf. Any other colour comes from the picker of the system. */
const inks = [
  { colour: "#1e1808", name: "Black" },
  { colour: "#c5321c", name: "Red" },
  { colour: "#f2c36b", name: "Amber" },
  { colour: "#1f6f4a", name: "Green" },
  { colour: "#1d4f91", name: "Blue" },
  { colour: "#8a8374", name: "Grey" },
  { colour: "#ffffff", name: "White" },
];

export function ColourField({ label, value, onChange, none }: { label: string; value: string | null; onChange: (value: string | null) => void; /** Offers "none" under this name. */ none?: string }) {
  const known = inks.some(({ colour }) => colour === value);
  return (
    <fieldset className="inks">
      <legend>{label}</legend>
      <div>
        {none && <button type="button" className="ink ink-none" aria-pressed={value === null} aria-label={t(none)} title={t(none)} onClick={() => onChange(null)} />}
        {inks.map(({ colour, name }) => (
          <button key={colour} type="button" className="ink" style={{ background: colour }} aria-pressed={value === colour} aria-label={t(name)} title={t(name)} onClick={() => onChange(colour)} />
        ))}
        <span className="ink ink-own" data-on={value !== null && !known ? "" : undefined} style={{ background: value !== null && !known ? value : undefined }}>
          <input type="color" aria-label={t("Another colour")} title={t("Another colour")} value={value ?? "#1e1808"} onChange={(event) => onChange(event.target.value)} />
        </span>
      </div>
    </fieldset>
  );
}
