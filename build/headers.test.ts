// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assertCspAllows, cspDirectives, httpsOrigin, parseHeaders } from "./headers.ts";

const file = readFileSync(new URL("../public/_headers", import.meta.url), "utf8");
const global = parseHeaders(file).get("/*") ?? {};
const csp = cspDirectives(global["Content-Security-Policy"] ?? "");

const CONNECT = "https://jpnrpeelvwpjqyltxfeo.supabase.co";
const PROJECTS = "https://tpsjddcjgeuzgvjlbqmb.supabase.co";

describe("public/_headers (assets Cloudflare Workers)", () => {
  it("applique une CSP stricte", () => {
    expect(csp["default-src"]).toEqual(["'self'"]);
    expect(csp["script-src"]).toEqual(["'self'"]);
    expect(csp["connect-src"]).toEqual(["'self'", CONNECT, PROJECTS]);
    expect(csp["img-src"]).toEqual(["'self'", "data:", "blob:", PROJECTS]);
    expect(csp["frame-ancestors"]).toEqual(["'none'"]);
    expect(csp["object-src"]).toEqual(["'none'"]);
    expect(global["Content-Security-Policy"]).not.toContain("unsafe-eval");
  });

  it("ajoute les en-têtes de durcissement", () => {
    expect(global["X-Content-Type-Options"]).toBe("nosniff");
    expect(global["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(global["Permissions-Policy"]).toMatch(/camera=\(\)/);
    expect(global["Strict-Transport-Security"]).toBe("max-age=31536000; includeSubDomains");
    expect(parseHeaders(file).get("/assets/*")?.["Cache-Control"]).toBe("public, max-age=31536000, immutable");
  });

  it("autorise les hôtes de .env.example et refuse un hôte absent", () => {
    expect(() => assertCspAllows(file, { VITE_CONNECT_URL: CONNECT, VITE_FUNCTIONS_URL: `${PROJECTS}/functions/v1` })).not.toThrow();
    expect(() => assertCspAllows(file, { VITE_CONNECT_URL: "https://autre.supabase.co", VITE_FUNCTIONS_URL: `${PROJECTS}/functions/v1` })).toThrow(/connect-src/);
  });

  it("refuse une URL manquante ou non https", () => {
    expect(() => httpsOrigin("X", undefined)).toThrow(/manquante/);
    expect(() => httpsOrigin("X", "http://example.com")).toThrow(/https/);
    expect(() => httpsOrigin("X", "pas une url")).toThrow(/invalide/);
  });
});
