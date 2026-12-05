// Configuration publique, lue au build depuis les variables VITE_* (voir .env.example).
// Aucune clé n'est jamais saisie dans l'interface ni stockée dans le navigateur.

function required(name: string, value: string | undefined): string {
  const v = (value ?? "").trim();
  if (!v) throw new Error(`Configuration manquante : ${name} (voir .env.example).`);
  return v;
}

function httpsUrl(name: string, value: string | undefined): string {
  const v = required(name, value).replace(/\/+$/, "");
  if (!v.startsWith("https://")) throw new Error(`Configuration invalide : ${name} doit être en https.`);
  return v;
}

export const config = {
  connectUrl: httpsUrl("VITE_CONNECT_URL", import.meta.env.VITE_CONNECT_URL),
  connectPublishableKey: required("VITE_CONNECT_PUBLISHABLE_KEY", import.meta.env.VITE_CONNECT_PUBLISHABLE_KEY),
  functionsUrl: httpsUrl("VITE_FUNCTIONS_URL", import.meta.env.VITE_FUNCTIONS_URL),
  publicAppUrl: (import.meta.env.VITE_PUBLIC_APP_URL ?? "").trim().replace(/\/+$/, ""),
} as const;
