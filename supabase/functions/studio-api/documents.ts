import { check, db, signedUrls, todayKinshasa } from "../_shared/db.ts";
import { HttpError, requireEnv } from "../_shared/http.ts";
import { type Actor, requireDirection } from "../_shared/connect.ts";
import { documentMessage, hmacHex, shortCode } from "../_shared/crypto.ts";
import { date, decodeImage, DOC_REF_RE, escapeHtml, type Json, matricule, text, textList } from "../_shared/validate.ts";
import { putImage } from "./storage.ts";
import { audit } from "./audit.ts";

const DOC_TYPES = ["CERTIFICAT_3D", "MACARON", "ORDRE_MISSION"] as const;
type DocType = (typeof DOC_TYPES)[number];

const DOC_COLUMNS =
  "id, reference, type_doc, client_nom, site_adresse, service_concerne, agents_ids, date_intervention, date_fin, prochain_controle, observations, details, verification_hash, statut, issued_by_name, annule_at, annule_motif, created_at";

function withCode<T extends { verification_hash: string }>(row: T) {
  return { ...row, verification_code: shortCode(row.verification_hash) };
}

async function nextReference(type: string): Promise<string> {
  const { data, error } = await db().rpc("gis_next_reference", { p_type: type });
  if (error || !data) {
    console.error("next reference:", error?.message);
    throw new HttpError(500, "Impossible d'attribuer un numéro officiel.");
  }
  return String(data);
}

export async function listDocuments(body: Json) {
  const type = typeof body.type_doc === "string" && (DOC_TYPES as readonly string[]).includes(body.type_doc)
    ? body.type_doc
    : null;
  let query = db().from("gis_documents").select(DOC_COLUMNS).order("created_at", { ascending: false }).limit(200);
  if (type) query = query.eq("type_doc", type);
  const rows = check(await query, "Registre des documents") as { verification_hash: string }[];
  return { documents: rows.map(withCode) };
}

export async function issueDocument(actor: Actor, body: Json) {
  const typeDoc = String(body.type_doc ?? "").toUpperCase() as DocType;
  if (!DOC_TYPES.includes(typeDoc)) throw new HttpError(400, "Type de document invalide.");

  const clientNom = text(body, "client_nom", "Le nom du client", { min: 2, max: 160, required: true })!;
  const siteAdresse = text(body, "site_adresse", "L'adresse du site", { max: 200 });
  const dateIntervention = date(body, "date_intervention", "La date") ?? todayKinshasa();

  let details: Record<string, unknown>;
  let serviceConcerne: string | null;
  let prochainControle: string | null = null;
  let dateFin: string | null = null;
  let agentsIds: string[] = [];
  let observations: string | null = null;

  if (typeDoc === "ORDRE_MISSION") {
    dateFin = date(body, "date_fin", "La date de fin", true);
    if (dateFin! < dateIntervention) throw new HttpError(400, "La date de fin précède la date de début.");
    const objet = text(body, "objet", "L'objet de la mission", { min: 3, max: 300, required: true });
    observations = text(body, "materiel", "Le matériel autorisé", { max: 1000 });
    agentsIds = textList(body, "agents", "Les agents", 20, 40).map(matricule);
    if (agentsIds.length === 0) throw new HttpError(400, "Sélectionnez au moins un agent.");

    const agents = check(
      await db()
        .from("gis_staff_effective")
        .select("matricule, nom_complet, poste, departement, statut_effectif")
        .in("matricule", agentsIds),
      "Lecture des agents",
    ) as { matricule: string; nom_complet: string; poste: string; departement: string; statut_effectif: string }[];
    const inactive = agentsIds.filter((m) => !agents.some((a) => a.matricule === m && a.statut_effectif === "ACTIF"));
    if (inactive.length > 0) {
      throw new HttpError(400, `Agents introuvables ou non actifs : ${inactive.join(", ")}.`);
    }
    serviceConcerne = objet;
    // Instantané des agents au moment de l'émission : une réimpression reste identique.
    details = {
      objet,
      materiel: observations,
      agents: agentsIds.map((m) => {
        const a = agents.find((x) => x.matricule === m)!;
        return { matricule: a.matricule, nom_complet: a.nom_complet, poste: a.poste, departement: a.departement };
      }),
    };
  } else {
    prochainControle = date(body, "prochain_controle", "Le prochain contrôle");
    if (prochainControle && prochainControle < dateIntervention) {
      throw new HttpError(400, "Le prochain contrôle précède la date d'intervention.");
    }
    const services = textList(body, "services", "Les services", 8, 60);
    const superviseur = text(body, "superviseur", "Le superviseur", { max: 120 });
    serviceConcerne = services.join(", ") || null;
    details = { services, superviseur };
  }

  const reference = await nextReference(typeDoc);
  const hash = await hmacHex(
    requireEnv("GIS_SIGNING_SECRET"),
    documentMessage({ reference, type_doc: typeDoc, client_nom: clientNom, date_intervention: dateIntervention }),
  );

  const inserted = check(
    await db()
      .from("gis_documents")
      .insert({
        reference,
        type_doc: typeDoc,
        client_nom: clientNom,
        site_adresse: siteAdresse,
        service_concerne: serviceConcerne,
        agents_ids: agentsIds,
        date_intervention: dateIntervention,
        date_fin: dateFin,
        prochain_controle: prochainControle,
        observations,
        details,
        verification_hash: hash,
        issued_by: actor.id,
        issued_by_name: actor.name,
      })
      .select(DOC_COLUMNS)
      .single(),
    "Émission du document",
  ) as { verification_hash: string };

  await notify(
    `[GIS Studio] Document émis : ${reference}`,
    `<p>Document <strong>${escapeHtml(typeDoc)}</strong> émis pour <strong>${escapeHtml(clientNom)}</strong>
     par ${escapeHtml(actor.name)}.</p><p>Référence : <strong>${escapeHtml(reference)}</strong><br>
     Code d'authenticité : <code>${shortCode(hash)}</code></p>`,
  );

  return { document: withCode(inserted) };
}

