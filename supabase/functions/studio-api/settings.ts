import { check, db, signedUrls } from "../_shared/db.ts";
import { type Actor, requireDirection } from "../_shared/connect.ts";
import { decodeImage, type Json, text } from "../_shared/validate.ts";
import { putImage, removeFiles } from "./storage.ts";
import { audit } from "./audit.ts";

const SETTINGS_COLUMNS =
  "adresse_siege, telephones, email_officiel, site_web, rccm, id_nat, nif, cachet_path, signature_dg_path, logo_path, updated_at, updated_by_name";

type AssetKey = "cachet" | "signature_dg" | "logo";
const ASSETS: AssetKey[] = ["cachet", "signature_dg", "logo"];

interface SettingsRow {
  cachet_path: string | null;
  signature_dg_path: string | null;
  logo_path: string | null;
  [key: string]: unknown;
}

async function present(row: SettingsRow) {
  const urls = await signedUrls([row.cachet_path, row.signature_dg_path, row.logo_path], 3600 * 8);
  const { cachet_path, signature_dg_path, logo_path, ...rest } = row;
  return {
    ...rest,
    cachet_url: cachet_path ? urls.get(cachet_path) ?? null : null,
    signature_dg_url: signature_dg_path ? urls.get(signature_dg_path) ?? null : null,
    logo_url: logo_path ? urls.get(logo_path) ?? null : null,
  };
}

export async function getSettings() {
  const row = check(
    await db().from("gis_settings").select(SETTINGS_COLUMNS).eq("id", 1).single(),
    "Lecture des paramètres",
  ) as SettingsRow;
  return { settings: await present(row) };
}

export async function updateSettings(actor: Actor, body: Json) {
  requireDirection(actor);
  const current = check(
    await db().from("gis_settings").select(SETTINGS_COLUMNS).eq("id", 1).single(),
    "Lecture des paramètres",
  ) as SettingsRow;

  const patch: Record<string, unknown> = { updated_by: actor.id, updated_by_name: actor.name };
  const changed: string[] = [];
  const fields: [string, string, number][] = [
    ["adresse_siege", "L'adresse du siège", 200],
    ["telephones", "Les téléphones", 120],
    ["email_officiel", "L'e-mail officiel", 160],
    ["site_web", "Le site web", 120],
  ];
  for (const [key, label, max] of fields) {
    if (body[key] !== undefined) {
      patch[key] = text(body, key, label, { min: 3, max, required: true });
      changed.push(key);
    }
  }

  const toRemove: string[] = [];
  for (const asset of ASSETS) {
    const pathKey = `${asset}_path` as const;
    if (body[asset]) {
      patch[pathKey] = await putImage("settings", asset, decodeImage(body[asset], `Le visuel ${asset}`, 1_500_000));
      if (current[pathKey]) toRemove.push(current[pathKey]!);
      changed.push(asset);
    } else if (body[`remove_${asset}`] === true && current[pathKey]) {
      patch[pathKey] = null;
      toRemove.push(current[pathKey]!);
      changed.push(`remove_${asset}`);
    }
  }

  const row = check(
    await db().from("gis_settings").update(patch).eq("id", 1).select(SETTINGS_COLUMNS).single(),
    "Enregistrement des paramètres",
  ) as SettingsRow;
  await removeFiles(toRemove);
  if (changed.length) await audit(actor, "settings.update", "gis_settings", { champs: changed });
  return { settings: await present(row) };
}
