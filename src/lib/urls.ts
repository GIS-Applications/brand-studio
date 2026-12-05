// URL de vérification, redirection de l'ancien format et filtres de sécurité
// (images, liens tel:/mailto:).

import { config } from "../config.ts";

export const MATRICULE_RE = /^[A-Z0-9][A-Z0-9-]{2,39}$/;
export const DOC_REF_RE = /^GIS-(3D|MAC|OM|INT)-\d{4}-\d{3,6}$/;
export const HASH_RE = /^[0-9a-f]{64}$/;

export function normalizeMatricule(value: string): string {
  return value.trim().toUpperCase();
}

export function isValidMatricule(value: string): boolean {
  return MATRICULE_RE.test(normalizeMatricule(value));
}

/** Code court imprimé sous le QR : 12 caractères hexadécimaux, tirets et casse ignorés. */
export function normalizeShortCode(input: string): string {
  return input.replace(/[^0-9a-fA-F]/g, "").toLowerCase();
}

export function appBaseUrl(): string {
  return config.publicAppUrl || window.location.origin;
}

export function badgeVerifyPath(matricule: string): string {
  return `/verifier/badge/${encodeURIComponent(normalizeMatricule(matricule))}`;
}

export function badgeVerifyUrl(matricule: string): string {
  return `${appBaseUrl()}${badgeVerifyPath(matricule)}`;
}

export function documentVerifyPath(reference: string, hash: string): string {
  const q = new URLSearchParams({ ref: reference, h: hash });
  return `/verifier/document?${q.toString()}`;
}

export function documentVerifyUrl(reference: string, hash: string): string {
  return `${appBaseUrl()}${documentVerifyPath(reference, hash)}`;
}

/**
 * Ancien portail : https://studio/#verifier?matricule=GIS-2026-001
 * Renvoie le chemin de la nouvelle route, ou null si le fragment ne concerne pas la vérification.
 */
export function legacyRedirectTarget(hash: string): string | null {
  if (!hash.startsWith("#verifier")) return null;
  const q = hash.indexOf("?");
  const params = new URLSearchParams(q >= 0 ? hash.slice(q + 1) : "");
  const matricule = normalizeMatricule(params.get("matricule") ?? "");
  if (matricule && MATRICULE_RE.test(matricule)) return badgeVerifyPath(matricule);
  return "/verifier";
}

/**
 * N'accepte que des images https: ou data:image/(png|jpeg|webp) en base64.
 * Toute autre valeur (javascript:, data:text/html, SVG…) est écartée.
 */
export function safeImageSrc(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) return value;
  if (value.startsWith("blob:")) return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** Lien tel: construit uniquement à partir des chiffres (et du + initial). */
export function telHref(phone: string | null | undefined): string | undefined {
  const first = (phone ?? "").split("/")[0] ?? "";
  const digits = first.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
  return digits.replace(/\D/g, "").length >= 6 ? `tel:${digits}` : undefined;
}

const EMAIL_RE = /^[^\s@<>"'()\\,;:]+@[^\s@<>"'()\\,;:]+\.[^\s@<>"'()\\,;:]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

export function mailtoHref(email: string | null | undefined): string | undefined {
  const e = (email ?? "").trim();
  return EMAIL_RE.test(e) ? `mailto:${e}` : undefined;
}

/** Site web affichable et lien https correspondant (jamais javascript:). */
export function websiteHref(site: string | null | undefined): string | undefined {
  const s = (site ?? "").trim().replace(/^https?:\/\//i, "");
  if (!s || !/^[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/[^\s]*)?$/.test(s)) return undefined;
  return `https://${s}`;
}

/** Hôte affiché sur les documents imprimés (« … sur studio.exemple/verifier »). */
export function verifyHost(): string {
  return new URL(appBaseUrl()).host;
}
