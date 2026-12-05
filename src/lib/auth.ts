// Client d'authentification GIS Connect (Supabase Auth du projet GIS Factura).
// Le front ne parle à aucune table : il obtient seulement un jeton de session,
// que les Edge Functions de GIS Projects vérifient auprès de Connect.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "../config.ts";

let client: SupabaseClient | null = null;

export function connect(): SupabaseClient {
  if (!client) {
    client = createClient(config.connectUrl, config.connectPublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: "gis-studio-connect-session",
      },
    });
  }
  return client;
}

export async function accessToken(): Promise<string | null> {
  const { data } = await connect().auth.getSession();
  return data.session?.access_token ?? null;
}

/** Message lisible pour une erreur de connexion Supabase Auth. */
export function signInErrorMessage(err: { message?: string; status?: number; code?: string }): string {
  if (err.code === "invalid_credentials" || /invalid login credentials/i.test(err.message ?? "")) {
    return "E-mail ou mot de passe incorrect.";
  }
  if (err.code === "email_not_confirmed") return "Adresse e-mail non confirmée dans GIS Connect.";
  if (err.status === 429 || err.code === "over_request_rate_limit") {
    return "Trop de tentatives. Patientez quelques minutes.";
  }
  if (err.code === "user_banned") return "Ce compte GIS Connect est bloqué.";
  return "Connexion impossible. Vérifiez votre réseau et réessayez.";
}
