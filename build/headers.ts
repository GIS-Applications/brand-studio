// Génère le fichier _headers de Cloudflare Pages (CSP stricte, HSTS) à partir
// des variables VITE_*, pour que la CSP n'autorise que les deux projets Supabase
// réellement utilisés.

export interface HeaderEnv {
  VITE_CONNECT_URL?: string;
  VITE_FUNCTIONS_URL?: string;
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

export function contentSecurityPolicy(env: HeaderEnv): string {
  const connect = httpsOrigin("VITE_CONNECT_URL", env.VITE_CONNECT_URL);
  const functions = httpsOrigin("VITE_FUNCTIONS_URL", env.VITE_FUNCTIONS_URL);
  const directives: [string, string[]][] = [
    ["default-src", ["'self'"]],
    ["script-src", ["'self'"]],
    // Attributs style de React et feuilles injectées par html2canvas lors des exports.
    ["style-src", ["'self'", "'unsafe-inline'"]],
    // Photos, cachet et signatures : URL signées du stockage privé de GIS Projects.
    ["img-src", ["'self'", "data:", "blob:", functions]],
    ["font-src", ["'self'", "data:"]],
    ["connect-src", ["'self'", connect, functions]],
    ["frame-src", ["'self'"]],
    ["worker-src", ["'self'", "blob:"]],
    ["manifest-src", ["'self'"]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'none'"]],
    ["form-action", ["'self'"]],
    ["frame-ancestors", ["'none'"]],
  ];
  return [...directives.map(([k, v]) => `${k} ${[...new Set(v)].join(" ")}`), "upgrade-insecure-requests"].join("; ");
}

export function buildHeadersFile(env: HeaderEnv): string {
  return [
    "/*",
    `  Content-Security-Policy: ${contentSecurityPolicy(env)}`,
    "  Strict-Transport-Security: max-age=31536000; includeSubDomains",
    "  X-Content-Type-Options: nosniff",
    "  X-Frame-Options: DENY",
    "  Referrer-Policy: strict-origin-when-cross-origin",
    "  Cross-Origin-Opener-Policy: same-origin",
    "  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "",
    "/assets/*",
    "  Cache-Control: public, max-age=31536000, immutable",
    "",
    "/index.html",
    "  Cache-Control: no-cache",
    "",
  ].join("\n");
}
