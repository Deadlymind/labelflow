import { Guide } from "@/site/guide";
import { pageMetadata } from "@/site/product";

export const metadata = pageMetadata("/guide/", "How it works", "Five steps from a spreadsheet to finished labels: open the table, design one label, add codes, check them all and print at actual size.");
export default function Page() {
  return <Guide />;
}
