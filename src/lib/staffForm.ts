// Préremplissage de la fiche d'un nouvel agent depuis l'annuaire GIS Connect.
// Les informations sont copiées une seule fois, à la création : aucune synchronisation ensuite.

import type { DirectoryPerson, Staff } from "./types.ts";
import { isValidEmail, normalizeMatricule } from "./urls.ts";

export interface ConnectPrefill {
  connect_user_id: string;
  /** Nom affiché dans la mention « Lié à GIS Connect ». */
  connect_name: string;
  nom_complet: string;
  poste: string;
  email: string;
}

function clean(value: string | null | undefined, max: number): string {
  return (value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

/** Champs repris de Connect : nom, fonction (job_title) et e-mail, tous modifiables ensuite. */
export function prefillFromConnect(person: DirectoryPerson): ConnectPrefill {
  const email = clean(person.email, 160);
  return {
    connect_user_id: person.id,
    connect_name: clean(person.full_name, 120) || email,
    nom_complet: clean(person.full_name, 120),
    poste: clean(person.job_title, 120),
    email: isValidEmail(email) ? email : "",
  };
}

/** Agent déjà enregistré sous ce matricule (une création l'écraserait). */
export function staffWithMatricule(staff: Staff[], matricule: string): Staff | undefined {
  const m = normalizeMatricule(matricule);
  return staff.find((s) => s.matricule === m);
}
