// The whole work in one file: to keep it somewhere else, or to go on with it on another computer.
import type { Picture } from "@/label/pictures";
import { LabelError } from "@/label/problem";
import type { Kept } from "./use-project";

export const workFiles = ".labelflow";
const largest = 120 * 1024 * 1024;

const encoded = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export async function packWork({ project, pictures }: Kept): Promise<Blob> {
  const packed = await Promise.all(pictures.map(async ({ blob, ...rest }) => ({ ...rest, data: await encoded(blob) })));
  return new Blob([JSON.stringify({ labelflow: 1, project, pictures: packed })], { type: "application/json" });
}

function pictureFrom(data: unknown): Picture[] {
  if (typeof data !== "object" || data === null) return [];
  const { id, name, w, h, data: text } = data as Record<string, unknown>;
  // Only pictures that lie in the file itself. An address would send the visitor's browser somewhere.
  const [, type, body] = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(text)) ?? [];
  if (typeof id !== "string" || !type || typeof w !== "number" || typeof h !== "number") return [];
  try {
    return [{ id, name: String(name ?? ""), w, h, blob: new Blob([Uint8Array.from(atob(body), (sign) => sign.charCodeAt(0))], { type }) }];
  } catch {
    return [];
  }
}

export async function openWork(file: File): Promise<Kept> {
  const wrong = () => new LabelError("{name} is not a file from LabelFlow, or it is damaged.", { name: file.name });
  if (file.size > largest) throw wrong();
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw wrong();
  }
  if (typeof data !== "object" || data === null || !("labelflow" in data) || !("project" in data)) throw wrong();
  const { project, pictures } = data as { project: unknown; pictures?: unknown };
  return { project, pictures: Array.isArray(pictures) ? pictures.flatMap(pictureFrom) : [] };
}
