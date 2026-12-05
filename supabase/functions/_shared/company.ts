import { db } from "./db.ts";

export const COMPANY_DEFAULTS = {
  name: "General Investment Services (GIS)",
  rccm: "CD/KIN/RCCM/14-A-05630",
  id_nat: "01-G4701-N54518E",
  nif: "A0902274H",
  telephones: "+243 991 599 600 / +243 830 240 073",
  adresse: "Kinshasa, République Démocratique du Congo",
};

export type Company = typeof COMPANY_DEFAULTS;

/** Coordonnées publiques de l'entreprise (jamais le cachet ni la signature). */
export async function loadCompany(): Promise<Company> {
  const { data, error } = await db()
    .from("gis_settings")
    .select("adresse_siege, telephones, rccm, id_nat, nif")
    .eq("id", 1)
    .maybeSingle();
  if (error) console.error("company:", error.message);
  return {
    name: COMPANY_DEFAULTS.name,
    rccm: data?.rccm ?? COMPANY_DEFAULTS.rccm,
    id_nat: data?.id_nat ?? COMPANY_DEFAULTS.id_nat,
    nif: data?.nif ?? COMPANY_DEFAULTS.nif,
    telephones: data?.telephones ?? COMPANY_DEFAULTS.telephones,
    adresse: data?.adresse_siege ?? COMPANY_DEFAULTS.adresse,
  };
}
