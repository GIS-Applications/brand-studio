// Réponses HTTP, CORS et erreurs contrôlées (aucun message PostgreSQL brut n'est renvoyé au client).

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

const allowedOrigins = (Deno.env.get("GIS_ALLOWED_ORIGINS") ?? "")
  .split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);

/**
 * CORS. Les endpoints publics (vérification) acceptent toute origine : ils ne
 * renvoient que des données publiques et n'utilisent aucun cookie.
 * studio-api se limite à GIS_ALLOWED_ORIGINS quand ce secret est défini.
 */
export function corsHeaders(req: Request, publicEndpoint: boolean): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  let allow = "*";
  if (!publicEndpoint && allowedOrigins.length > 0) {
    allow = allowedOrigins.includes(origin) ? origin : allowedOrigins[0];
  }
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": publicEndpoint ? "GET, OPTIONS" : "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export function json(req: Request, publicEndpoint: boolean, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(req, publicEndpoint),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/** Enveloppe commune : OPTIONS, contrôle de méthode, erreurs contrôlées. */
export function serve(
  opts: { publicEndpoint: boolean; methods: string[]; name: string },
  handler: (req: Request) => Promise<unknown>,
): void {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(req, opts.publicEndpoint) });
    }
    if (!opts.methods.includes(req.method)) {
      return json(req, opts.publicEndpoint, { error: "Méthode non autorisée." }, 405);
    }
    try {
      const body = await handler(req);
      return json(req, opts.publicEndpoint, body, 200);
    } catch (err) {
      if (err instanceof HttpError) {
        return json(req, opts.publicEndpoint, { error: err.message, code: err.code }, err.status);
      }
      console.error(`${opts.name} error:`, err);
      return json(req, opts.publicEndpoint, { error: "Erreur interne du serveur." }, 500);
    }
  });
}

export function requireEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    console.error(`Secret manquant : ${name}`);
    throw new HttpError(500, "Service mal configuré. Contactez l'administrateur.");
  }
  return value;
}

export function clientIp(req: Request): string {
  return (
    req.headers.get("cf-connecting-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}
