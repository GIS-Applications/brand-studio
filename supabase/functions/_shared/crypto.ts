// Empreintes HMAC-SHA256 des documents officiels et utilitaires cryptographiques.

import { HttpError, requireEnv } from "./http.ts";

export const MIN_SECRET_LENGTH = 48;

/** Secret de signature des documents : obligatoire, au moins 48 caractères, aucune valeur de repli. */
export function signingSecret(): string {
  const secret = requireEnv("GIS_SIGNING_SECRET");
  if (secret.length < MIN_SECRET_LENGTH) {
    console.error(`GIS_SIGNING_SECRET trop court (${secret.length} < ${MIN_SECRET_LENGTH}).`);
    throw new HttpError(500, "Service mal configuré. Contactez l'administrateur.");
  }
  return secret;
}

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return toHex(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
}

/** Comparaison en temps constant (longueurs égales requises). */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export interface SignableDocument {
  reference: string;
  type_doc: string;
  client_nom: string;
  date_intervention: string;
}

/** Message signé : toute modification de ces champs en base invalide le document. */
export function documentMessage(d: SignableDocument): string {
  return ["v2", d.reference, d.type_doc, d.client_nom, d.date_intervention].join("|");
}

/** Code court imprimé sous le QR (48 bits, saisie manuelle) : XXXX-XXXX-XXXX. */
export function shortCode(hash: string): string {
  const s = hash.slice(0, 12).toUpperCase();
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}

/** Normalise une saisie de code court (tirets, espaces, casse). */
export function normalizeShortCode(input: string): string {
  return input.replace(/[^0-9a-fA-F]/g, "").toLowerCase();
}

/** IP pseudonymisée pour le journal et la limitation de débit. */
export async function ipFingerprint(secret: string, ip: string): Promise<string> {
  return (await hmacHex(secret, `ip|${ip}`)).slice(0, 32);
}
