"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/use-locale";
import { defaults, pageCanvas, printSettings, sampleData } from "../tool/print";
import { product } from "./product";

export function SamplePreview() {
  const lang = useLocale();
  const [preview, setPreview] = useState<{ lang: string; src: string }>();

  useEffect(() => {
    if (lang === "en") return;
    let active = true;
    const canvas = document.createElement("canvas");
    const settings = printSettings(defaults, lang);
    const { rows } = sampleData(lang);
    // First paint requests the same fonts as the editor. Capture after load.
    pageCanvas(canvas, rows, settings, 0, 4);
    document.fonts.ready.then(() => {
      if (!active) return;
      pageCanvas(canvas, rows, settings, 0, 4);
      setPreview({ lang, src: canvas.toDataURL("image/png") });
    });
    return () => {
      active = false;
    };
  }, [lang]);

  return (
    <img
      src={preview?.lang === lang ? preview.src : "/example.jpg"}
      alt={product.headline}
      width="637"
      height="902"
      fetchPriority="high"
    />
  );
}
