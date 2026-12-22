import { pageMetadata } from "@/site/product";
import { Stickers } from "@/site/stickers";

export const metadata = pageMetadata("/guide/", "How it works");
export default function Page() {
  return <Stickers text="How it works" className="small" />;
}
