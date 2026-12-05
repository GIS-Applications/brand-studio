import { describe, expect, it } from "vitest";
import { buildHeadersFile, contentSecurityPolicy, httpsOrigin } from "./headers.ts";

const env = {
  VITE_CONNECT_URL: "https://jpnrpeelvwpjqyltxfeo.supabase.co",
  VITE_FUNCTIONS_URL: "https://tpsjddcjgeuzgvjlbqmb.supabase.co/functions/v1",
};

describe("_headers Cloudflare", () => {
  it("n'autorise que les deux projets Supabase en connect-src", () => {
    const csp = contentSecurityPolicy(env);
    expect(csp).toContain(
      "connect-src 'self' https://jpnrpeelvwpjqyltxfeo.supabase.co https://tpsjddcjgeuzgvjlbqmb.supabase.co",
    );
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toMatch(/script-src[^;]*unsafe/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
  });

  it("contient HSTS et le cache immuable des assets", () => {
    const file = buildHeadersFile(env);
    expect(file).toContain("Strict-Transport-Security: max-age=31536000; includeSubDomains");
    expect(file).toContain("/assets/*\n  Cache-Control: public, max-age=31536000, immutable");
  });

  it("refuse une URL manquante ou non https", () => {
    expect(() => httpsOrigin("X", undefined)).toThrow(/manquante/);
    expect(() => httpsOrigin("X", "http://example.com")).toThrow(/https/);
    expect(() => httpsOrigin("X", "pas une url")).toThrow(/invalide/);
  });
});
