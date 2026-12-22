import { Privacy } from "@/site/privacy";
import { pageMetadata } from "@/site/product";

export const metadata = pageMetadata("/privacy/", "Privacy", "LabelFlow works inside your browser and uploads nothing. See what is saved on this device, and clear it.");
export default function Page() {
  return <Privacy />;
}
