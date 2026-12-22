import { Big_Shoulders, Big_Shoulders_Stencil, Caveat, Dancing_Script, JetBrains_Mono, Playfair_Display, Sofia_Sans, Sofia_Sans_Extra_Condensed } from "next/font/google";
import type { FontId } from "@/label/design";
import type { Face } from "@/label/text";

// The two faces of the site. Both also print on labels.
const plain = Sofia_Sans({ subsets: ["latin"], variable: "--font-plain", display: "swap" });
const narrow = Sofia_Sans_Extra_Condensed({ subsets: ["latin"], variable: "--font-narrow", display: "swap" });
// Four more faces for labels only. They load when a label uses them.
const serif = Playfair_Display({ variable: "--font-serif", display: "swap", preload: false });
const hand = Caveat({ variable: "--font-hand", display: "swap", preload: false });
const mono = JetBrains_Mono({ variable: "--font-mono", display: "swap", preload: false });
const stencil = Big_Shoulders_Stencil({ variable: "--font-stencil", display: "swap", preload: false });
// Sofia Sans and Caveat have no Vietnamese. These two step in, on labels and in the headings of the Vietnamese pages.
const narrowToo = Big_Shoulders({ variable: "--font-narrow-too", display: "swap", preload: false, axes: ["opsz"] });
const handToo = Dancing_Script({ variable: "--font-hand-too", display: "swap", preload: false });

export const fontClasses = [plain, narrow, serif, hand, mono, stencil, narrowToo, handToo].map((font) => font.variable).join(" ");

/**
 * A typeface by its own name. next/font puts a typeface of the device behind it, for the page while it loads. Labels must
 * not name that one: a device that lacks it reports that loading has failed, before the real letters have arrived.
 */
const own = ({ style }: { style: { fontFamily: string } }) => style.fontFamily.split(",")[0];

/** Font stacks for the canvas. "Loadout Script" covers Arabic, Hindi and Bengali. */
export const families: Record<Face, string> = {
  plain: `${own(plain)}, "Loadout Script", system-ui, sans-serif`,
  narrow: `${own(narrow)}, "Loadout Script", system-ui, sans-serif`,
  serif: `${own(serif)}, "Loadout Script", Georgia, serif`,
  hand: `${own(hand)}, "Loadout Script", cursive`,
  mono: `${own(mono)}, "Loadout Script", ui-monospace, monospace`,
  stencil: `${own(stencil)}, "Loadout Script", system-ui, sans-serif`,
  plainToo: '"Loadout Script", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  narrowToo: `${own(narrowToo)}, "Loadout Script", "Arial Narrow", "Roboto Condensed", sans-serif`,
  handToo: `${own(handToo)}, "Loadout Script", cursive`,
};

/** Names of the faces as people know them, and the weights they come in. */
export const faces: Record<FontId, { name: string; weights: readonly [number, number] }> = {
  plain: { name: "Sofia Sans", weights: [100, 1000] },
  narrow: { name: "Sofia Sans Extra Condensed", weights: [100, 1000] },
  serif: { name: "Playfair Display", weights: [400, 900] },
  hand: { name: "Caveat", weights: [400, 700] },
  mono: { name: "JetBrains Mono", weights: [100, 800] },
  stencil: { name: "Big Shoulders Stencil", weights: [100, 900] },
};
