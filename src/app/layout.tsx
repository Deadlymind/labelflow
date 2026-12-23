import type { Metadata, Viewport } from "next";
import { fontClasses } from "@/fonts";
import { DesignArrives } from "@/design/arrive";
import { Arrive } from "@/kit/Arrive";
import { card, product } from "@/site/product";
import { Shell } from "@/site/shell";
import { LanguageRuntime } from "./language";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(product.url),
  title: `${product.name} — ${product.headline.replace(/\.$/, "")}`,
  description: product.guide,
  alternates: { canonical: "/" },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml", sizes: "any" }], apple: "/icons/apple.png" },
  openGraph: { title: product.name, description: product.headline, url: product.url, type: "website", siteName: product.name, images: [card] },
  twitter: { card: "summary_large_image", images: [card.url] },
};
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2c36b" },
    { media: "(prefers-color-scheme: dark)", color: "#211a0c" },
  ],
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontClasses} suppressHydrationWarning>
      <head>
        <DesignArrives here="new" />
      </head>
      <body>
        <Arrive />
        <Shell>{children}</Shell>
        <LanguageRuntime />
      </body>
    </html>
  );
}
