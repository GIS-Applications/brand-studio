import { BUCKET, db } from "../_shared/db.ts";
import { HttpError } from "../_shared/http.ts";
import type { DecodedImage } from "../_shared/validate.ts";

/** Dépose une image dans le bucket privé sous un nom imprévisible. */
export async function putImage(folder: "staff" | "settings" | "signatures", prefix: string, img: DecodedImage): Promise<string> {
  const safePrefix = prefix.replace(/[^A-Za-z0-9-]/g, "").slice(0, 40) || "img";
  const path = `${folder}/${safePrefix}-${crypto.randomUUID()}.${img.ext}`;
  const { error } = await db().storage.from(BUCKET).upload(path, img.bytes, {
    contentType: img.mime,
    upsert: false,
    cacheControl: "3600",
  });
  if (error) {
    console.error("upload:", error.message);
    throw new HttpError(500, "Enregistrement de l'image impossible.");
  }
  return path;
}

export async function removeFiles(paths: (string | null | undefined)[]): Promise<void> {
  const list = paths.filter((p): p is string => Boolean(p));
  if (list.length === 0) return;
  const { error } = await db().storage.from(BUCKET).remove(list);
  if (error) console.error("remove:", error.message);
}
