// Numbers and problems in the language of the page.
import { locale, t } from "@/i18n";
import { LabelError, type Problem } from "@/label/problem";

/** A number the way it is written in the language of the page, always with the digits 0 to 9. */
export const figure = (value: number, digits = 1): string => new Intl.NumberFormat(locale(), { maximumFractionDigits: digits, numberingSystem: "latn" }).format(value);

/** "63.5 × 38.1 mm" */
export const measure = (w: number, h: number): string => `${figure(w)} × ${figure(h)} mm`;

export const explain = ({ text, values }: Problem): string => t(text, values && Object.fromEntries(Object.entries(values).map(([name, value]) => [name, typeof value === "number" ? figure(value, 3) : value])));

/** What to tell people about something that went wrong. */
export const reasonOf = (error: unknown, otherwise: string): string => (error instanceof LabelError ? explain(error.problem) : t(otherwise));