export async function cancelDocument(actor: Actor, body: Json) {
  requireDirection(actor);
  const ref = String(body.reference ?? "").trim().toUpperCase();
  if (!DOC_REF_RE.test(ref) || ref.startsWith("GIS-INT-")) throw new HttpError(400, "Référence invalide.");
  const motif = text(body, "motif", "Le motif d'annulation", { min: 3, max: 300, required: true });

  const updated = check(
    await db()
      .from("gis_documents")
      .update({ statut: "ANNULE", annule_at: new Date().toISOString(), annule_by: actor.id, annule_motif: motif })
      .eq("reference", ref)
      .neq("statut", "ANNULE")
      .select(DOC_COLUMNS)
      .maybeSingle(),
    "Annulation du document",
  ) as { verification_hash: string } | null;
  if (!updated) throw new HttpError(404, "Document introuvable ou déjà annulé.");
  await audit(actor, "document.cancel", ref, { motif });
  return { document: withCode(updated) };
}

// ---------------------------------------------------------------------------
// Fiches d'intervention terrain
// ---------------------------------------------------------------------------

const INT_COLUMNS =
  "id, reference, client_nom, site_adresse, superviseur_nom, date_intervention, produits_appliques, observations, recommandations, signature_client_path, signature_superviseur_path, verification_hash, created_by_name, created_at";

interface InterventionRow {
  verification_hash: string;
  signature_client_path: string | null;
  signature_superviseur_path: string | null;
  [key: string]: unknown;
}

async function presentInterventions(rows: InterventionRow[]) {
  const urls = await signedUrls(rows.flatMap((r) => [r.signature_client_path, r.signature_superviseur_path]));
  return rows.map(({ signature_client_path, signature_superviseur_path, ...rest }) => ({
    ...withCode(rest as InterventionRow),
    signature_client_url: signature_client_path ? urls.get(signature_client_path) ?? null : null,
    signature_superviseur_url: signature_superviseur_path ? urls.get(signature_superviseur_path) ?? null : null,
  }));
}

export async function listInterventions() {
  const rows = check(
    await db().from("gis_interventions").select(INT_COLUMNS).order("created_at", { ascending: false }).limit(200),
    "Registre des interventions",
  ) as InterventionRow[];
  return { interventions: await presentInterventions(rows) };
}

export async function saveIntervention(actor: Actor, body: Json) {
  const clientNom = text(body, "client_nom", "Le nom du client", { min: 2, max: 160, required: true })!;
  const site = text(body, "site_adresse", "L'adresse du site", { max: 200 });
  const superviseur = text(body, "superviseur_nom", "Le superviseur", { max: 120 });
  const produits = textList(body, "produits_appliques", "Les produits", 12, 80);
  const observations = text(body, "observations", "Les observations", { max: 2000 });
  const recommandations = text(body, "recommandations", "Les consignes", { max: 2000 });
  const dateIntervention = todayKinshasa();

  const sigClient = body.signature_client ? decodeImage(body.signature_client, "La signature client", 300_000) : null;
  const sigSup = body.signature_superviseur
    ? decodeImage(body.signature_superviseur, "La signature superviseur", 300_000)
    : null;

  const reference = await nextReference("INTERVENTION");
  const hash = await hmacHex(
    requireEnv("GIS_SIGNING_SECRET"),
    documentMessage({ reference, type_doc: "INTERVENTION", client_nom: clientNom, date_intervention: dateIntervention }),
  );

  const [clientPath, supPath] = await Promise.all([
    sigClient ? putImage("signatures", `${reference}-client`, sigClient) : Promise.resolve(null),
    sigSup ? putImage("signatures", `${reference}-superviseur`, sigSup) : Promise.resolve(null),
  ]);

  const inserted = check(
    await db()
      .from("gis_interventions")
      .insert({
        reference,
        client_nom: clientNom,
        site_adresse: site,
        superviseur_nom: superviseur,
        date_intervention: dateIntervention,
        produits_appliques: produits,
        observations,
        recommandations,
        signature_client_path: clientPath,
        signature_superviseur_path: supPath,
        verification_hash: hash,
        created_by: actor.id,
        created_by_name: actor.name,
      })
      .select(INT_COLUMNS)
      .single(),
    "Enregistrement de la fiche",
  ) as InterventionRow;

  const [intervention] = await presentInterventions([inserted]);
  return { intervention };
}

// ---------------------------------------------------------------------------
// Notification e-mail facultative (Resend ou Brevo)
// ---------------------------------------------------------------------------

async function notify(subject: string, html: string): Promise<void> {
  const to = Deno.env.get("GIS_NOTIFY_EMAIL");
  if (!to) return;
  const from = Deno.env.get("GIS_FROM_EMAIL") ?? "GIS Studio <noreply@gis-rdc.com>";
  try {
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (resendKey) {
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [to], subject, html }),
        signal: AbortSignal.timeout(5000),
      });
      return;
    }
    const brevoKey = Deno.env.get("BREVO_API_KEY");
    if (brevoKey) {
      await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": brevoKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          sender: { name: "GIS Brand Studio", email: from.replace(/.*<|>.*$/g, "") },
          to: [{ email: to }],
          subject,
          htmlContent: html,
        }),
        signal: AbortSignal.timeout(5000),
      });
    }
  } catch (err) {
    console.error("notification:", err);
  }
}
