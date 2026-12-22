"use client";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { split, widthOf } from "./headline";
import "./stickers.css";

const lean = ["-2.2deg", "1.4deg", "-1deg", "2deg"];

/** A page heading printed on labels that stick over each other. */
export function Stickers({ text, count = 3, className = "" }: { text: string; count?: number; className?: string }) {
  const language = useLocale();
  const labels = split(t(text), count, language);
  return (
    <h1 className={`stickers ${className}`} translate="no" style={{ "--longest": Math.max(...labels.map(widthOf)).toFixed(2) } as React.CSSProperties}>
      {labels.map((label, index) => (
        <span key={label}>
          <span className="sticker" style={{ rotate: lean[index % lean.length] }}>
            {label}
          </span>{" "}
        </span>
      ))}
    </h1>
  );
}
