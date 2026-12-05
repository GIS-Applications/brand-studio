// Lecture et contrôle de public/_headers (en-têtes des assets Cloudflare Workers).
// Le fichier est statique ; ce module vérifie au build et en test que la CSP
// autorise bien les hôtes configurés par les variables VITE_*.

export type HeaderRules = Map<string, Record<string, string>>;

/** Analyse la syntaxe _headers : un motif de chemin, puis des lignes « Nom: valeur » indentées. */
export function parseHeaders(text: string): HeaderRules {
  const rules: HeaderRules = new Map();
  let current: Record<string, string> | null = null;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim() || raw.trimStart().startsWith("#")) continue;
    if (!/^\s/.test(raw)) {
      current = {};
      rules.set(raw.trim(), current);
      continue;
    }
    if (!current) throw new Error(`_headers : en-tête hors d'une règle : ${raw.trim()}`);
    const i = raw.indexOf(":");
    if (i < 0) throw new Error(`_headers : ligne invalide : ${raw.trim()}`);
    current[raw.slice(0, i).trim()] = raw.slice(i + 1).trim();
  }
  return rules;
}

/** Directives CSP sous forme { directive: [sources] }. */
export function cspDirectives(csp: string): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const part of csp.split(";")) {
    const [name, ...values] = part.trim().split(/\s+/);
    if (name) out[name] = values;
  }
  return out;
}

/** Origine https d'une URL de configuration ; lève une erreur explicite sinon. */
export function httpsOrigin(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Variable ${name} manquante (voir .env.example).`);
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`Variable ${name} invalide : ${value}`);
  }
  if (url.protocol !== "https:") throw new Error(`Variable ${name} : https obligatoire.`);
  return url.origin;
}

/** Vérifie que la CSP globale laisse passer les hôtes Supabase configurés. */
export function assertCspAllows(headersText: string, env: { VITE_CONNECT_URL?: string; VITE_FUNCTIONS_URL?: string }): void {
  const csp = parseHeaders(headersText).get("/*")?.["Content-Security-Policy"];
  if (!csp) throw new Error("public/_headers : Content-Security-Policy absente de la règle /*.");
  const d = cspDirectives(csp);
  const connect = httpsOrigin("VITE_CONNECT_URL", env.VITE_CONNECT_URL);
  const functions = httpsOrigin("VITE_FUNCTIONS_URL", env.VITE_FUNCTIONS_URL);
  const missing = [
    !d["connect-src"]?.includes(connect) && `connect-src ${connect}`,
    !d["connect-src"]?.includes(functions) && `connect-src ${functions}`,
    !d["img-src"]?.includes(functions) && `img-src ${functions}`,
  ].filter(Boolean);
  if (missing.length) {
    throw new Error(`public/_headers : la CSP doit autoriser ${missing.join(", ")} (hôtes des variables VITE_*).`);
  }
}
