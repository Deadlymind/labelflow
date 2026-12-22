// What this browser knows about the printer for a size of paper.
import { type Correction, correctionFrom, type Measured, plausible, straight, targetFor } from "@/label/calibrate";
import type { Stock } from "@/label/stock";
import { paperKey } from "./shelf";

export function correctionOf(printers: Readonly<Record<string, Measured>>, stock: Stock): Correction {
  const measured = printers[paperKey(stock)];
  const target = targetFor(stock.page);
  return measured && plausible(measured, target) ? correctionFrom(measured, target) : straight;
}
