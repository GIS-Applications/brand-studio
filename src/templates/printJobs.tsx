import { downloadBadgeSheet, downloadPdf, rasterize, SHEET_CAPACITY } from "../lib/export.ts";
import { safeFilename } from "../lib/format.ts";
import { fetchImageAsDataUrl } from "../lib/image.ts";
import { qrDataUrl } from "../lib/qr.ts";
import type { InterventionRow, Staff } from "../lib/types.ts";
import { badgeVerifyUrl, documentVerifyUrl, verifyHost } from "../lib/urls.ts";
import { BadgeBack, BadgeFront, type BadgeTheme } from "./Badge.tsx";
import { FORMATS, type Brand } from "./brand.ts";
import { InterventionReport, type InterventionData } from "./Documents.tsx";

export const PRODUITS = [
  "Pulvérisation insecticide résiduelle",
  "Pose de postes d'appâtage raticides",
  "Désinfection virucide / bactéricide",
  "Gel anti-blattes zones alimentaires",
  "Nettoyage haute pression",
  "Élagage / abattage sécurisé",
];

/** Rend et télécharge le bon d'intervention d'une fiche enregistrée. */
export async function downloadInterventionPdf(row: InterventionRow, signatures: { client: string | null; superviseur: string | null }, brand: Brand) {
  const qr = await qrDataUrl(documentVerifyUrl(row.reference, row.verification_hash));
  const data: InterventionData = {
    client: row.client_nom,
    site: row.site_adresse ?? "",
    superviseur: row.superviseur_nom ?? "",
    date: row.date_intervention,
    produits: row.produits_appliques ?? [],
    observations: row.observations ?? "",
    recommandations: row.recommandations ?? "",
    signatureClient: signatures.client,
    signatureSuperviseur: signatures.superviseur,
  };
  const F = FORMATS.a4Portrait;
  const canvas = await rasterize(
    <InterventionReport data={data} issued={{ reference: row.reference, code: row.verification_code, qr }} brand={brand} verifyHost={verifyHost()} />,
    F,
  );
  await downloadPdf([{ canvas, widthMm: F.widthMm, heightMm: F.heightMm }], `${safeFilename(`${row.reference}-${row.client_nom}`)}.pdf`);
}

/** Planche A4 de 8 badges CR80 horizontaux au format réel (recto, puis verso miroir). */
export async function downloadStaffSheet(agents: Staff[], theme: BadgeTheme, brand: Brand, onProgress?: (done: number, total: number) => void) {
  const list = agents.slice(0, SHEET_CAPACITY);
  const cards: { front: HTMLCanvasElement; back: HTMLCanvasElement }[] = [];
  for (const [i, s] of list.entries()) {
    const [photo, qr] = await Promise.all([fetchImageAsDataUrl(s.photo_url), qrDataUrl(badgeVerifyUrl(s.matricule))]);
    const props = {
      data: {
        matricule: s.matricule,
        nom_complet: s.nom_complet,
        poste: s.poste,
        departement: s.departement,
        telephone: s.telephone ?? "",
        date_expiration: s.date_expiration,
        statut: s.statut_effectif,
      },
      theme,
      orientation: "horizontal" as const,
      photo: { src: photo, zoom: 100, x: 0, y: 0 },
      qr,
      brand,
    };
    cards.push({
      front: await rasterize(<BadgeFront {...props} />, FORMATS.badgeHorizontal),
      back: await rasterize(<BadgeBack {...props} />, FORMATS.badgeHorizontal),
    });
    onProgress?.(i + 1, list.length);
  }
  await downloadBadgeSheet(cards, `GIS-Planche-Badges-${cards.length}x.pdf`);
}
