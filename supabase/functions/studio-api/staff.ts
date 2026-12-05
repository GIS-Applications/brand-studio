import { check, db, signedUrls } from "../_shared/db.ts";
import { HttpError } from "../_shared/http.ts";
import { type Actor, requireDirection } from "../_shared/connect.ts";
import { date, decodeImage, type Json, matricule, text } from "../_shared/validate.ts";
import { putImage, removeFiles } from "./storage.ts";
import { audit } from "./audit.ts";
import { connectUserIdParam, dbDeps, type DirectoryDeps, verifyConnectLink } from "./directory.ts";

const STAFF_COLUMNS =
  "id, matricule, nom_complet, poste, departement, telephone, email, photo_path, statut, statut_effectif, date_expiration, created_at, updated_at, connect_user_id";

interface StaffRow {
  id: string;
  matricule: string;
  photo_path: string | null;
  [key: string]: unknown;
}

async function withPhotos(rows: StaffRow[]) {
  const urls = await signedUrls(rows.map((r) => r.photo_path));
  return rows.map(({ photo_path, ...rest }) => ({
    ...rest,
    photo_url: photo_path ? urls.get(photo_path) ?? null : null,
  }));
}

export async function listStaff() {
  const rows = check(
    await db().from("gis_staff_effective").select(STAFF_COLUMNS).order("nom_complet", { ascending: true }).limit(2000),
    "Liste du personnel",
  ) as StaffRow[];
  return { staff: await withPhotos(rows) };
}

/**
 * Création ou mise à jour d'un agent.
 * Le statut n'est PAS modifiable ici (constat E3) : un nouvel agent est ACTIF,
 * seule la Direction change ensuite le statut via staff.set_status.
 *
 * connect_user_id (facultatif) lie l'agent à un compte GIS Connect. Il n'est pris
 * en compte qu'à la création, après vérification dans l'annuaire Connect ; à la
 * mise à jour il est ignoré (les informations ne sont copiées qu'une fois).
 */
export async function saveStaff(actor: Actor, body: Json, token: string, deps: DirectoryDeps = dbDeps) {
  const mat = matricule(body.matricule);
  const payload = {
    nom_complet: text(body, "nom_complet", "Le nom complet", { min: 2, max: 120, required: true }),
    poste: text(body, "poste", "Le poste", { min: 2, max: 120, required: true }),
    departement: text(body, "departement", "Le département", { min: 2, max: 80, required: true }),
    telephone: text(body, "telephone", "Le téléphone", { max: 40 }),
    email: text(body, "email", "L'e-mail", { max: 160 }),
    date_expiration: date(body, "date_expiration", "La date d'expiration", true),
    updated_by: actor.id,
    updated_by_name: actor.name,
  };
  if (payload.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) {
    throw new HttpError(400, "L'e-mail n'est pas valide.");
  }

  const existing = check(
    await db().from("gis_staff").select("id, photo_path").eq("matricule", mat).maybeSingle(),
    "Lecture de l'agent",
  ) as { id: string; photo_path: string | null } | null;

  // Lien Connect : création uniquement, contrôlé avant tout envoi de photo.
  const connectUserId = existing ? null : connectUserIdParam(body.connect_user_id);
  if (connectUserId) await verifyConnectLink(token, connectUserId, deps);

  let photoPath = existing?.photo_path ?? null;
  const oldPhoto = photoPath;
  if (body.photo !== undefined && body.photo !== null) {
    photoPath = await putImage("staff", mat, decodeImage(body.photo, "La photo", 1_200_000));
  } else if (body.remove_photo === true) {
    photoPath = null;
  }

  let id: string;
  if (existing) {
    check(
      await db().from("gis_staff").update({ ...payload, photo_path: photoPath }).eq("id", existing.id),
      "Mise à jour de l'agent",
    );
    id = existing.id;
  } else {
    const result = await db()
      .from("gis_staff")
      .insert({
        ...payload,
        matricule: mat,
        photo_path: photoPath,
        statut: "ACTIF",
        connect_user_id: connectUserId,
        created_by: actor.id,
        created_by_name: actor.name,
      })
      .select("id")
      .single();
    if (result.error?.code === "23505" && connectUserId) {
      // Création simultanée pour la même personne : l'index unique a tranché.
      if (photoPath && photoPath !== oldPhoto) await removeFiles([photoPath]);
      const other = await deps.linkedMatricule(connectUserId);
      if (other) throw new HttpError(409, `Cette personne a déjà un badge (matricule ${other}).`, "ALREADY_BADGED");
    }
    const inserted = check(result, "Création de l'agent") as { id: string };
    id = inserted.id;
  }

  if (oldPhoto && oldPhoto !== photoPath) await removeFiles([oldPhoto]);

  const row = check(
    await db().from("gis_staff_effective").select(STAFF_COLUMNS).eq("id", id).single(),
    "Lecture de l'agent",
  ) as StaffRow;
  const [staff] = await withPhotos([row]);
  return { staff, created: !existing };
}

export async function setStaffStatus(actor: Actor, body: Json) {
  requireDirection(actor);
  const mat = matricule(body.matricule);
  const statut = String(body.statut ?? "").toUpperCase();
  if (!["ACTIF", "SUSPENDU", "EXPIRE"].includes(statut)) throw new HttpError(400, "Statut invalide.");
  const motif = text(body, "motif", "Le motif", { max: 300 });

  const before = check(
    await db().from("gis_staff").select("id, statut").eq("matricule", mat).maybeSingle(),
    "Lecture de l'agent",
  ) as { id: string; statut: string } | null;
  if (!before) throw new HttpError(404, "Agent introuvable.");

  check(
    await db().from("gis_staff").update({ statut, updated_by: actor.id, updated_by_name: actor.name }).eq("id", before.id),
    "Changement de statut",
  );
  await audit(actor, "staff.set_status", mat, { avant: before.statut, apres: statut, motif });

  const row = check(
    await db().from("gis_staff_effective").select(STAFF_COLUMNS).eq("id", before.id).single(),
    "Lecture de l'agent",
  ) as StaffRow;
  const [staff] = await withPhotos([row]);
  return { staff };
}
