export const product = {
  name: "LabelFlow",
  id: "labelflow",
  headline: "Print labels, badges and certificates in bulk.",
  /** The first words on the home page. */
  guide: "Open a spreadsheet, design one label and print the rest: names, prices, barcodes and QR codes, on sheets or on a roll.",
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

export function pageMetadata(path: string, label: string, description: string = product.guide) {
  const title = `${label} · ${product.name}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: product.name, images: [card] },
    twitter: { card: "summary_large_image" as const, images: [card.url] },
  };
}
export const card = { url: "/social/en.png", width: 1200, height: 630, alt: product.headline };
