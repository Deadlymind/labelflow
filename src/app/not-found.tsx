import { Stickers } from "@/site/stickers";

export const metadata = {
  title: { absolute: "Page not found · LabelFlow" },
  robots: { index: false },
};
export default function NotFound() {
  return <Stickers text="Page not found" className="small" />;
}
