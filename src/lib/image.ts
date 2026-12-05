// Préparation des images envoyées au serveur (PNG/JPEG/WebP seulement, taille bornée)
// et conversion des URL signées en data URL pour des exports non « teintés ».

export const ACCEPTED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const ACCEPT_ATTR = ACCEPTED_IMAGE_TYPES.join(",");

export class ImageError extends Error {}

export function isAcceptedImageType(type: string): boolean {
  return (ACCEPTED_IMAGE_TYPES as readonly string[]).includes(type);
}

/** Taille décodée approximative d'une data URL base64 (octets). */
export function dataUrlByteLength(dataUrl: string): number {
  const b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new ImageError("Image illisible ou corrompue."));
    img.src = src;
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new ImageError("Lecture du fichier impossible."));
    reader.readAsDataURL(blob);
  });
}

export interface PrepareOptions {
  /** Plus grand côté, en pixels. */
  maxSize: number;
  /** PNG garde la transparence (cachet, signature, logo) ; JPEG pour les photos. */
  format: "image/png" | "image/jpeg";
  /** Taille maximale acceptée par le serveur, en octets. */
  maxBytes: number;
}

/**
 * Lit un fichier image, le redimensionne et le réencode. Le réencodage par canvas
 * élimine tout contenu non image (métadonnées, charge utile) avant l'envoi.
 */
export async function prepareImage(file: File, opts: PrepareOptions): Promise<string> {
  if (!isAcceptedImageType(file.type)) throw new ImageError("Formats acceptés : PNG, JPEG ou WebP.");
  if (file.size > 15_000_000) throw new ImageError("Fichier trop volumineux (15 Mo maximum).");
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const ratio = Math.min(1, opts.maxSize / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * ratio));
    const h = Math.max(1, Math.round(img.naturalHeight * ratio));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new ImageError("Traitement d'image indisponible.");
    if (opts.format === "image/jpeg") {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    let quality = 0.9;
    let out = canvas.toDataURL(opts.format, quality);
    while (opts.format === "image/jpeg" && dataUrlByteLength(out) > opts.maxBytes && quality > 0.5) {
      quality -= 0.1;
      out = canvas.toDataURL(opts.format, quality);
    }
    if (dataUrlByteLength(out) > opts.maxBytes) {
      throw new ImageError(`Image trop lourde après compression (max ${Math.round(opts.maxBytes / 1000)} Ko).`);
    }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Télécharge une image (URL signée) et la convertit en data URL ; null en cas d'échec. */
export async function fetchImageAsDataUrl(url: string | null | undefined): Promise<string | null> {
  if (!url || !url.startsWith("https://")) return null;
  try {
    const res = await fetch(url, { credentials: "omit", cache: "no-store" });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!isAcceptedImageType(blob.type)) return null;
    return await blobToDataUrl(blob);
  } catch {
    return null;
  }
}
