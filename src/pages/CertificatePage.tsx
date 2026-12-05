import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button, Card, Checkbox, Notice, ScaledPreview, SelectField, TextField } from "../components/ui.tsx";
import { studio } from "../lib/api.ts";
import { documentServices, reprintedDocument } from "../lib/documents.ts";
import { downloadPdf, downloadPng, rasterize } from "../lib/export.ts";
import { addDays, safeFilename, todayKinshasa } from "../lib/format.ts";
import { useBusy } from "../lib/hooks.ts";
import { useQrCode } from "../lib/qr.ts";
import type { DocumentRow } from "../lib/types.ts";
import { documentVerifyUrl, verifyHost } from "../lib/urls.ts";
import { useSession } from "../session/SessionProvider.tsx";
import { FORMATS } from "../templates/brand.ts";
import { Certificate, Macaron, type CertificateData, type Issued } from "../templates/Documents.tsx";

const SERVICE_OPTIONS = ["Désinfection", "Désinsectisation", "Dératisation", "Nettoyage professionnel", "Abattage & assainissement"];

type Format = "certificat" | "macaron";

function blank(): CertificateData {
  const today = todayKinshasa();
  return { client: "", site: "", services: ["Désinfection", "Désinsectisation", "Dératisation"], dateIntervention: today, prochainControle: addDays(today, 90), superviseur: "" };
}

/** Émission serveur d'un certificat 3D ou d'un macaron, puis export 300 DPI. */
export default function CertificatePage() {
  const { brand } = useSession();
  const { busy, run } = useBusy();
  const location = useLocation();
  const navigate = useNavigate();
  // Réimpression depuis le registre : le document est transmis dans l'état de navigation.
  const [reprint] = useState(() => reprintedDocument(location.state, ["CERTIFICAT_3D", "MACARON"]));
  const [format, setFormat] = useState<Format>(reprint?.type_doc === "MACARON" ? "macaron" : "certificat");
  const [data, setData] = useState<CertificateData>(() =>
    reprint
      ? {
          client: reprint.client_nom,
          site: reprint.site_adresse ?? "",
          services: documentServices(reprint),
          dateIntervention: reprint.date_intervention,
          prochainControle: reprint.prochain_controle ?? "",
          superviseur: reprint.details?.superviseur ?? "",
        }
      : blank(),
  );
  const [issued, setIssued] = useState<DocumentRow | null>(reprint);
  const qr = useQrCode(issued ? documentVerifyUrl(issued.reference, issued.verification_hash) : null);

  // Efface l'état de navigation pour qu'un rechargement reparte d'un formulaire vierge.
  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null });
  }, [location, navigate]);

  const set = <K extends keyof CertificateData>(k: K, v: CertificateData[K]) => setData((d) => ({ ...d, [k]: v }));
  const locked = Boolean(issued);
  const issuedView: Issued | null = issued ? { reference: issued.reference, code: issued.verification_code, qr, cancelled: issued.statut === "ANNULE" } : null;
  const host = verifyHost();
  const F = format === "macaron" ? FORMATS.macaron : FORMATS.a4Landscape;
  const node = format === "macaron" ? <Macaron data={data} issued={issuedView} brand={brand} /> : <Certificate data={data} issued={issuedView} brand={brand} verifyHost={host} />;

  async function issue() {
    if (data.client.trim().length < 2) return run("issue", () => Promise.reject(new Error("Le nom du client est obligatoire.")));
    const res = await run(
      "issue",
      () =>
        studio.documentsIssue({
          type_doc: format === "macaron" ? "MACARON" : "CERTIFICAT_3D",
          client_nom: data.client,
          site_adresse: data.site || undefined,
          date_intervention: data.dateIntervention,
          prochain_controle: data.prochainControle || undefined,
          services: data.services,
          superviseur: data.superviseur || undefined,
        }),
      (r) => `Document ${r.document.reference} émis. Vous pouvez l'exporter.`,
    );
    if (res) setIssued(res.document);
  }

  const filename = issued ? safeFilename(`${issued.reference}-${data.client}`) : "";

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 lg:grid-cols-12">
      <Card className="h-fit lg:col-span-4" title="Certificat 3D & macaron">
        <div className="space-y-4">
          <SelectField label="Format" value={format} disabled={locked} onChange={(e) => setFormat(e.target.value as Format)}>
            <option value="certificat">Certificat officiel (A4 paysage)</option>
            <option value="macaron">Macaron vitrine (120 × 120 mm)</option>
          </SelectField>
          <TextField label="Client / établissement *" value={data.client} disabled={locked} onChange={(e) => set("client", e.target.value)} maxLength={160} />
          <TextField label="Adresse du site traité" value={data.site} disabled={locked} onChange={(e) => set("site", e.target.value)} maxLength={200} />
          <fieldset className="space-y-1.5">
            <legend className="mb-1.5 text-xs font-semibold text-slate-700">Traitements réalisés</legend>
            {SERVICE_OPTIONS.map((s) => (
              <Checkbox
                key={s}
                label={s}
                disabled={locked}
                checked={data.services.includes(s)}
                onChange={(on) => set("services", on ? [...data.services, s] : data.services.filter((x) => x !== s))}
              />
            ))}
          </fieldset>
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Date d'intervention" type="date" value={data.dateIntervention} disabled={locked} onChange={(e) => set("dateIntervention", e.target.value)} />
            <TextField label="Prochain contrôle" type="date" value={data.prochainControle} disabled={locked} onChange={(e) => set("prochainControle", e.target.value)} />
          </div>
          <TextField label="Superviseur technique" value={data.superviseur} disabled={locked} onChange={(e) => set("superviseur", e.target.value)} maxLength={120} />

          {issued ? (
            <Notice tone={issued.statut === "ANNULE" ? "error" : "success"}>
              <strong>{issued.reference}</strong> — code <span className="font-mono">{issued.verification_code}</span>
              {issued.statut === "ANNULE" ? " — document ANNULÉ" : ""}
            </Notice>
          ) : (
            <Notice>La référence officielle et le QR sont attribués par le serveur à l'émission. L'export n'est possible qu'après.</Notice>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            {!issued ? (
              <Button className="flex-1 py-2.5" busy={busy === "issue"} onClick={() => void issue()}>
                Émettre le document
              </Button>
            ) : (
              <>
                <Button variant="outline" className="py-2.5" onClick={() => { setIssued(null); setData(blank()); }}>
                  Nouveau
                </Button>
                <Button
                  variant="outline"
                  className="py-2.5"
                  busy={busy === "png"}
                  disabled={!qr}
                  onClick={() => void run("png", async () => downloadPng(await rasterize(node, F), `${filename}-300dpi.png`), "PNG 300 DPI téléchargé.")}
                >
                  PNG 300 DPI
                </Button>
                <Button
                  variant="danger"
                  className="flex-1 py-2.5"
                  busy={busy === "pdf"}
                  disabled={!qr}
                  onClick={() =>
                    void run("pdf", async () => downloadPdf([{ canvas: await rasterize(node, F), widthMm: F.widthMm, heightMm: F.heightMm }], `${filename}.pdf`), "PDF téléchargé.")
                  }
                >
                  PDF {format === "macaron" ? "120 × 120 mm" : "A4"}
                </Button>
              </>
            )}
          </div>
        </div>
      </Card>
      <div className="rounded-xl border border-slate-200 bg-slate-100 p-5 lg:col-span-8">
        <ScaledPreview width={F.cssWidth} height={F.cssHeight}>
          <div className="shadow-xl">{node}</div>
        </ScaledPreview>
      </div>
    </div>
  );
}
