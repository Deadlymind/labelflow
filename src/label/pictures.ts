// Pictures used on labels. They live in this tab and, with a draft, in the storage of this browser.
import { picture as packedPicture } from "@/kit/picture";
import { LabelError } from "./problem";

export type Picture = {
  id: string;
  /** The name of the file it came from. A column can ask for it. */
  name: string;
  blob: Blob;
  w: number;
  h: number;
};
type Loaded = Picture & { image: ImageBitmap };
/** Whether something from the storage is a picture. */
export const isPicture = (data: unknown): data is Picture => typeof data === "object" && data !== null && "id" in data && "blob" in data && (data as Picture).blob instanceof Blob;

const byId = new Map<string, Loaded>();
const byName = new Map<string, Loaded>();
const listeners = new Set<() => void>();
let version = 0;
const changed = () => {
  version += 1;
  for (const listener of listeners) listener();
};
export const watchPictures = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const picturesVersion = () => version;

/** "Rae Chen.JPG", "rae chen" and "photos/rae chen.jpg" are the same picture. */
const plainName = (name: string) =>
  name
    .trim()
    .replace(/^.*[\\/]/, "")
    .replace(/\.(png|jpe?g|webp|gif|avif|svg|bmp)$/i, "")
    .toLocaleLowerCase();

/** A picture by its own name, or by the name of its file. */
export const pictureOf = (key: string): Loaded | undefined => byId.get(key) ?? (key.trim() ? byName.get(plainName(key)) : undefined);
export const hasPicture = (key: string): boolean => pictureOf(key) !== undefined;

/** 300 dots per inch on a label 25 cm long. More would only make the PDF heavy. */
const longest = 3000;
const mostBytes = 40 * 1024 * 1024;

async function shrink(blob: Blob): Promise<{ image: ImageBitmap; blob: Blob }> {
  const drawn = blob.type === "image/svg+xml" ? await drawSvg(blob) : await createImageBitmap(blob);
  const scale = Math.min(1, longest / Math.max(drawn.width, drawn.height));
  // Kept as it is when it is small enough and in a form every browser reads.
  if (scale === 1 && /^image\/(png|jpeg|webp)$/.test(blob.type)) return { image: drawn, blob };
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(drawn.width * scale));
  canvas.height = Math.max(1, Math.round(drawn.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas");
  context.imageSmoothingQuality = "high";
  context.drawImage(drawn, 0, 0, canvas.width, canvas.height);
  drawn.close();
  const photo = /^image\/(jpeg|webp|avif)$/.test(blob.type);
  return { image: await createImageBitmap(canvas), blob: await packedPicture(canvas, photo ? "image/webp" : "image/png", 0.92) };
}

/** Drawings have no size in pixels, so they are drawn large once. */
async function drawSvg(blob: Blob): Promise<ImageBitmap> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const [w, h] = [image.naturalWidth || 1000, image.naturalHeight || 1000];
    const scale = 2000 / Math.max(w, h);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await createImageBitmap(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const keep = (picture: Loaded) => {
  byId.set(picture.id, picture);
  byName.set(plainName(picture.name), picture);
};

/** Takes a picture from a file. */
export async function addPicture(file: File): Promise<Picture> {
  if (file.size > mostBytes) throw new LabelError("{name} is larger than 40 MB. Save a smaller copy and try again.", { name: file.name });
  let ready: { image: ImageBitmap; blob: Blob };
  try {
    ready = await shrink(file);
  } catch {
    throw new LabelError("{name} could not be read as a picture. PNG, JPEG, WebP and SVG work.", { name: file.name });
  }
  const { image, blob } = ready;
  const picture: Loaded = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, name: file.name, blob, w: image.width, h: image.height, image };
  keep(picture);
  changed();
  return picture;
}

/** An id begins with the time the picture was added. Of two files with one name, the later one counts, as it did on that day. */
export const inOrder = <T extends Pick<Picture, "id">>(pictures: readonly T[]): T[] => pictures.toSorted((a, b) => (a.id.slice(0, 8) < b.id.slice(0, 8) ? -1 : a.id.slice(0, 8) > b.id.slice(0, 8) ? 1 : 0));

/**
 * Brings pictures back. Those of a whole piece of work bring their names along: where a cell says "logo", it means the logo of that work.
 * A saved design is put under the work that is open, so its pictures only take names that are still free.
 */
export async function restorePictures(pictures: readonly Picture[], names: "all" | "free" = "all"): Promise<void> {
  let any = false;
  for (const picture of inOrder(pictures)) {
    try {
      const loaded = byId.get(picture.id) ?? { ...picture, image: await createImageBitmap(picture.blob) };
      const name = plainName(picture.name);
      byId.set(loaded.id, loaded);
      if (names === "all" || !byName.has(name)) byName.set(name, loaded);
      any = true;
    } catch {
      // The label shows that this picture is missing, and the visitor can choose it again.
    }
  }
  if (any) changed();
}

/** Those of the pictures that a design asks for, by their own name or by the name of the file. */
export function askedFor(pictures: readonly Picture[], keys: readonly string[]): Picture[] {
  const [ids, names] = [new Set(keys), new Set(keys.map(plainName))];
  return pictures.filter(({ id, name }) => ids.has(id) || names.has(plainName(name)));
}

/** Only what goes into storage: the bitmap stays behind. */
export const packed = (keys: Iterable<string>): Picture[] => {
  const found = new Map<string, Picture>();
  for (const key of keys) {
    const picture = pictureOf(key);
    if (picture) found.set(picture.id, { id: picture.id, name: picture.name, blob: picture.blob, w: picture.w, h: picture.h });
  }
  return [...found.values()];
};
