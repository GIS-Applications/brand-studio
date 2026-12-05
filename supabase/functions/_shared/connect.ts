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

// Petit cache par instance pour éviter un aller-retour à chaque clic (60 s).
const cache = new Map<string, { actor: Actor; expires: number }>();

export async function requireActor(req: Request): Promise<Actor> {
  const header = req.headers.get("authorization") ?? "";
  const match = /^Bearer\s+([A-Za-z0-9._-]+)$/.exec(header);
  if (!match) throw new HttpError(401, "Connexion requise.", "UNAUTHENTICATED");
  const token = match[1];

  const cached = cache.get(token);
  if (cached && cached.expires > Date.now()) return cached.actor;

  const url = requireEnv("CONNECT_URL").replace(/\/+$/, "");
  const key = requireEnv("CONNECT_ANON_KEY");

  let res: Response;
  try {
    res = await fetch(`${url}/rest/v1/rpc/my_profile`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Content-Profile": "connect",
        "Accept-Profile": "connect",
      },
      body: "{}",
      signal: AbortSignal.timeout(8000),
    });
  } catch (err) {
    console.error("connect fetch:", err);
    throw new HttpError(502, "GIS Connect est injoignable. Réessayez.", "CONNECT_UNAVAILABLE");
  }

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
  return actor;
}

export function requireDirection(actor: Actor): void {
  if (actor.role !== "direction") {
    throw new HttpError(403, "Action réservée à la Direction Générale.", "DIRECTION_ONLY");
  }
}
