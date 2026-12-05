// Formes des réponses des Edge Functions (supabase/functions).

export type StudioRole = "direction" | "operateur";
export type StaffStatus = "ACTIF" | "SUSPENDU" | "EXPIRE";
export type DocType = "CERTIFICAT_3D" | "MACARON" | "ORDRE_MISSION";

export interface SessionUser {
  id: string;
  name: string;
  role: StudioRole;
  connect_role: string;
}

export interface Settings {
  adresse_siege: string;
  telephones: string;
  email_officiel: string;
  site_web: string;
  rccm: string;
  id_nat: string;
  nif: string;
  cachet_url: string | null;
  signature_dg_url: string | null;
  logo_url: string | null;
  updated_at: string;
  updated_by_name: string | null;
}

export interface SessionResponse {
  user: SessionUser;
  settings: Settings;
}

export interface Staff {
  id: string;
  matricule: string;
  nom_complet: string;
  poste: string;
  departement: string;
  telephone: string | null;
  email: string | null;
  photo_url: string | null;
  statut: StaffStatus;
  statut_effectif: StaffStatus;
  date_expiration: string;
  created_at: string;
  updated_at: string;
  /** Compte GIS Connect lié à la création (null : agent saisi manuellement). */
  connect_user_id: string | null;
}

/** Personne de l'annuaire GIS Connect (action directory.list). */
export interface DirectoryPerson {
  id: string;
  full_name: string;
  job_title: string | null;
  email: string | null;
  already_badged: boolean;
  matricule: string | null;
}

export interface MissionAgent {
  matricule: string;
  nom_complet: string;
  poste: string;
  departement: string;
}

export interface DocumentRow {
  id: string;
  reference: string;
  type_doc: DocType;
  client_nom: string;
  site_adresse: string | null;
  service_concerne: string | null;
  agents_ids: string[];
  date_intervention: string;
  date_fin: string | null;
  prochain_controle: string | null;
  observations: string | null;
  details: {
    services?: string[];
    superviseur?: string | null;
    objet?: string;
    materiel?: string | null;
    agents?: MissionAgent[];
  };
  verification_hash: string;
  verification_code: string;
  statut: "VALIDE" | "ANNULE" | "EXPIRE";
  issued_by_name: string | null;
  annule_at: string | null;
  annule_motif: string | null;
  created_at: string;
}

export interface InterventionRow {
  id: string;
  reference: string;
  client_nom: string;
  site_adresse: string | null;
  superviseur_nom: string | null;
  date_intervention: string;
  produits_appliques: string[];
  observations: string | null;
  recommandations: string | null;
  signature_client_url: string | null;
  signature_superviseur_url: string | null;
  verification_hash: string;
  verification_code: string;
  created_by_name: string | null;
  created_at: string;
}

export interface DashboardResponse {
  kpi: { staffActive: number; certs: number; missions: number; interventions: number };
  activity: { title: string; meta: string; at: string }[];
}

export interface AuditResponse {
  verifications: { kind: "BADGE" | "DOCUMENT"; subject: string; resultat: string; checked_at: string }[];
  actions: { action: string; target: string | null; actor_name: string | null; details: Record<string, unknown>; created_at: string }[];
}

export interface Company {
  name: string;
  rccm: string;
  id_nat: string;
  nif: string;
  telephones: string;
  adresse: string;
}

export type BadgeStatus = "VALIDE" | "SUSPENDU" | "EXPIRE" | "INTROUVABLE";

export interface BadgeVerification {
  found: boolean;
  valid: boolean;
  status: BadgeStatus;
  checked_at: string;
  company: Company;
  agent: {
    matricule: string;
    nom_complet: string;
    poste: string;
    departement: string;
    date_expiration: string;
    photo_url: string | null;
  } | null;
}

export type DocumentStatus = "VALIDE" | "ANNULE" | "EXPIRE" | "CODE_INVALIDE" | "INTROUVABLE";

export interface DocumentVerification {
  found: boolean;
  valid: boolean;
  status: DocumentStatus;
  checked_at: string;
  company: Company;
  document: {
    reference: string;
    type_doc: DocType | "INTERVENTION";
    client_nom: string;
    site_adresse: string | null;
    date_intervention: string;
    prochain_controle: string | null;
    date_fin: string | null;
    emis_le: string;
  } | null;
}
