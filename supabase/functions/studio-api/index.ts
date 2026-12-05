// ============================================================================
// studio-api — API authentifiée du GIS Brand & Print Studio
// POST /functions/v1/studio-api  { "action": "...", ...paramètres }
// Authorization: Bearer <jeton de session GIS Connect>
//
// Remplace issue-document et le PIN Direction (constats C1, C2, E3, E6).
// Rôles : dg = direction ; supervisor, team_lead = operateur.
// directory.list : annuaire GIS Connect pour préremplir la création d'un agent.
// ============================================================================

import { HttpError, serve } from "../_shared/http.ts";
import { requireDirection, requireSession } from "../_shared/connect.ts";
import { check, db, rateLimit } from "../_shared/db.ts";
import { obj } from "../_shared/validate.ts";
import { listStaff, saveStaff, setStaffStatus } from "./staff.ts";
import { listDirectory } from "./directory.ts";
import { cancelDocument, issueDocument, listDocuments, listInterventions, saveIntervention } from "./documents.ts";
import { getSettings, updateSettings } from "./settings.ts";

async function dashboard() {
  const count = async (table: string, filter?: (q: any) => any) => {
    let q = db().from(table).select("id", { count: "exact", head: true });
    if (filter) q = filter(q);
    const { count: n, error } = await q;
    if (error) console.error("count", table, error.message);
    return n ?? 0;
  };
  const [staffActive, certs, missions, interventions, recentDocs, recentInts, recentAudit] = await Promise.all([
    count("gis_staff_effective", (q) => q.eq("statut_effectif", "ACTIF")),
    count("gis_documents", (q) => q.in("type_doc", ["CERTIFICAT_3D", "MACARON"]).neq("statut", "ANNULE")),
    count("gis_documents", (q) => q.eq("type_doc", "ORDRE_MISSION").neq("statut", "ANNULE")),
    count("gis_interventions"),
    db().from("gis_documents").select("reference, type_doc, client_nom, issued_by_name, created_at").order("created_at", { ascending: false }).limit(8),
    db().from("gis_interventions").select("reference, client_nom, created_by_name, created_at").order("created_at", { ascending: false }).limit(8),
    db().from("gis_audit_log").select("action, target, actor_name, created_at").order("created_at", { ascending: false }).limit(8),
  ]);

  const labels: Record<string, string> = {
    CERTIFICAT_3D: "Certificat 3D émis",
    MACARON: "Macaron émis",
    ORDRE_MISSION: "Ordre de mission émis",
    "staff.set_status": "Statut de badge modifié",
    "settings.update": "Paramètres modifiés",
    "document.cancel": "Document annulé",
  };
  const activity = [
    ...(recentDocs.data ?? []).map((d) => ({
      title: `${labels[d.type_doc] ?? "Document émis"} : ${d.reference}`,
      meta: `${d.client_nom}${d.issued_by_name ? ` — par ${d.issued_by_name}` : ""}`,
      at: d.created_at,
    })),
    ...(recentInts.data ?? []).map((i) => ({
      title: `Fiche terrain signée : ${i.reference}`,
      meta: `${i.client_nom}${i.created_by_name ? ` — par ${i.created_by_name}` : ""}`,
      at: i.created_at,
    })),
    ...(recentAudit.data ?? []).map((a) => ({
      title: `${labels[a.action] ?? a.action} : ${a.target ?? ""}`,
      meta: a.actor_name ? `par ${a.actor_name}` : "",
      at: a.created_at,
    })),
  ]
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 12);

  return { kpi: { staffActive, certs, missions, interventions }, activity };
}

async function auditTrail() {
  const [logs, actions] = await Promise.all([
    db().from("gis_verification_logs").select("kind, subject, resultat, checked_at").order("checked_at", { ascending: false }).limit(100),
    db().from("gis_audit_log").select("action, target, actor_name, details, created_at").order("created_at", { ascending: false }).limit(100),
  ]);
  return {
    verifications: check(logs, "Journal des vérifications"),
    actions: check(actions, "Journal d'audit"),
  };
}

serve({ publicEndpoint: false, methods: ["POST"], name: "studio-api" }, async (req) => {
  const { actor, token } = await requireSession(req);
  await rateLimit("studio-api", actor.id, 240, 60);

  const length = Number(req.headers.get("content-length") ?? "0");
  if (length > 6_000_000) throw new HttpError(413, "Requête trop volumineuse.");
  const body = obj(await req.json().catch(() => null));
  const action = String(body.action ?? "");

  switch (action) {
    case "session":
      return {
        user: { id: actor.id, name: actor.name, role: actor.role, connect_role: actor.connectRole },
        ...(await getSettings()),
      };
    case "dashboard":
      return await dashboard();
    case "staff.list":
      return await listStaff();
    case "staff.save":
      return await saveStaff(actor, body, token);
    case "directory.list":
      return await listDirectory(token, body);
    case "staff.set_status":
      return await setStaffStatus(actor, body);
    case "documents.list":
      return await listDocuments(body);
    case "documents.issue":
      return await issueDocument(actor, body);
    case "documents.cancel":
      return await cancelDocument(actor, body);
    case "interventions.list":
      return await listInterventions();
    case "interventions.save":
      return await saveIntervention(actor, body);
    case "settings.get":
      return await getSettings();
    case "settings.update":
      return await updateSettings(actor, body);
    case "audit.list":
      requireDirection(actor);
      return await auditTrail();
    default:
      throw new HttpError(400, "Action inconnue.");
  }
});
