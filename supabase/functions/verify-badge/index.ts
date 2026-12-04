// ============================================================================
// SUPABASE EDGE FUNCTION : verify-badge
// Role : Controle public en temps reel d'un badge agent GIS scanne sur le terrain
// Endpoint : GET /functions/v1/verify-badge?matricule=GIS-2026-001
//            POST /functions/v1/verify-badge { "matricule": "GIS-2026-001" }
// ============================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.47.10";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";

interface VerifyResponse {
  found: boolean;
  valid: boolean;
  status: "VALIDE" | "SUSPENDU" | "EXPIRE" | "INTROUVABLE";
  checked_at: string;
  agent?: {
    matricule: string;
    nom_complet: string;
    poste: string;
    departement: string;
    photo_url: string | null;
    statut: string;
    date_expiration: string | null;
  };
  company: {
    name: string;
    rccm: string;
    id_nat: string;
    nif: string;
    telephones: string;
    adresse: string;
  };
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: "Configuration Supabase manquante sur le serveur." }, 500);
    }

    let matricule = "";
    if (req.method === "GET") {
      const url = new URL(req.url);
      matricule = (url.searchParams.get("matricule") ?? "").trim().toUpperCase();
    } else if (req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      matricule = String(body?.matricule ?? "").trim().toUpperCase();
    } else {
      return jsonResponse({ error: "Methode HTTP non autorisee." }, 405);
    }

    if (!matricule || matricule.length > 40) {
      return jsonResponse({ error: "Parametre matricule invalide ou manquant." }, 400);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const [{ data: staff, error: staffErr }, { data: settings }] = await Promise.all([
      adminClient
        .from("gis_staff")
        .select("id, matricule, nom_complet, poste, departement, photo_url, statut, date_expiration")
        .ilike("matricule", matricule)
        .maybeSingle(),
      adminClient
        .from("gis_settings")
        .select("adresse_siege, telephones, rccm, id_nat, nif")
        .eq("id", 1)
        .maybeSingle(),
    ]);

    if (staffErr) {
      return jsonResponse({ error: "Erreur lors de la verification de la base GIS." }, 500);
    }

    const company = {
      name: "General Investment Services (GIS)",
      rccm: settings?.rccm ?? "CD/KIN/RCCM/14-A-05630",
      id_nat: settings?.id_nat ?? "01-G4701-N54518E",
      nif: settings?.nif ?? "A0902274H",
      telephones: settings?.telephones ?? "+243 991 599 600 / +243 830 240 073",
      adresse: settings?.adresse_siege ?? "Kinshasa, Republique Democratique du Congo",
    };

    const clientIp =
      req.headers.get("cf-connecting-ip") ??
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      "unknown";
    const userAgent = (req.headers.get("user-agent") ?? "unknown").slice(0, 250);

    let status: VerifyResponse["status"] = "INTROUVABLE";
    let valid = false;

    if (staff) {
      const todayIso = new Date().toISOString().slice(0, 10);
      const isExpired = Boolean(staff.date_expiration && staff.date_expiration < todayIso);

      if (staff.statut === "SUSPENDU") {
        status = "SUSPENDU";
      } else if (staff.statut === "EXPIRE" || isExpired) {
        status = "EXPIRE";
      } else if (staff.statut === "ACTIF") {
        status = "VALIDE";
        valid = true;
      }
    }

    // Journalisation d'audit non bloquante
    await adminClient.from("gis_verification_logs").insert({
      matricule,
      staff_id: staff?.id ?? null,
      resultat: status,
      client_ip: clientIp,
      user_agent: userAgent,
    });

    const responsePayload: VerifyResponse = {
      found: Boolean(staff),
      valid,
      status,
      checked_at: new Date().toISOString(),
      company,
      ...(staff
        ? {
            agent: {
              matricule: staff.matricule,
              nom_complet: staff.nom_complet,
              poste: staff.poste,
              departement: staff.departement,
              photo_url: staff.photo_url,
              statut: status === "VALIDE" ? "ACTIF" : status,
              date_expiration: staff.date_expiration,
            },
          }
        : {}),
    };

    return jsonResponse(responsePayload, staff ? 200 : 404);
  } catch (err) {
    console.error("verify-badge error:", err);
    return jsonResponse({ error: "Erreur interne du service de verification." }, 500);
  }
});
