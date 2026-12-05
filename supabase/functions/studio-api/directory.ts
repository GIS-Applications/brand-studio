// Annuaire GIS Connect pour la création des badges (action directory.list).
// Connect fournit les comptes actifs (connect.list_staff_directory, appelée avec
// le jeton de l'utilisateur) ; le studio indique qui a déjà un badge.
// Les informations ne sont copiées qu'une fois, à la création de l'agent.

import { check, db } from "../_shared/db.ts";
import { connectRpc } from "../_shared/connect.ts";
import { HttpError } from "../_shared/http.ts";
import type { Json } from "../_shared/validate.ts";

export const DIRECTORY_LIMIT = 200;
/** Plafond de connect.list_staff_directory : sert à vérifier un identifiant côté serveur. */
export const DIRECTORY_MAX = 500;
export const SEARCH_MAX = 100;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ConnectPerson {
  id: string;
  full_name: string;
  job_title: string | null;
  email: string | null;
}

export interface DirectoryPerson extends ConnectPerson {
  already_badged: boolean;
  matricule: string | null;
}

export interface StaffLink {
  connect_user_id: string;
  matricule: string;
}

/** Accès aux données, remplaçable dans les tests. */
export interface DirectoryDeps {
  /** Agents déjà liés à un compte Connect. */
  links(): Promise<StaffLink[]>;
  /** Matricule de l'agent déjà lié à ce compte, ou null. */
  linkedMatricule(connectUserId: string): Promise<string | null>;
}

export const dbDeps: DirectoryDeps = {
  async links() {
    return check(
      await db().from("gis_staff").select("connect_user_id, matricule").not("connect_user_id", "is", null).limit(5000),
      "Liens GIS Connect",
    ) as StaffLink[];
  },
  async linkedMatricule(connectUserId) {
    const row = check(
      await db().from("gis_staff").select("matricule").eq("connect_user_id", connectUserId).maybeSingle(),
      "Lien GIS Connect",
    ) as { matricule: string } | null;
    return row?.matricule ?? null;
  },
};

/** Texte de recherche : chaîne facultative, espaces retirés, 100 caractères au plus. */
export function searchParam(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new HttpError(400, "Recherche : format invalide.");
  // deno-lint-ignore no-control-regex -- retrait volontaire des caractères de contrôle
  const s = value.replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, SEARCH_MAX).trim();
  return s || null;
}

/** Identifiant de compte Connect (uuid), ou null s'il est absent. */
export function connectUserIdParam(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !UUID_RE.test(value.trim())) {
    throw new HttpError(400, "Identifiant GIS Connect invalide.");
  }
  return value.trim().toLowerCase();
}

/** Appelle connect.list_staff_directory au nom de l'utilisateur. */
export async function fetchConnectDirectory(token: string, search: string | null, limit = DIRECTORY_LIMIT): Promise<ConnectPerson[]> {
  const res = await connectRpc(token, "list_staff_directory", { p_search: search, p_limit: limit });
  if (res.status === 401) {
    throw new HttpError(401, "Session expirée. Reconnectez-vous.", "UNAUTHENTICATED");
  }
  if (res.status === 403) {
    // Code distinct des refus de session : le studio reste ouvert, seul l'annuaire est refusé.
    throw new HttpError(403, "Accès à l'annuaire GIS Connect refusé.", "DIRECTORY_FORBIDDEN");
  }
  if (!res.ok) {
    console.error("connect list_staff_directory:", res.status, await res.text().catch(() => ""));
    throw new HttpError(502, "L'annuaire GIS Connect est indisponible. Utilisez la saisie manuelle.", "CONNECT_UNAVAILABLE");
  }
  const rows = (await res.json().catch(() => null)) as unknown;
  if (!Array.isArray(rows)) {
    throw new HttpError(502, "L'annuaire GIS Connect a renvoyé une réponse invalide.", "CONNECT_UNAVAILABLE");
  }
  return rows
    .filter((r): r is ConnectPerson => Boolean(r) && typeof r.id === "string" && UUID_RE.test(r.id))
    .map((r) => ({
      id: r.id.toLowerCase(),
      full_name: typeof r.full_name === "string" ? r.full_name : "",
      job_title: typeof r.job_title === "string" && r.job_title.trim() ? r.job_title : null,
      email: typeof r.email === "string" && r.email.trim() ? r.email : null,
    }));
}

/** Ajoute already_badged et matricule à chaque personne de l'annuaire. */
export function enrichDirectory(people: ConnectPerson[], links: StaffLink[]): DirectoryPerson[] {
  const byId = new Map(links.map((l) => [l.connect_user_id.toLowerCase(), l.matricule]));
  return people.map((p) => {
    const matricule = byId.get(p.id) ?? null;
    return { ...p, already_badged: matricule !== null, matricule };
  });
}

/** Action directory.list { search?: string }. */
export async function listDirectory(token: string, body: Json, deps: DirectoryDeps = dbDeps) {
  const search = searchParam(body.search);
  const [people, links] = await Promise.all([fetchConnectDirectory(token, search), deps.links()]);
  return { people: enrichDirectory(people, links) };
}

/**
 * Contrôle d'un lien demandé à la création d'un agent : identifiant valide,
 * pas déjà badgé, et présent dans l'annuaire Connect tel que l'utilisateur le voit.
 * Ne fait pas confiance au client : l'annuaire est relu côté serveur.
 */
export async function verifyConnectLink(token: string, connectUserId: string, deps: DirectoryDeps = dbDeps): Promise<ConnectPerson> {
  const existing = await deps.linkedMatricule(connectUserId);
  if (existing) {
    throw new HttpError(409, `Cette personne a déjà un badge (matricule ${existing}).`, "ALREADY_BADGED");
  }
  const people = await fetchConnectDirectory(token, null, DIRECTORY_MAX);
  const person = people.find((p) => p.id === connectUserId);
  if (!person) {
    throw new HttpError(400, "Ce compte n'existe pas dans l'annuaire GIS Connect (ou il est inactif).", "CONNECT_USER_UNKNOWN");
  }
  return person;
}
