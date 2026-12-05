import type { DocumentRow } from "./types.ts";
import { DOC_REF_RE, HASH_RE, normalizeShortCode } from "./urls.ts";

export const DOC_LABELS: Record<string, string> = {
  CERTIFICAT_3D: "Certificat sanitaire 3D",
  MACARON: "Macaron vitrine",
  ORDRE_MISSION: "Ordre de mission",
  INTERVENTION: "Bon d'intervention",
};

/** Paramètres de l'URL : référence + empreinte (QR) ou référence + code court (saisie). */
export function readDocumentParams(params: URLSearchParams): { ref: string; h?: string; code?: string } | null {
  const ref = (params.get("ref") ?? "").trim().toUpperCase();
  if (!DOC_REF_RE.test(ref)) return null;
  const h = (params.get("h") ?? "").trim().toLowerCase();
  if (HASH_RE.test(h)) return { ref, h };
  const code = normalizeShortCode(params.get("code") ?? "");
  if (code.length === 12) return { ref, code };
  return null;
}

/** Services d'un certificat : détail structuré, sinon colonne texte historique. */
export function documentServices(doc: DocumentRow): string[] {
  if (Array.isArray(doc.details?.services)) return doc.details.services;
  return (doc.service_concerne ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Document transmis par le registre (« Réimprimer ») dans l'état de navigation, si son type est attendu. */
export function reprintedDocument(state: unknown, types: readonly string[]): DocumentRow | null {
  const doc = (state as { document?: DocumentRow } | null)?.document;
  return doc && types.includes(doc.type_doc) ? doc : null;
}
