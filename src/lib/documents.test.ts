import { describe, expect, it } from "vitest";
import { documentServices, readDocumentParams, reprintedDocument } from "./documents.ts";
import type { DocumentRow } from "./types.ts";

const HASH = "0123456789abcdef".repeat(4);

describe("paramètres de vérification de document", () => {
  it("accepte référence + empreinte (QR)", () => {
    expect(readDocumentParams(new URLSearchParams({ ref: "gis-om-2026-0001", h: HASH.toUpperCase() }))).toEqual({ ref: "GIS-OM-2026-0001", h: HASH });
  });
  it("accepte référence + code court (saisie manuelle)", () => {
    expect(readDocumentParams(new URLSearchParams({ ref: "GIS-3D-2026-012", code: "0123-4567-89AB" }))).toEqual({ ref: "GIS-3D-2026-012", code: "0123456789ab" });
  });
  it("refuse une référence ou un code mal formés", () => {
    expect(readDocumentParams(new URLSearchParams({ ref: "X-1", h: HASH }))).toBeNull();
    expect(readDocumentParams(new URLSearchParams({ ref: "GIS-3D-2026-012", code: "0123" }))).toBeNull();
    expect(readDocumentParams(new URLSearchParams({ ref: "GIS-3D-2026-012" }))).toBeNull();
  });
});

describe("documents", () => {
  const doc = { type_doc: "CERTIFICAT_3D", service_concerne: "Désinfection, Dératisation", details: null } as unknown as DocumentRow;
  it("lit les services structurés ou la colonne texte", () => {
    expect(documentServices(doc)).toEqual(["Désinfection", "Dératisation"]);
    expect(documentServices({ ...doc, details: { services: ["A"] } } as DocumentRow)).toEqual(["A"]);
  });
  it("ne réimprime qu'un document du type attendu", () => {
    expect(reprintedDocument({ document: doc }, ["CERTIFICAT_3D", "MACARON"])).toBe(doc);
    expect(reprintedDocument({ document: doc }, ["ORDRE_MISSION"])).toBeNull();
    expect(reprintedDocument(null, ["ORDRE_MISSION"])).toBeNull();
  });
});
