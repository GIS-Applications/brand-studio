// ============================================================================
// SUPABASE EDGE FUNCTION : issue-document
// Role : Emission certifiee des documents officiels GIS (Certificats 3D,
//        Macarons, Ordres de Mission, Fiches Terrain) et gestion securisee
//        du personnel avec empreinte cryptographique HMAC-SHA256.
//        Supporte l'envoi d'alerte email via Resend ou Brevo si configure.
// ============================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.47.10";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";

type ActionType = "issue_document" | "save_intervention" | "upsert_staff" | "set_staff_status";

async function computeHmacHex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16)
    .toUpperCase();
}

async function sendOptionalNotification(subject: string, html: string): Promise<void> {
  const notifyTo = Deno.env.get("GIS_NOTIFY_EMAIL");
  if (!notifyTo) return;

  const resendKey = Deno.env.get("RESEND_API_KEY");
  const fromEmail = Deno.env.get("GIS_FROM_EMAIL") ?? "GIS Studio <noreply@gis-rdc.com>";

  if (resendKey) {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: fromEmail, to: [notifyTo], subject, html }),
    }).catch((e) => console.error("Resend alert error:", e));
    return;
  }

  const brevoKey = Deno.env.get("BREVO_API_KEY");
  if (brevoKey) {
    await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": brevoKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sender: { name: "GIS Brand Studio", email: fromEmail.replace(/.*<|>.*$/g, "") },
        to: [{ email: notifyTo }],
        subject,
        htmlContent: html,
      }),
    }).catch((e) => console.error("Brevo alert error:", e));
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Methode POST requise." }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const signingSecret = Deno.env.get("GIS_SIGNING_SECRET") ?? "GIS-RDC-DEFAULT-HMAC-SECRET";

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: "Variables SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY manquantes." }, 500);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    // Verification d'autorisation : soit JWT Supabase Auth (profil actif), soit PIN Direction valide
    let actorRole: "direction" | "admin" | null = null;
    let actorUserId: string | null = null;

    const authHeader = req.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7);
      const { data: userData } = await adminClient.auth.getUser(token);
      if (userData?.user) {
        const { data: profile } = await adminClient
          .from("gis_profiles")
          .select("role, actif")
          .eq("user_id", userData.user.id)
          .maybeSingle();
        if (profile?.actif && (profile.role === "direction" || profile.role === "admin")) {
          actorRole = profile.role;
          actorUserId = userData.user.id;
        }
      }
    }

    const pinHeader = (req.headers.get("x-gis-pin") ?? "").trim();
    if (!actorRole && pinHeader) {
      const { data: settings } = await adminClient
        .from("gis_settings")
        .select("pin_direction")
        .eq("id", 1)
        .maybeSingle();
      const expectedPin = Deno.env.get("GIS_DIRECTION_PIN") ?? settings?.pin_direction ?? "2026";
      if (pinHeader === expectedPin) {
        actorRole = "direction";
      }
    }

    if (!actorRole) {
      return jsonResponse(
        { error: "Acces refuse. Authentification Supabase ou code PIN Direction requis." },
        401,
      );
    }

    const body = await req.json();
    const action = body?.action as ActionType;

    // 1. Emission officielle d'un Certificat 3D, Macaron ou Ordre de Mission
    if (action === "issue_document") {
      const typeDoc = String(body?.type_doc ?? "").toUpperCase();
      if (!["CERTIFICAT_3D", "MACARON", "ORDRE_MISSION"].includes(typeDoc)) {
        return jsonResponse({ error: "Type de document invalide." }, 400);
      }

      const clientNom = String(body?.client_nom ?? "").trim();
      if (!clientNom) {
        return jsonResponse({ error: "Le nom du client est obligatoire." }, 400);
      }

      const { data: generatedRef, error: refErr } = await adminClient.rpc("gis_next_reference", {
        p_type: typeDoc,
      });
      if (refErr || !generatedRef) {
        return jsonResponse({ error: "Impossible de generer la reference sequentielle." }, 500);
      }

      const reference = String(generatedRef);
      const dateIntervention = body?.date_intervention || new Date().toISOString().slice(0, 10);
      const hash = await computeHmacHex(
        signingSecret,
        `${reference}|${typeDoc}|${clientNom}|${dateIntervention}`,
      );

      const { data: inserted, error: insErr } = await adminClient
        .from("gis_documents")
        .insert({
          reference,
          type_doc: typeDoc,
          client_nom: clientNom,
          site_adresse: body?.site_adresse ?? null,
          service_concerne: body?.service_concerne ?? null,
          agents_ids: Array.isArray(body?.agents_ids) ? body.agents_ids : [],
          date_intervention: dateIntervention,
          prochain_controle: body?.prochain_controle || null,
          observations: body?.observations ?? null,
          verification_hash: hash,
          issued_by: actorUserId,
        })
        .select()
        .single();

      if (insErr) {
        return jsonResponse({ error: insErr.message }, 500);
      }

      await sendOptionalNotification(
        `[GIS Studio] Nouveau document emis : ${reference}`,
        `<p>Document officiel <strong>${typeDoc}</strong> emis pour <strong>${clientNom}</strong>.</p>
         <p>Reference : <strong>${reference}</strong><br/>Code d'authenticite : <code>${hash}</code></p>`,
      );

      return jsonResponse({ success: true, document: inserted }, 201);
    }

    // 2. Archivage d'une Fiche d'Intervention Terrain signee
    if (action === "save_intervention") {
      const clientNom = String(body?.client_nom ?? "").trim();
      if (!clientNom) {
        return jsonResponse({ error: "Le nom du client est obligatoire." }, 400);
      }

      const { data: generatedRef, error: refErr } = await adminClient.rpc("gis_next_reference", {
        p_type: "INTERVENTION",
      });
      if (refErr || !generatedRef) {
        return jsonResponse({ error: "Impossible de generer la reference d'intervention." }, 500);
      }

      const reference = String(generatedRef);
      const dateIntervention = body?.date_intervention || new Date().toISOString().slice(0, 10);
      const hash = await computeHmacHex(
        signingSecret,
        `${reference}|INTERVENTION|${clientNom}|${dateIntervention}`,
      );

      const { data: inserted, error: insErr } = await adminClient
        .from("gis_interventions")
        .insert({
          reference,
          client_nom: clientNom,
          site_adresse: body?.site_adresse ?? null,
          superviseur_nom: body?.superviseur_nom ?? null,
          date_intervention: dateIntervention,
          produits_appliques: Array.isArray(body?.produits_appliques) ? body.produits_appliques : [],
          observations: body?.observations ?? null,
          recommandations: body?.recommandations ?? null,
          signature_client_data: body?.signature_client_data ?? null,
          signature_superviseur_data: body?.signature_superviseur_data ?? null,
          verification_hash: hash,
          created_by: actorUserId,
        })
        .select()
        .single();

      if (insErr) {
        return jsonResponse({ error: insErr.message }, 500);
      }

      return jsonResponse({ success: true, intervention: inserted }, 201);
    }

    // 3. Creation / mise a jour d'un agent GIS
    if (action === "upsert_staff") {
      const matricule = String(body?.matricule ?? "").trim().toUpperCase();
      const nomComplet = String(body?.nom_complet ?? "").trim();
      if (!matricule || !nomComplet) {
        return jsonResponse({ error: "Matricule et nom complet sont requis." }, 400);
      }

      const payload = {
        matricule,
        nom_complet: nomComplet,
        poste: String(body?.poste ?? "Agent Technique GIS").trim(),
        departement: String(body?.departement ?? "Operations 3D").trim(),
        telephone: body?.telephone ?? null,
        email: body?.email ?? null,
        photo_url: body?.photo_url ?? null,
        statut: ["ACTIF", "SUSPENDU", "EXPIRE"].includes(body?.statut) ? body.statut : "ACTIF",
        date_expiration: body?.date_expiration || null,
        created_by: actorUserId,
      };

      const { data: saved, error: saveErr } = await adminClient
        .from("gis_staff")
        .upsert(payload, { onConflict: "matricule" })
        .select()
        .single();

      if (saveErr) {
        return jsonResponse({ error: saveErr.message }, 500);
      }

      return jsonResponse({ success: true, staff: saved }, 200);
    }

    // 4. Activation / Suspension rapide d'un badge (Direction uniquement)
    if (action === "set_staff_status") {
      if (actorRole !== "direction") {
        return jsonResponse({ error: "Action reservee a la Direction Generale." }, 403);
      }

      const matricule = String(body?.matricule ?? "").trim().toUpperCase();
      const statut = String(body?.statut ?? "").toUpperCase();
      if (!matricule || !["ACTIF", "SUSPENDU", "EXPIRE"].includes(statut)) {
        return jsonResponse({ error: "Matricule ou statut invalide." }, 400);
      }

      const { data: updated, error: updErr } = await adminClient
        .from("gis_staff")
        .update({ statut })
        .eq("matricule", matricule)
        .select()
        .single();

      if (updErr) {
        return jsonResponse({ error: updErr.message }, 500);
      }

      return jsonResponse({ success: true, staff: updated }, 200);
    }

    return jsonResponse({ error: "Action non reconnue." }, 400);
  } catch (err) {
    console.error("issue-document error:", err);
    return jsonResponse({ error: "Erreur interne du serveur d'emission." }, 500);
  }
});
