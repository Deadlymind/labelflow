// A small PDF writer: pages, vector shapes and compressed pictures, nothing else.
// It writes objects as they are made, so a thousand sheets need little memory.
import { point } from "./design";
import type { Pen } from "./draw";

const ascii = new TextEncoder();

async function deflate(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const { readable, writable } = new CompressionStream("deflate");
  const writer = writable.getWriter();
  const [packed] = await Promise.all([new Response(readable).arrayBuffer(), writer.write(bytes), writer.close()]);
  return new Uint8Array(packed);
}

/** Four decimals of a millimetre are far below what a printer can place. */
export const figure = (value: number): string => {
  const text = value.toFixed(4).replace(/\.?0+$/, "");
  return text === "-0" ? "0" : text;
};

/** Texts such as the title, in any script. */
const phrase = (text: string) => `<FEFF${[...text].map((sign) => (sign.length === 1 ? sign : `${sign[0]}${sign[1]}`)).join("").split("").map((unit) => unit.charCodeAt(0).toString(16).padStart(4, "0")).join("").toUpperCase()}>`;

export class PdfFile {
  #parts: (string | Uint8Array<ArrayBuffer>)[] = [];
  #length = 0;
  /** Where each object starts. Number 1 is the catalogue, 2 the list of pages. */
  #starts: number[] = [0, 0, 0];
  #pages: number[] = [];

  constructor() {
    // The odd bytes in the second line tell mail programs that this is not plain text.
    this.#write("%PDF-1.7\n");
    this.#write(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  }

  #write(part: string | Uint8Array<ArrayBuffer>): void {
    this.#parts.push(part);
    this.#length += typeof part === "string" ? ascii.encode(part).length : part.length;
  }

  #object(body: string, stream?: Uint8Array<ArrayBuffer>, id = this.#starts.push(0) - 1): number {
    this.#starts[id] = this.#length;
    this.#write(`${id} 0 obj\n${body}\n`);
    if (stream) {
      this.#write("stream\n");
      this.#write(stream);
      this.#write("\nendstream\n");
    }
    this.#write("endobj\n");
    return id;
  }

  /** A picture packed by `packInk`. It takes on the current colour where there is ink, and lets everything else through. */
  mask(width: number, height: number, ink: Uint8Array<ArrayBuffer>): number {
    return this.#object(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ImageMask true /BitsPerComponent 1 /Filter /CCITTFaxDecode /DecodeParms << /K -1 /Columns ${width} /Rows ${height} >> /Length ${ink.length} >>`, ink);
  }

  /** A colour picture, with an optional layer of transparency. One byte for each value. */
  async picture(width: number, height: number, colours: Uint8Array<ArrayBuffer>, alpha?: Uint8Array<ArrayBuffer>): Promise<number> {
    const head = `/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /BitsPerComponent 8`;
    let soft = "";
    if (alpha) {
      const data = await deflate(alpha);
      soft = ` /SMask ${this.#object(`<< ${head} /ColorSpace /DeviceGray /Filter /FlateDecode /Length ${data.length} >>`, data)} 0 R`;
    }
    const data = await deflate(colours);
    return this.#object(`<< ${head} /ColorSpace /DeviceRGB${soft} /Filter /FlateDecode /Length ${data.length} >>`, data);
  }

  /** A photo that is already compressed as JPEG. */
  photo(width: number, height: number, data: Uint8Array<ArrayBuffer>): number {
    return this.#object(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${data.length} >>`, data);
  }

  /** A page of `width` × `height` mm. The content is drawn in mm from the upper left corner. */
  async page(width: number, height: number, content: string, pictures: ReadonlyMap<string, number>): Promise<void> {
    const unit = 1 / point;
    const data = await deflate(ascii.encode(`q\n${figure(unit)} 0 0 ${figure(-unit)} 0 ${figure(height * unit)} cm\n${content}Q\n`));
    const body = this.#object(`<< /Filter /FlateDecode /Length ${data.length} >>`, data);
    const names = [...pictures].map(([name, id]) => `/${name} ${id} 0 R`).join(" ");
    this.#pages.push(this.#object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${figure(width * unit)} ${figure(height * unit)}] /Resources << /ProcSet [/PDF /ImageB /ImageC]${names ? ` /XObject << ${names} >>` : ""} >> /Contents ${body} 0 R >>`));
  }

  finish({ title, language, now = new Date() }: { title: string; language: string; now?: Date }): Blob {
    this.#object(`<< /Type /Pages /Count ${this.#pages.length} /Kids [${this.#pages.map((id) => `${id} 0 R`).join(" ")}] >>`, undefined, 2);
    // Viewers that follow the standard then print at actual size without being told.
    this.#object(`<< /Type /Catalog /Pages 2 0 R /Lang (${language.replace(/[^\w-]/g, "")}) /ViewerPreferences << /PrintScaling /None /DisplayDocTitle true /PickTrayByPDFSize true >> >>`, undefined, 1);
    const stamp = now.toISOString().replace(/\D/g, "").slice(0, 14);
    const info = this.#object(`<< /Title ${phrase(title)} /Creator (LabelFlow) /Producer (LabelFlow) /CreationDate (D:${stamp}Z) >>`);
    const table = this.#length;
    const count = this.#starts.length;
    this.#write(`xref\n0 ${count}\n0000000000 65535 f \n${this.#starts.slice(1).map((start) => `${String(start).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${count} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${table}\n%%EOF\n`);
    return new Blob(this.#parts, { type: "application/pdf" });
  }
}

