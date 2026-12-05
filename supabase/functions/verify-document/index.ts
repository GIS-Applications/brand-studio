// ============================================================================
// verify-document (public) — authenticité d'un certificat, macaron, ordre de
// mission ou bon d'intervention.
// GET /functions/v1/verify-document?ref=GIS-3D-2026-001&h=<empreinte 64 hex>
// GET /functions/v1/verify-document?ref=GIS-3D-2026-001&code=ABCD-EF01-2345
//
// Le contenu du document n'est révélé que si le code correspond : connaître
// une référence ne suffit pas pour lire le nom d'un client.
// L'empreinte est aussi recalculée avec le secret : une ligne modifiée en base
// sans le secret est détectée.
// ============================================================================

import { clientIp, HttpError, requireEnv, serve } from "../_shared/http.ts";
import { db, maybePurge, rateLimit, todayKinshasa } from "../_shared/db.ts";
import { documentMessage, hmacHex, ipFingerprint, normalizeShortCode, timingSafeEqual } from "../_shared/crypto.ts";
import { DOC_REF_RE } from "../_shared/validate.ts";
import { loadCompany } from "../_shared/company.ts";

type DocStatus = "VALIDE" | "ANNULE" | "EXPIRE" | "CODE_INVALIDE" | "INTROUVABLE";

interface DocRow {
  id: string;
  reference: string;
  type_doc: string;
  client_nom: string;
  site_adresse: string | null;
  date_intervention: string;
  prochain_controle: string | null;
  date_fin: string | null;
  statut: string;
  verification_hash: string;
  created_at: string;
}

serve({ publicEndpoint: true, methods: ["GET"], name: "verify-document" }, async (req) => {
  const secret = requireEnv("GIS_SIGNING_SECRET");
  const params = new URL(req.url).searchParams;
  const ref = (params.get("ref") ?? "").trim().toUpperCase();
  const fullHash = (params.get("h") ?? "").trim().toLowerCase();
  const code = normalizeShortCode(params.get("code") ?? "");

  if (!DOC_REF_RE.test(ref)) throw new HttpError(400, "Référence de document invalide.");
  if (!/^[0-9a-f]{64}$/.test(fullHash) && code.length !== 12) {
    throw new HttpError(400, "Code d'authenticité manquant ou incomplet (12 caractères).");
  }

  const ipHash = await ipFingerprint(secret, clientIp(req));
  await rateLimit("verify-document", ipHash, 20, 60);

  let row: DocRow | null = null;
  if (ref.startsWith("GIS-INT-")) {
    const { data, error } = await db()
      .from("gis_interventions")
      .select("id, reference, client_nom, site_adresse, date_intervention, verification_hash, created_at")
      .eq("reference", ref)
      .maybeSingle();
    if (error) throw new HttpError(500, "Vérification momentanément impossible.");
    if (data) {
      row = { ...data, type_doc: "INTERVENTION", prochain_controle: null, date_fin: null, statut: "VALIDE" };
    }
  } else {
    const { data, error } = await db()
      .from("gis_documents")
      .select("id, reference, type_doc, client_nom, site_adresse, date_intervention, prochain_controle, date_fin, statut, verification_hash, created_at")
      .eq("reference", ref)
      .maybeSingle();
    if (error) throw new HttpError(500, "Vérification momentanément impossible.");
    row = data;
  }

  let status: DocStatus = "INTROUVABLE";
  if (row) {
    const provided = fullHash || code;
    const expected = fullHash ? row.verification_hash : row.verification_hash.slice(0, 12);
    const recomputed = await hmacHex(secret, documentMessage(row));
    const intact = timingSafeEqual(recomputed, row.verification_hash);
    if (!intact) console.error("verify-document: empreinte incohérente pour", ref);

    if (!intact || !timingSafeEqual(provided, expected)) {
      status = "CODE_INVALIDE";
    } else if (row.statut === "ANNULE") {
      status = "ANNULE";
    } else {
      const today = todayKinshasa();
      const expired =
        row.statut === "EXPIRE" ||
        (row.type_doc === "ORDRE_MISSION" && row.date_fin !== null && row.date_fin < today) ||
        ((row.type_doc === "CERTIFICAT_3D" || row.type_doc === "MACARON") &&
          row.prochain_controle !== null && row.prochain_controle < today);
      status = expired ? "EXPIRE" : "VALIDE";
    }
  }

  const { error: logErr } = await db().from("gis_verification_logs").insert({
    kind: "DOCUMENT",
    subject: ref,
    document_id: row && row.type_doc !== "INTERVENTION" ? row.id : null,
    resultat: status,
    ip_hash: ipHash,
  });
  if (logErr) console.error("verify-document log:", logErr.message);
  maybePurge();

  const reveal = row && status !== "CODE_INVALIDE";
  return {
    found: Boolean(row),
    valid: status === "VALIDE",
    status,
    checked_at: new Date().toISOString(),
    company: await loadCompany(),
    document: reveal
      ? {
          reference: row!.reference,
          type_doc: row!.type_doc,
          client_nom: row!.client_nom,
          site_adresse: row!.site_adresse,
          date_intervention: row!.date_intervention,
          prochain_controle: row!.prochain_controle,
          date_fin: row!.date_fin,
          emis_le: row!.created_at,
        }
      : null,
  };
});
