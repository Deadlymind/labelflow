// The table people meet first: twelve jars at a village jam fair. All of it is made up.
import { t } from "@/i18n";
import type { Table } from "./table";

const names = ["Leila Santos", "Julian Park", "Rae Chen", "Sami Belhadj", "Mina Ito", "Robin Wilder", "Erin Powell", "Luca Novak", "Dia Lind", "Tom Lee", "Mara Silva", "Dante Rossi"];
const jams = [
  "Plum and pepper",
  "Strawberry, eventually",
  "Midnight blackberry",
  "Fig with orange blossom",
  "Yuzu and ginger",
  "Rhubarb, second attempt",
  "Gooseberry and elderflower",
  "Burnt orange, on purpose",
  "Cloudberry",
  "Lime, no apologies",
  "Quince",
  "Tomato, hear me out",
];
const awards = ["Best in show", "Most patient", "Darkest jar", "Best smell", "Sharpest spoonful", "Never gave up", "Loudest lid", "Bravest recipe", "Furthest from home", "Shortest speech", "Slowest to set", "Most argued about"];
const weights = ["250 g", "340 g", "250 g", "125 g", "250 g", "340 g", "250 g", "125 g", "250 g", "340 g", "250 g", "125 g"];
/** Article numbers from the range that shops use inside their own walls, so they belong to nobody. */
const codes = ["2000000000015", "2000000000022", "2000000000039", "2000000000046", "2000000000053", "2000000000060", "2000000000077", "2000000000084", "2000000000091", "2000000000107", "2000000000114", "2000000000121"];

export const sampleColumns = ["Name", "Jam", "Award", "Weight", "Code"] as const;

/** The sample in the language of the page. */
export function sampleTable(): Table {
  return {
    name: t("The little jam fair"),
    columns: sampleColumns.map((name) => t(name)),
    rows: names.map((name, index) => ({ id: index + 1, cells: [t(name), t(jams[index]), t(awards[index]), weights[index], codes[index]] })),
  };
}
