import { describe, expect, it } from "vitest";
import {
  badgeVerifyUrl,
  documentVerifyUrl,
  isValidEmail,
  isValidMatricule,
  legacyRedirectTarget,
  mailtoHref,
  normalizeShortCode,
  safeImageSrc,
  telHref,
  verifyHost,
  websiteHref,
} from "./urls.ts";

const HASH = "a".repeat(64);

describe("URL de vérification", () => {
  it("pointe les badges vers /verifier/badge/:matricule", () => {
    expect(badgeVerifyUrl(" gis-2026-001 ")).toBe("https://studio.gis.test/verifier/badge/GIS-2026-001");
  });

  it("pointe les documents vers /verifier/document?ref=&h=", () => {
    const url = new URL(documentVerifyUrl("GIS-3D-2026-0042", HASH));
    expect(url.pathname).toBe("/verifier/document");
    expect(url.searchParams.get("ref")).toBe("GIS-3D-2026-0042");
    expect(url.searchParams.get("h")).toBe(HASH);
    expect(verifyHost()).toBe("studio.gis.test");
  });

  it("valide le format de matricule", () => {
    expect(isValidMatricule("GIS-2026-001")).toBe(true);
    expect(isValidMatricule("ab")).toBe(false);
    expect(isValidMatricule("GIS/../x")).toBe(false);
    expect(isValidMatricule("<script>")).toBe(false);
  });

  it("normalise le code court imprimé sous le QR", () => {
    expect(normalizeShortCode("AB12-cd34-EF56")).toBe("ab12cd34ef56");
    expect(normalizeShortCode(" ab12 cd34 ef56 ")).toBe("ab12cd34ef56");
  });
});

describe("redirection de l'ancien format #verifier", () => {
  it("redirige un matricule valide vers la nouvelle route", () => {
    expect(legacyRedirectTarget("#verifier?matricule=gis-2026-001")).toBe("/verifier/badge/GIS-2026-001");
  });
  it("renvoie au portail si le matricule est absent ou invalide", () => {
    expect(legacyRedirectTarget("#verifier")).toBe("/verifier");
    expect(legacyRedirectTarget("#verifier?matricule=%3Cimg%3E")).toBe("/verifier");
  });
  it("ignore les autres fragments", () => {
    expect(legacyRedirectTarget("")).toBeNull();
    expect(legacyRedirectTarget("#badge")).toBeNull();
  });
});

describe("filtres anti-injection", () => {
  it("n'accepte que https:, blob: et data:image png/jpeg/webp en base64", () => {
    expect(safeImageSrc("https://x.supabase.co/storage/v1/object/sign/a.png?token=t")).toMatch(/^https:/);
    expect(safeImageSrc("data:image/png;base64,iVBORw0KGgo=")).toBe("data:image/png;base64,iVBORw0KGgo=");
    expect(safeImageSrc("blob:https://studio/1234")).toBe("blob:https://studio/1234");
    for (const bad of ["javascript:alert(1)", "data:text/html;base64,PHNjcmlwdD4=", "data:image/svg+xml;base64,PHN2Zz4=", "http://x/a.png", "data:image/png;base64,abc\"onerror=1", "", null, undefined]) {
      expect(safeImageSrc(bad)).toBeUndefined();
    }
  });

  it("construit des liens tel:/mailto:/https sûrs", () => {
    expect(telHref("+243 (0) 81-234-5678 / +243 99")).toBe("tel:+2430812345678");
    expect(telHref("javascript:alert(1)")).toBeUndefined();
    expect(mailtoHref("contact@gis.cd")).toBe("mailto:contact@gis.cd");
    expect(mailtoHref("a@b.cd?subject=x\"><script>")).toBeUndefined();
    expect(isValidEmail("x@y")).toBe(false);
    expect(websiteHref("www.gis-rdc.com")).toBe("https://www.gis-rdc.com");
    expect(websiteHref("http://gis.cd/contact")).toBe("https://gis.cd/contact");
    expect(websiteHref("javascript:alert(1)")).toBeUndefined();
  });
});
