import { Lost } from "@/site/lost";

export const metadata = {
  title: { absolute: "Page not found · LabelFlow" },
  robots: { index: false },
};
export default function NotFound() {
  return <Lost />;
}
