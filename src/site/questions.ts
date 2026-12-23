// The questions people ask, with their answers. The page shows them and search engines read them.
import { t } from "@/i18n";
import { placesOn, stocks } from "@/label/stock";
import { most } from "@/label/table";
import { figure } from "@/ui/words";

type Question = { ask: string; answer: string; values?: () => Record<string, string | number>; more?: { href: string; text: string } };
const sheets = stocks.filter((stock) => stock.kind === "sheet" && !stock.plain).map(placesOn);

export const questions: readonly Question[] = [
  { ask: "Where are my files processed?", answer: "On this device. The page itself reads the file, draws the labels and writes the PDF, and nothing is uploaded. Once the editor has been open, it also works without a connection." },
  { ask: "Which files can I open?", answer: "Excel (.xlsx and .xls), OpenDocument (.ods), CSV, TSV and text files with up to {rows} rows and {columns} columns. A table you copied can be pasted straight into the editor.", values: () => ({ rows: figure(most.rows), columns: figure(most.columns) }) },
  { ask: "Which label sheets fit?", answer: "The common sheets on A4 and US Letter with {least} to {most} labels each, rolls for label printers, and plain paper that you cut. Any other sheet can be described with a few measures.", values: () => ({ least: Math.min(...sheets), most: Math.max(...sheets) }), more: { href: "/#sizes-title", text: "See all sizes" } },
  { ask: "Can I reuse a partly printed sheet?", answer: "Yes. Open the sheet in the editor and click the places that are already empty. The labels go around them." },
  { ask: "Why does the print land beside the labels?", answer: "Most of the time the print window has scaled the page. Choose “Actual size” or 100 % there. If it is still off, “Match your printer” measures the shift with a test sheet, and every PDF for this paper makes up for it." },
  { ask: "Can I print on a roll?", answer: "Yes. Choose a roll as label stock, and the PDF has one page for each label in exactly its size. A label printer feeds them one after the other." },
  { ask: "Will the barcodes work in a shop?", answer: "The bars follow the standards for EAN, UPC, ITF-14 and Code 128, and a wrong check digit is caught before you print. The numbers are another matter: an EAN or UPC for sale in other shops comes from GS1. Numbers that start with 2 are set aside for use inside a shop." },
  { ask: "How do I keep my work?", answer: "This browser keeps the work in progress, your designs and your sheets. For a copy elsewhere, choose “Save the work as a file” in the editor. The file holds the table, the design and its pictures, and LabelFlow opens it on any computer." },
  { ask: "What does this browser remember?", answer: "Your language and theme, the work in progress, saved designs, your own sheets and the corrections for your printer.", more: { href: "/privacy/", text: "See and clear what is saved" } },
  { ask: "What does it cost?", answer: "Nothing. There is no account, no trial period and no watermark, and everybody can read the source code." },
];
export const answerOf = ({ answer, values }: Question): string => t(answer, values?.());
