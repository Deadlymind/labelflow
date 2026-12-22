export const product = {
  name: "LabelFlow",
  id: "labelflow",
  headline: "Print personalized labels, badges and certificates in bulk.",
  guide: "Import a spreadsheet, place columns into the design and download individual sheets together as a PDF.",
  url: "https://labelflow.deadlymind.com",
  source: "https://github.com/Deadlymind/labelflow",
} as const;

/** The pages in the order of the menu. */
export const pages = [
  { href: "/editor/", title: "Editor" },
  { href: "/guide/", title: "How it works" },
  { href: "/faq/", title: "FAQ" },
  { href: "/privacy/", title: "Privacy" },
] as const;

export function pageMetadata(path: string, label: string) {
  const title = `${label} · ${product.name}`;
  return {
    title,
    description: product.guide,
    alternates: { canonical: path },
    openGraph: { title, description: product.guide, url: path, siteName: product.name, images: [card] },
    twitter: { card: "summary_large_image" as const, images: [card.url] },
  };
}
export const card = { url: "/social/en.png", width: 1200, height: 630, alt: product.headline };
