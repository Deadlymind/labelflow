import { pageMetadata } from "@/site/product";
import { Stickers } from "@/site/stickers";

export const metadata = pageMetadata("/privacy/", "Privacy");
export default function Page() {
  return <Stickers text="Privacy" className="small" />;
}
