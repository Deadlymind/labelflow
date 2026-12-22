import { pageMetadata } from "@/site/product";
import { Stickers } from "@/site/stickers";

export const metadata = pageMetadata("/faq/", "FAQ");
export default function Page() {
  return <Stickers text="FAQ" className="small" />;
}
