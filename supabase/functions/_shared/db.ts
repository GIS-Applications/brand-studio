import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.47.10";
import { HttpError, requireEnv } from "./http.ts";

export const BUCKET = "gis-assets";

let client: SupabaseClient | null = null;

/** Client service_role de GIS Projects. N'est jamais exposé au navigateur. */
export function db(): SupabaseClient {
  if (!client) {
    client = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

/** Lève une erreur contrôlée et journalise le détail côté serveur uniquement. */
export function check<T>(result: { data: T; error: { message: string; code?: string } | null }, what: string): T {
  if (result.error) {
    console.error(`${what}:`, result.error.message);
    if (result.error.code === "23505") throw new HttpError(409, `${what} : cet élément existe déjà.`);
    if (result.error.code === "23514") throw new HttpError(400, `${what} : valeur refusée par les contrôles.`);
    throw new HttpError(500, `${what} : opération impossible.`);
  }
  return result.data;
}

/** Limitation de débit (fenêtre fixe). */
export async function rateLimit(bucket: string, key: string, limit: number, windowSeconds: number): Promise<void> {
  const { data, error } = await db().rpc("gis_rate_hit", {
    p_bucket: bucket,
    p_key: key,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error("rate limit:", error.message);
    return; // on ne bloque pas le service si le compteur est indisponible
  }
  if (data === false) {
    throw new HttpError(429, "Trop de requêtes. Réessayez dans un instant.", "RATE_LIMITED");
  }
}

/** Purge occasionnelle (journaux > 90 jours, compteurs > 1 jour). */
export function maybePurge(): void {
  if (Math.random() < 0.02) {
    db().rpc("gis_purge_old_rows").then(({ error }) => {
      if (error) console.error("purge:", error.message);
    });
  }
}

/** URLs signées pour une liste de chemins du bucket privé. */
export async function signedUrls(paths: (string | null | undefined)[], expiresIn = 3600): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  const out = new Map<string, string>();
  if (unique.length === 0) return out;
  const { data, error } = await db().storage.from(BUCKET).createSignedUrls(unique, expiresIn);
  if (error) {
    console.error("signed urls:", error.message);
    return out;
  }
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) out.set(item.path, item.signedUrl);
  }
  return out;
}

/** Date du jour à Kinshasa (UTC+1), format AAAA-MM-JJ. */
export function todayKinshasa(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kinshasa" }).format(new Date());
}
