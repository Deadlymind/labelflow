import { appManifest } from "@/kit/manifest";
import { product } from "@/site/product";

export const dynamic = "force-static";
export default () =>
  appManifest(product.id, {
    description: product.headline,
    themeColor: "#f2c36b",
    backgroundColor: "#f2c36b",
  });
