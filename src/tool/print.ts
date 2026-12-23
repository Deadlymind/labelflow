import { rtl, t } from "@/i18n";
import { example, layout, mergeLine, type Stock, type Style } from "./labels";

export const defaults = {
  kind: "Badges" as Style,
  letter: false,
  margin: 10,
  gap: 4,
  accent: "#245cc4",
  slots: [0, 1, 2],
  patterns: ["{1} {2}", "", ""],
  format: "free" as Stock,
  serial: true,
  copies: 1,
  borders: true,
  offset: 0,
};
// Missing values follow the locale. Even an intentionally cleared field
// counts as an edit, and must survive a language switch.
export type Settings = typeof defaults & {
  event?: string;
  award?: string;
  recipient?: string;
};

export function printSettings(config: Settings, lang: string) {
  return {
    ...config,
    lang,
    rtl: rtl(),
    event: config.event ?? t("CREATIVE ASSEMBLY") + "   /   26",
    award: config.award ?? t("Certificate of recognition"),
    recipient: config.recipient ?? t("Presented to"),
  };
}

// This function only accepts the built-in fixture, never spreadsheet values.
export function sampleData(lang: string) {
  if (lang === "en") return example;
  return {
    ...example,
    headers: example.headers.map((name) => t(name)),
    rows: example.rows.map((row) => row.map((value) => t(value))),
  };
}

export function pageCanvas(
  c: HTMLCanvasElement,
  rows: string[][],
  s: ReturnType<typeof printSettings>,
  index: number,
  res: number,
) {
  const m = layout(s.kind, s.letter, s.margin, s.gap, s.format);
  c.width = Math.round(m.width * res);
  c.height = Math.round(m.height * res);
  c.lang = s.lang;
  c.dir = s.rtl ? "rtl" : "ltr";
  const ctx = c.getContext("2d")!;
  ctx.scale(res, res);
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, m.width, m.height);
  const { cellW: w, cellH: h, count } = m;
  for (let i = 0; i < count; i++) {
    const n = Math.floor((index * count + i - s.offset) / s.copies);
    if (!rows[n]) continue;
    const [title, line, tag] = s.slots.map((v, j) =>
      v === -2 ? mergeLine(s.patterns[j], rows[n]) : rows[n][v] || "",
    );
    const { x, y } = m.xy(i);
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    const rect = (x: number, y: number, w: number, h: number, col: string) => {
      ctx.fillStyle = col;
      ctx.fillRect(s.rtl ? m.cellW - x - w : x, y, w, h);
    };
    const text = (
      txt: string,
      x: number,
      y: number,
      f: number,
      col: string,
      weight = 500,
      align: CanvasTextAlign = "left",
      max = w * 0.84,
      font = "DM Sans Variable",
    ) => {
      ctx.fillStyle = col;
      // Mirror the design inside each cell, while keeping the physical
      // slot order and the reading direction of imported text intact.
      const first = txt.match(/\p{L}/u)?.[0];
      const rightToLeft = first
        ? /[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(first)
        : s.rtl;
      ctx.direction = rightToLeft ? "rtl" : "ltr";
      ctx.textAlign = align;
      if (s.rtl && align !== "center") {
        ctx.textAlign = align === "left" ? "right" : "left";
      }
      ctx.font = `${weight} ${h * f}px "${font}","Loadout Script",sans-serif`;
      ctx.fillText(txt, (s.rtl ? 1 - x : x) * w, y * h, max);
    };
    if (s.kind === "Badges") {
      rect(0, 0, w, h * 0.235, s.accent);
      for (let j = 0; j < 4; j++) {
        ctx.beginPath();
        ctx.arc(
          w * (s.rtl ? 0.11 : 0.89),
          h * 0.114,
          h * (0.035 + j * 0.021),
          0,
          7,
        );
        ctx.strokeStyle = "#ffffffaa";
        ctx.lineWidth = 0.55;
        ctx.stroke();
      }
      text(s.event, 0.066, 0.151, 0.062, "#fff", 700, "left", w * 0.71);
      text(
        title,
        0.066,
        0.49,
        0.132,
        "#171d2a",
        740,
        "left",
        w * 0.87,
        "Space Grotesk Variable",
      );
      text(line, 0.066, 0.621, 0.077, "#495566");
      rect(w * 0.066, h * 0.74, w * 0.866, 0.23, "#dfdfdf");
      text(
        tag.toLocaleUpperCase(s.lang),
        0.066,
        0.895,
        0.069,
        s.accent,
        730,
        "left",
        w * 0.66,
      );
      if (s.serial)
        text(
          String(n + 1).padStart(3, "0"),
          0.93,
          0.895,
          0.066,
          "#5a6574",
          500,
          "right",
          w * 0.17,
          "Courier New",
        );
    } else if (s.kind === "Labels") {
      rect(0, 0, w * 0.027, h, s.accent);
      text(s.event, 0.085, 0.19, 0.095, s.accent, 700);
      text(title, 0.085, 0.455, 0.173, "#172135", 700);
      text(line, 0.085, 0.67, 0.127, "#384359");
      text(tag, 0.085, 0.856, 0.107, "#384359");
    } else {
      rect(0, 0, w, h, s.accent);
      rect(2, 2, w - 4, h - 4, "#fffcf6");
      ctx.strokeStyle = s.accent;
      ctx.lineWidth = 0.4;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      text(s.event, 0.5, 0.18, 0.033, s.accent, 700, "center");
      text(
        s.award,
        0.5,
        0.337,
        0.076,
        "#20283a",
        600,
        "center",
        w * 0.84,
        "Georgia",
      );
      text(s.recipient, 0.5, 0.443, 0.033, "#536078", 500, "center");
      text(
        title,
        0.5,
        0.59,
        0.106,
        s.accent,
        600,
        "center",
        w * 0.79,
        "Georgia",
      );
      text(line, 0.5, 0.697, 0.048, "#192037", 600, "center");
      rect(w * 0.42, h * 0.775, w * 0.16, 0.46, s.accent);
      text(tag, 0.5, 0.866, 0.036, s.accent, 600, "center");
    }
    if (s.borders) {
      ctx.strokeStyle = "#818a9b";
      ctx.lineWidth = 0.18;
      ctx.strokeRect(0, 0, w, h);
    }
    ctx.restore();
  }
}
