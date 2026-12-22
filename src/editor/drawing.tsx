// A sheet drawn to scale, with the measure in question in red.
import type { Stock } from "@/label/stock";
import { cornerOf, placesOn } from "@/label/stock";

export type Span = { from: [number, number]; to: [number, number] };

export function SheetDrawing({ stock, span, lit }: { stock: Stock; span?: Span; /** Places to point out. */ lit?: ReadonlySet<number> }) {
  const { page } = stock;
  const line = Math.max(page.w, page.h) / 260;
  const air = line * 6;
  const flat = span && span.from[1] === span.to[1];
  const tick = line * 4;
  return (
    <svg className="sheet-drawing" viewBox={`${-air} ${-air} ${page.w + 2 * air} ${page.h + 2 * air}`} aria-hidden="true">
      <rect className="paper" width={page.w} height={page.h} />
      {Array.from({ length: placesOn(stock) }, (_, place) => {
        const { x, y } = cornerOf(stock, place);
        // biome-ignore lint/suspicious/noArrayIndexKey: places on a sheet are numbers
        return <rect key={place} className={lit?.has(place) ? "lit" : "place-shape"} x={x} y={y} width={stock.w} height={stock.h} rx={Math.min(stock.round, stock.w / 2, stock.h / 2)} strokeWidth={line * 0.7} />;
      })}
      {span && (
        <path
          className="span"
          strokeWidth={line * 1.7}
          d={
            flat
              ? `M${span.from[0]} ${span.from[1] - tick}v${2 * tick}M${span.from[0]} ${span.from[1]}H${span.to[0]}M${span.to[0]} ${span.to[1] - tick}v${2 * tick}`
              : `M${span.from[0] - tick} ${span.from[1]}h${2 * tick}M${span.from[0]} ${span.from[1]}V${span.to[1]}M${span.to[0] - tick} ${span.to[1]}h${2 * tick}`
          }
        />
      )}
    </svg>
  );
}
