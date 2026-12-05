// Identité utilisée par les gabarits d'impression. Les gabarits sont des
// composants purs : tout leur est passé en props (pas de contexte), ce qui
// permet de les rendre hors écran pour l'export.

export const LEGAL = {
  name: "GENERAL INVESTMENT SERVICES",
  fullName: "General Investment Services (GIS)",
  slogan: "Côtoyez la qualité en faisant confiance à General Investment Services",
} as const;

export const SERVICES = [
  "Nettoyage Professionnel",
  "Désinfection Sanitaire",
  "Désinsectisation",
  "Dératisation",
  "Abattage d'Arbres & Assainissement",
] as const;

export const DEPARTEMENTS = [
  "Opérations 3D",
  "Nettoyage Industriel",
  "Abattage & Assainissement",
  "Direction Générale",
  "Administration & Commercial",
];

export interface Brand {
  /** Visuels officiels en data URL (jamais d'URL arbitraire). */
  logo: string | null;
  cachet: string | null;
  signatureDg: string | null;
  company: {
    telephones: string;
    adresse: string;
    email: string;
    site: string;
    rccm: string;
    id_nat: string;
    nif: string;
  };
}

export const DEFAULT_BRAND: Brand = {
  logo: null,
  cachet: null,
  signatureDg: null,
  company: {
    telephones: "+243 991 599 600 / +243 830 240 073",
    adresse: "Kinshasa, République Démocratique du Congo",
    email: "contact@gis-rdc.com",
    site: "www.gis-rdc.com",
    rccm: "CD/KIN/RCCM/14-A-05630",
    id_nat: "01-G4701-N54518E",
    nif: "A0902274H",
  },
};

export function legalLine(brand: Brand): string {
  const c = brand.company;
  return `RCCM ${c.rccm} | ID. NAT. ${c.id_nat} | IMPÔT ${c.nif}`;
}

/** Gabarits : dimensions CSS (px) et physiques (mm). */
const CARD_PX_PER_MM = 5.6;
const A4_PX_PER_MM = 794 / 210;

export const FORMATS = {
  badgeVertical: { widthMm: 54, heightMm: 85.6, cssWidth: 302, cssHeight: 479 },
  badgeHorizontal: { widthMm: 85.6, heightMm: 54, cssWidth: 479, cssHeight: 302 },
  businessCard: { widthMm: 85, heightMm: 55, cssWidth: Math.round(85 * CARD_PX_PER_MM), cssHeight: Math.round(55 * CARD_PX_PER_MM) },
  a4Portrait: { widthMm: 210, heightMm: 297, cssWidth: 794, cssHeight: Math.round(297 * A4_PX_PER_MM) },
  a4Landscape: { widthMm: 297, heightMm: 210, cssWidth: Math.round(297 * A4_PX_PER_MM), cssHeight: 794 },
  macaron: { widthMm: 120, heightMm: 120, cssWidth: 440, cssHeight: 440 },
  /** Visuel WhatsApp : 1080 px exactement (pas de dimension physique). */
  whatsapp: { widthMm: 91.44, heightMm: 91.44, cssWidth: 540, cssHeight: 540 },
} as const;

/** 91,44 mm à 300 DPI = 1080 px. */
export const WHATSAPP_DPI = 300;

/** Format CR80 selon l'orientation du badge. */
export function badgeFormat(orientation: "vertical" | "horizontal") {
  return orientation === "vertical" ? FORMATS.badgeVertical : FORMATS.badgeHorizontal;
}
