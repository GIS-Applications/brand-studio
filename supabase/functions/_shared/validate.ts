// Validation des entrées : textes bornés, dates, matricules, images.

import { HttpError } from "./http.ts";

export const MATRICULE_RE = /^[A-Z0-9][A-Z0-9-]{2,39}$/;
export const DOC_REF_RE = /^GIS-(3D|MAC|OM|INT)-\d{4}-\d{3,6}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type Json = Record<string, unknown>;

export function obj(value: unknown): Json {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "Requête invalide.");
  }
  return value as Json;
}

export function text(body: Json, key: string, label: string, opts: { min?: number; max: number; required?: boolean }): string | null {
  const raw = body[key];
  if (raw === undefined || raw === null || raw === "") {
    if (opts.required) throw new HttpError(400, `${label} est obligatoire.`);
    return null;
  }
  if (typeof raw !== "string") throw new HttpError(400, `${label} : format invalide.`);
  // Retire les caractères de contrôle (sauf saut de ligne) et normalise les espaces.
  // deno-lint-ignore no-control-regex -- retrait volontaire des caractères de contrôle
  const value = raw.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "").trim();
  if (!value) {
    if (opts.required) throw new HttpError(400, `${label} est obligatoire.`);
    return null;
  }
  if (value.length < (opts.min ?? 1) || value.length > opts.max) {
    throw new HttpError(400, `${label} : entre ${opts.min ?? 1} et ${opts.max} caractères.`);
  }
  return value;
}

export function date(body: Json, key: string, label: string, required = false): string | null {
  const raw = body[key];
  if (raw === undefined || raw === null || raw === "") {
    if (required) throw new HttpError(400, `${label} est obligatoire.`);
    return null;
  }
  if (typeof raw !== "string" || !DATE_RE.test(raw) || Number.isNaN(Date.parse(raw))) {
    throw new HttpError(400, `${label} : date invalide.`);
  }
  return raw;
}

export function textList(body: Json, key: string, label: string, maxItems: number, maxLen: number): string[] {
  const raw = body[key];
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > maxItems) throw new HttpError(400, `${label} : liste invalide.`);
  return raw.map((v) => {
    if (typeof v !== "string" || !v.trim() || v.length > maxLen) throw new HttpError(400, `${label} : élément invalide.`);
    return v.trim();
  });
}

export function matricule(value: unknown): string {
  const m = typeof value === "string" ? value.trim().toUpperCase() : "";
  if (!MATRICULE_RE.test(m)) {
    throw new HttpError(400, "Matricule invalide (lettres, chiffres et tirets, 3 à 40 caractères).");
  }
  return m;
}

export interface DecodedImage {
  bytes: Uint8Array;
  mime: "image/png" | "image/jpeg" | "image/webp";
  ext: "png" | "jpg" | "webp";
}

/**
 * Décode une image envoyée en data URL et vérifie son type réel (octets magiques).
 * Refuse SVG et tout autre format : pas de script possible dans le stockage.
 */
export function decodeImage(value: unknown, label: string, maxBytes = 1_500_000): DecodedImage {
  if (typeof value !== "string") throw new HttpError(400, `${label} : image invalide.`);
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!m) throw new HttpError(400, `${label} : formats acceptés PNG, JPEG ou WebP.`);
  const b64 = m[2];
  if (b64.length > Math.ceil((maxBytes * 4) / 3) + 4) {
    throw new HttpError(413, `${label} : image trop lourde (max ${Math.round(maxBytes / 1000)} Ko).`);
  }
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isWebp =
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;

  if (isPng) return { bytes, mime: "image/png", ext: "png" };
  if (isJpeg) return { bytes, mime: "image/jpeg", ext: "jpg" };
  if (isWebp) return { bytes, mime: "image/webp", ext: "webp" };
  throw new HttpError(400, `${label} : le contenu n'est pas une image valide.`);
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