const shade = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255);
  return { r: figure(r), g: figure(g), b: figure(b), grey: r === g && g === b };
};
/** Pure greys are written as grey, so that printers use black ink alone. */
const filling = (hex: string) => {
  const { r, g, b, grey } = shade(hex);
  return grey ? `${r} g\n` : `${r} ${g} ${b} rg\n`;
};
const lining = (hex: string) => {
  const { r, g, b, grey } = shade(hex);
  return grey ? `${r} G\n` : `${r} ${g} ${b} RG\n`;
};
const f = figure;
/** How far the control points of a quarter circle stand out. */
const bow = 0.5522847498;

function rounded(x: number, y: number, w: number, h: number, rx: number, ry: number): string {
  if (rx <= 0 || ry <= 0) return `${f(x)} ${f(y)} ${f(w)} ${f(h)} re\n`;
  const [kx, ky] = [rx * (1 - bow), ry * (1 - bow)];
  const [r, b] = [x + w, y + h];
  return (
    `${f(x + rx)} ${f(y)} m ${f(r - rx)} ${f(y)} l ${f(r - kx)} ${f(y)} ${f(r)} ${f(y + ky)} ${f(r)} ${f(y + ry)} c\n` +
    `${f(r)} ${f(b - ry)} l ${f(r)} ${f(b - ky)} ${f(r - kx)} ${f(b)} ${f(r - rx)} ${f(b)} c\n` +
    `${f(x + rx)} ${f(b)} l ${f(x + kx)} ${f(b)} ${f(x)} ${f(b - ky)} ${f(x)} ${f(b - ry)} c\n` +
    `${f(x)} ${f(y + ry)} l ${f(x)} ${f(y + ky)} ${f(x + kx)} ${f(y)} ${f(x + rx)} ${f(y)} c h\n`
  );
}

/** What the text and picture steps need from the browser. They answer with the name of a picture on the page and its place. */
export type Stamps = {
  text: (...step: Parameters<Pen["text"]>) => { name: string; x: number; y: number; w: number; h: number } | undefined;
  picture: (id: string) => { name: string; w: number; h: number } | undefined;
};

/** A pen that writes PDF instructions. */
export function pdfPen(stamps: Stamps): { pen: Pen; content: () => string; move: (matrix: readonly number[], draw: () => void) => void } {
  const out: string[] = [];
  const move = (matrix: readonly number[], draw: () => void) => {
    out.push(`q ${matrix.map(f).join(" ")} cm\n`);
    draw();
    out.push("Q\n");
  };
  const quarter = [
    [1, 0, 0, 1],
    [0, 1, -1, 0],
    [-1, 0, 0, -1],
    [0, -1, 1, 0],
  ];
  const pen: Pen = {
    rects: (list, colour) => {
      if (list.length) out.push(filling(colour), list.map(({ x, y, w, h }) => `${f(x)} ${f(y)} ${f(w)} ${f(h)} re\n`).join(""), "f\n");
    },
    box: ({ x, y, w, h }, { fill, colour, thick, round, oval }) => {
      const drawn = colour && thick > 0;
      if (!fill && !drawn) return;
      // The line lies inside the box, so its outer edge is where the visitor put it.
      const by = drawn ? thick / 2 : 0;
      const [iw, ih] = [Math.max(0, w - 2 * by), Math.max(0, h - 2 * by)];
      const corner = Math.max(0, Math.min(round - by, iw / 2, ih / 2));
      if (fill) out.push(filling(fill));
      if (drawn) out.push(lining(colour), `${f(thick)} w\n`);
      out.push(rounded(x + by, y + by, iw, ih, oval ? iw / 2 : corner, oval ? ih / 2 : corner), fill && drawn ? "B\n" : fill ? "f\n" : "S\n");
    },
    stroke: ([x1, y1], [x2, y2], { colour, thick, dash }) => {
      const pattern = dash === "solid" ? "0 J [] 0 d" : dash === "dashed" ? `0 J [${f(Math.max(1.5, thick * 4))} ${f(Math.max(1, thick * 3))}] 0 d` : `1 J [0 ${f(Math.max(0.8, thick * 2.2))}] 0 d`;
      out.push(`q ${lining(colour)}${f(thick)} w ${pattern}\n${f(x1)} ${f(y1)} m ${f(x2)} ${f(y2)} l S Q\n`);
    },
    text: (...step) => {
      const place = stamps.text(...step);
      // Pictures are drawn upside down in a page that counts downwards, hence the minus.
      if (place) out.push(`${filling(step[4].colour)}q ${f(place.w)} 0 0 ${f(-place.h)} ${f(place.x)} ${f(place.y + place.h)} cm /${place.name} Do Q\n`);
    },
    picture: (id, { x, y, w, h }, fit) => {
      const picture = stamps.picture(id);
      if (!picture) return;
      const scale = (fit === "contain" ? Math.min : Math.max)(w / picture.w, h / picture.h);
      const [pw, ph] = [picture.w * scale, picture.h * scale];
      out.push(`q ${f(x)} ${f(y)} ${f(w)} ${f(h)} re W n ${f(pw)} 0 0 ${f(-ph)} ${f(x + (w - pw) / 2)} ${f(y + (h + ph) / 2)} cm /${picture.name} Do Q\n`);
    },
    turned: (x, y, turn, draw) => move([...quarter[(turn / 90) % 4], x, y], draw),
    within: (w, h, draw) => {
      out.push(`q 0 0 ${f(w)} ${f(h)} re W n\n`);
      draw();
      out.push("Q\n");
    },
  };
  return { pen, content: () => out.join(""), move };
}
