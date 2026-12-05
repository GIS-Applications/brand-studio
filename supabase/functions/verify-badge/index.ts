// ============================================================================
// verify-badge (public) — contrôle d'une carte de service scannée sur le terrain
// GET /functions/v1/verify-badge?matricule=GIS-2026-001
//
// - Recherche par égalité stricte sur le matricule normalisé (plus de ilike).
// - Limitation de débit par IP pseudonymisée.
// - Réponse minimale : aucune donnée de contact de l'agent.
// ============================================================================

import { clientIp, HttpError, requireEnv, serve } from "../_shared/http.ts";
import { db, maybePurge, rateLimit, signedUrls, todayKinshasa } from "../_shared/db.ts";
import { ipFingerprint } from "../_shared/crypto.ts";
import { MATRICULE_RE } from "../_shared/validate.ts";
import { loadCompany } from "../_shared/company.ts";

type BadgeStatus = "VALIDE" | "SUSPENDU" | "EXPIRE" | "INTROUVABLE";

serve({ publicEndpoint: true, methods: ["GET"], name: "verify-badge" }, async (req) => {
  const secret = requireEnv("GIS_SIGNING_SECRET");
  const matricule = (new URL(req.url).searchParams.get("matricule") ?? "").trim().toUpperCase();
  if (!MATRICULE_RE.test(matricule)) {
    throw new HttpError(400, "Matricule invalide.");
  }

  const ipHash = await ipFingerprint(secret, clientIp(req));
  await rateLimit("verify-badge", ipHash, 30, 60);

  const [{ data: staff, error }, company] = await Promise.all([
    db()
      .from("gis_staff")
      .select("id, matricule, nom_complet, poste, departement, photo_path, statut, date_expiration")
      .eq("matricule", matricule)
      .maybeSingle(),
    loadCompany(),
  ]);
  if (error) {
    console.error("verify-badge lookup:", error.message);
    throw new HttpError(500, "Vérification momentanément impossible.");
  }

  let status: BadgeStatus = "INTROUVABLE";
  if (staff) {
    if (staff.statut === "SUSPENDU") status = "SUSPENDU";
    else if (staff.statut === "EXPIRE" || staff.date_expiration < todayKinshasa()) status = "EXPIRE";
    else status = "VALIDE";
  }

  const { error: logErr } = await db().from("gis_verification_logs").insert({
    kind: "BADGE",
    subject: matricule,
    staff_id: staff?.id ?? null,
    resultat: status,
    ip_hash: ipHash,
  });
  if (logErr) console.error("verify-badge log:", logErr.message);
  maybePurge();

  const photos = staff?.photo_path ? await signedUrls([staff.photo_path], 300) : new Map<string, string>();

  return {
    found: Boolean(staff),
    valid: status === "VALIDE",
    status,
    checked_at: new Date().toISOString(),
    company,
    agent: staff
      ? {
          matricule: staff.matricule,
          nom_complet: staff.nom_complet,
          poste: staff.poste,
          departement: staff.departement,
          date_expiration: staff.date_expiration,
          photo_url: staff.photo_path ? photos.get(staff.photo_path) ?? null : null,
        }
      : null,
  };
});
