// Vérification du compte GIS Connect (projet GIS Factura, schéma connect).
// Le navigateur envoie le jeton de session Connect ; on demande à Connect
// le profil correspondant via connect.my_profile(), qui ne renvoie une ligne
// que pour un compte actif. Aucun secret de GIS Factura n'est stocké ici.

import { HttpError, requireEnv } from "./http.ts";

export type StudioRole = "direction" | "operateur";

export interface Actor {
  id: string;
  name: string;
  role: StudioRole;
  connectRole: string;
}

/** Correspondance des rôles Connect (décision du 05/12/2026). */
export function studioRoleFor(appRole: string): StudioRole | null {
  switch (appRole) {
    case "dg":
      return "direction";
    case "supervisor":
    case "team_lead":
      return "operateur";
    default:
      return null;
  }
}

interface ConnectProfile {
  id: string;
  full_name: string | null;
  app_role: string;
  is_active: boolean;
  must_change_password: boolean | null;
}

/** Session validée : l'acteur et le jeton Connect qui l'a authentifié. */
export interface Session {
  actor: Actor;
  /** Jeton de session GIS Connect, à réutiliser pour les appels à Connect au nom de l'utilisateur. */
  token: string;
}

/** Jeton Bearer de la requête, ou 401. */
export function bearerToken(req: Request): string {
  const header = req.headers.get("authorization") ?? "";
  const match = /^Bearer\s+([A-Za-z0-9._-]+)$/.exec(header);
  if (!match) throw new HttpError(401, "Connexion requise.", "UNAUTHENTICATED");
  return match[1];
}

/**
 * Appelle une fonction RPC du schéma connect avec le jeton de l'utilisateur
 * (les droits sont ceux de l'utilisateur, pas un secret du studio).
 * Renvoie la réponse brute : chaque appelant traduit lui-même les statuts d'erreur.
 */
export async function connectRpc(token: string, fn: string, body: Record<string, unknown>): Promise<Response> {
  const url = requireEnv("CONNECT_URL").replace(/\/+$/, "");
  const key = requireEnv("CONNECT_ANON_KEY");
  try {
    return await fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Content-Profile": "connect",
        "Accept-Profile": "connect",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
  } catch (err) {
    console.error(`connect ${fn}:`, err);
    throw new HttpError(502, "GIS Connect est injoignable. Réessayez.", "CONNECT_UNAVAILABLE");
  }
}

// Petit cache par instance pour éviter un aller-retour à chaque clic (60 s),
// indexé par jeton : un jeton déjà validé redonne le même acteur.
const cache = new Map<string, { actor: Actor; expires: number }>();

/** Valide le jeton auprès de Connect et renvoie l'acteur avec ce jeton. */
export async function requireSession(req: Request): Promise<Session> {
  const token = bearerToken(req);

  const cached = cache.get(token);
  if (cached && cached.expires > Date.now()) return { actor: cached.actor, token };

  const res = await connectRpc(token, "my_profile", {});
  if (res.status === 401 || res.status === 403) {
    throw new HttpError(401, "Session expirée. Reconnectez-vous.", "UNAUTHENTICATED");
  }
  if (!res.ok) {
    console.error("connect status:", res.status, await res.text().catch(() => ""));
    throw new HttpError(502, "GIS Connect a renvoyé une erreur.", "CONNECT_UNAVAILABLE");
  }

  const rows = (await res.json()) as ConnectProfile[] | ConnectProfile | null;
  const profile = Array.isArray(rows) ? rows[0] : rows;
  if (!profile || !profile.is_active) {
    throw new HttpError(403, "Compte GIS Connect inactif ou introuvable.", "INACTIVE");
  }
  if (profile.must_change_password) {
    throw new HttpError(403, "Changez d'abord votre mot de passe dans GIS Connect.", "MUST_CHANGE_PASSWORD");
  }
  const role = studioRoleFor(profile.app_role);
  if (!role) {
    throw new HttpError(403, "Votre rôle GIS Connect ne donne pas accès au studio.", "FORBIDDEN_ROLE");
  }

  const actor: Actor = {
    id: profile.id,
    name: profile.full_name?.trim() || "Utilisateur GIS",
    role,
    connectRole: profile.app_role,
  };
  cache.set(token, { actor, expires: Date.now() + 60_000 });
  if (cache.size > 500) cache.clear();
  return { actor, token };
}

/** Compatibilité : l'acteur seul. */
export async function requireActor(req: Request): Promise<Actor> {
  return (await requireSession(req)).actor;
}

export function requireDirection(actor: Actor): void {
  if (actor.role !== "direction") {
    throw new HttpError(403, "Action réservée à la Direction Générale.", "DIRECTION_ONLY");
  }
}
