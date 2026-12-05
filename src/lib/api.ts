// Appels aux Edge Functions de GIS Projects.
// - studio-api : authentifié par le jeton GIS Connect ;
// - verify-badge / verify-document : publics, toujours interrogés côté serveur
//   (aucune donnée de démonstration, aucun repli local).

import { config } from "../config.ts";
import { accessToken } from "./auth.ts";
import type {
  AuditResponse,
  BadgeVerification,
  DashboardResponse,
  DirectoryPerson,
  DocType,
  DocumentRow,
  DocumentVerification,
  InterventionRow,
  SessionResponse,
  Settings,
  Staff,
  StaffStatus,
} from "./types.ts";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Listener = (err: ApiError) => void;
const authListeners = new Set<Listener>();

/** Notifié quand le serveur refuse la session (401/403 d'authentification). */
export function onAuthFailure(listener: Listener): () => void {
  authListeners.add(listener);
  return () => authListeners.delete(listener);
}

const AUTH_CODES = new Set(["UNAUTHENTICATED", "INACTIVE", "MUST_CHANGE_PASSWORD", "FORBIDDEN_ROLE"]);

async function parse<T>(res: Response): Promise<T> {
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    const b = (body ?? {}) as { error?: string; code?: string };
    throw new ApiError(b.error || `Erreur du serveur (${res.status}).`, res.status, b.code);
  }
  return body as T;
}

async function network<T>(run: () => Promise<Response>): Promise<T> {
  let res: Response;
  try {
    res = await run();
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError("Serveur injoignable. Vérifiez la connexion internet.", 0, "NETWORK");
  }
  return parse<T>(res);
}

export async function studioCall<T>(action: string, params: Record<string, unknown> = {}): Promise<T> {
  const token = await accessToken();
  if (!token) {
    const err = new ApiError("Connexion requise.", 401, "UNAUTHENTICATED");
    authListeners.forEach((l) => l(err));
    throw err;
  }
  try {
    return await network<T>(() =>
      fetch(`${config.functionsUrl}/studio-api`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ...params, action }),
      }),
    );
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || (err.status === 403 && AUTH_CODES.has(err.code ?? "")))) {
      authListeners.forEach((l) => l(err));
    }
    throw err;
  }
}

export interface StaffInput {
  matricule: string;
  nom_complet: string;
  poste: string;
  departement: string;
  telephone?: string;
  email?: string;
  date_expiration: string;
  photo?: string | null;
  remove_photo?: boolean;
  /** Compte GIS Connect à lier : pris en compte à la création seulement. */
  connect_user_id?: string;
}

export interface CertificateInput {
  type_doc: "CERTIFICAT_3D" | "MACARON";
  client_nom: string;
  site_adresse?: string;
  date_intervention: string;
  prochain_controle?: string;
  services: string[];
  superviseur?: string;
}

export interface MissionInput {
  type_doc: "ORDRE_MISSION";
  client_nom: string;
  site_adresse?: string;
  date_intervention: string;
  date_fin: string;
  objet: string;
  materiel?: string;
  agents: string[];
}

export interface InterventionInput {
  client_nom: string;
  site_adresse?: string;
  superviseur_nom?: string;
  produits_appliques: string[];
  observations?: string;
  recommandations?: string;
  signature_client?: string | null;
  signature_superviseur?: string | null;
}

export interface SettingsInput {
  adresse_siege?: string;
  telephones?: string;
  email_officiel?: string;
  site_web?: string;
  cachet?: string;
  signature_dg?: string;
  logo?: string;
  remove_cachet?: boolean;
  remove_signature_dg?: boolean;
  remove_logo?: boolean;
}

export const studio = {
  session: () => studioCall<SessionResponse>("session"),
  dashboard: () => studioCall<DashboardResponse>("dashboard"),
  staffList: () => studioCall<{ staff: Staff[] }>("staff.list"),
  staffSave: (input: StaffInput) => studioCall<{ staff: Staff; created: boolean }>("staff.save", { ...input }),
  directoryList: (search?: string) => studioCall<{ people: DirectoryPerson[] }>("directory.list", search ? { search } : {}),
  staffSetStatus: (matricule: string, statut: StaffStatus, motif?: string) =>
    studioCall<{ staff: Staff }>("staff.set_status", { matricule, statut, motif }),
  documentsList: (type_doc?: DocType) => studioCall<{ documents: DocumentRow[] }>("documents.list", { type_doc }),
  documentsIssue: (input: CertificateInput | MissionInput) =>
    studioCall<{ document: DocumentRow }>("documents.issue", { ...input }),
  documentsCancel: (reference: string, motif: string) =>
    studioCall<{ document: DocumentRow }>("documents.cancel", { reference, motif }),
  interventionsList: () => studioCall<{ interventions: InterventionRow[] }>("interventions.list"),
  interventionsSave: (input: InterventionInput) =>
    studioCall<{ intervention: InterventionRow }>("interventions.save", { ...input }),
  settingsUpdate: (input: SettingsInput) => studioCall<{ settings: Settings }>("settings.update", { ...input }),
  auditList: () => studioCall<AuditResponse>("audit.list"),
};

export function verifyBadge(matricule: string, signal?: AbortSignal): Promise<BadgeVerification> {
  const q = new URLSearchParams({ matricule });
  return network(() => fetch(`${config.functionsUrl}/verify-badge?${q}`, { signal }));
}

export function verifyDocument(
  params: { ref: string; h?: string; code?: string },
  signal?: AbortSignal,
): Promise<DocumentVerification> {
  const q = new URLSearchParams({ ref: params.ref });
  if (params.h) q.set("h", params.h);
  else if (params.code) q.set("code", params.code);
  return network(() => fetch(`${config.functionsUrl}/verify-document?${q}`, { signal }));
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  return "Une erreur inattendue est survenue.";
}
