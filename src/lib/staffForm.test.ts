import { describe, expect, it } from "vitest";
import { prefillFromConnect, staffWithMatricule } from "./staffForm.ts";
import type { DirectoryPerson, Staff } from "./types.ts";

const person: DirectoryPerson = {
  id: "11111111-1111-4111-8111-111111111111",
  full_name: "  Alice   Mbuyi ",
  job_title: "Superviseure hygiène",
  email: "alice@gis.cd",
  already_badged: false,
  matricule: null,
};

describe("préremplissage depuis GIS Connect", () => {
  it("copie nom, fonction (job_title) et e-mail, avec le lien", () => {
    expect(prefillFromConnect(person)).toEqual({
      connect_user_id: person.id,
      connect_name: "Alice Mbuyi",
      nom_complet: "Alice Mbuyi",
      poste: "Superviseure hygiène",
      email: "alice@gis.cd",
    });
  });

  it("laisse vides les champs absents ou invalides", () => {
    const p = prefillFromConnect({ ...person, full_name: "", job_title: null, email: "pas-un-mail" });
    expect(p.poste).toBe("");
    expect(p.email).toBe("");
    expect(p.connect_name).toBe("pas-un-mail");
  });

  it("borne la fonction à 120 caractères", () => {
    expect(prefillFromConnect({ ...person, job_title: "x".repeat(300) }).poste).toHaveLength(120);
  });

  it("repère un matricule déjà attribué", () => {
    const staff = [{ matricule: "GIS-2026-001", nom_complet: "Jean" }] as Staff[];
    expect(staffWithMatricule(staff, " gis-2026-001 ")?.nom_complet).toBe("Jean");
    expect(staffWithMatricule(staff, "GIS-2026-002")).toBeUndefined();
  });
});
