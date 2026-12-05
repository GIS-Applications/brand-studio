import { useState } from "react";
import { CardStage } from "../components/CardStage.tsx";
import { Button, Card, SelectField, TextField, useDebounced } from "../components/ui.tsx";
import { downloadPdf, downloadPng, rasterize } from "../lib/export.ts";
import { firstPhone, safeFilename } from "../lib/format.ts";
import { useBusy } from "../lib/hooks.ts";
import { useQrCode } from "../lib/qr.ts";
import { buildVCard } from "../lib/vcard.ts";
import { useSession } from "../session/SessionProvider.tsx";
import { FORMATS } from "../templates/brand.ts";
import { BusinessCardBack, BusinessCardFront, type BusinessCardData, type BusinessCardTheme } from "../templates/BusinessCard.tsx";

export default function BusinessCardPage() {
  const { brand, user } = useSession();
  const { busy, run } = useBusy();
  const phones = brand.company.telephones.split("/").map((p) => p.trim());
  const [data, setData] = useState<BusinessCardData>({
    theme: "white",
    name: user?.name ?? "",
    title: "",
    phone: firstPhone(brand.company.telephones),
    phone2: phones[1] ?? "",
    email: brand.company.email,
    web: brand.company.site,
    address: brand.company.adresse,
  });
  const [flipped, setFlipped] = useState(false);
  const [guides, setGuides] = useState(false);
  const vcard = useDebounced(buildVCard({ ...data, name: data.name || "GIS" }));
  const qr = useQrCode(vcard);
  const F = FORMATS.businessCard;

  const set = <K extends keyof BusinessCardData>(k: K, v: BusinessCardData[K]) => setData((d) => ({ ...d, [k]: v }));
  const name = safeFilename(`GIS-Carte-${data.name || "visite"}`);

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 lg:grid-cols-12">
      <Card className="h-fit lg:col-span-5" title="Carte de visite (85 × 55 mm — vCard 3.0)">
        <div className="space-y-4">
          <SelectField label="Modèle" value={data.theme} onChange={(e) => set("theme", e.target.value as BusinessCardTheme)}>
            <option value="white">Exécutif blanc minimaliste</option>
            <option value="navy">Direction bleu marine</option>
            <option value="split">Signature bicolore GIS</option>
          </SelectField>
          <TextField label="Nom complet" value={data.name} onChange={(e) => set("name", e.target.value)} maxLength={80} />
          <TextField label="Titre / fonction" value={data.title} onChange={(e) => set("title", e.target.value)} maxLength={80} />
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Téléphone / WhatsApp" value={data.phone} onChange={(e) => set("phone", e.target.value)} maxLength={40} />
            <TextField label="Téléphone secondaire" value={data.phone2} onChange={(e) => set("phone2", e.target.value)} maxLength={40} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextField label="E-mail professionnel" type="email" value={data.email} onChange={(e) => set("email", e.target.value)} maxLength={120} />
            <TextField label="Site web" value={data.web} onChange={(e) => set("web", e.target.value)} maxLength={80} />
          </div>
          <TextField label="Adresse du bureau" value={data.address} onChange={(e) => set("address", e.target.value)} maxLength={140} />
          <div className="flex gap-2 pt-1">
            <Button
              variant="outline"
              className="flex-1 py-2.5"
              busy={busy === "png"}
              disabled={!qr}
              onClick={() =>
                void run("png", async () => {
                  const node = flipped ? <BusinessCardBack brand={brand} /> : <BusinessCardFront data={data} qr={qr} brand={brand} />;
                  await downloadPng(await rasterize(node, F), `${name}-${flipped ? "verso" : "recto"}-300dpi.png`);
                }, "PNG 300 DPI téléchargé.")
              }
            >
              PNG 300 DPI
            </Button>
            <Button
              variant="danger"
              className="flex-1 py-2.5"
              busy={busy === "pdf"}
              disabled={!qr}
              onClick={() =>
                void run("pdf", async () => {
                  const front = await rasterize(<BusinessCardFront data={data} qr={qr} brand={brand} />, F);
                  const back = await rasterize(<BusinessCardBack brand={brand} />, F);
                  await downloadPdf(
                    [
                      { canvas: front, widthMm: F.widthMm, heightMm: F.heightMm },
                      { canvas: back, widthMm: F.widthMm, heightMm: F.heightMm },
                    ],
                    `${name}-85x55.pdf`,
                  );
                }, "PDF 85 × 55 mm recto-verso téléchargé.")
              }
            >
              PDF 85 × 55 mm (R/V)
            </Button>
          </div>
        </div>
      </Card>

      <Card className="flex flex-col items-center lg:col-span-7">
        <div className="mb-2 flex w-full flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" onClick={() => setFlipped((f) => !f)}>
              ⟲ Retourner (recto / verso)
            </Button>
            <label className="flex cursor-pointer select-none items-center gap-1.5 text-xs text-slate-600">
              <input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} className="accent-gisRed" />
              Traits de coupe
            </label>
          </div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-gisNavy">Face : {flipped ? "verso" : "recto"}</span>
        </div>
        <CardStage
          width={F.cssWidth}
          height={F.cssHeight}
          pxPerMm={F.cssWidth / F.widthMm}
          flipped={flipped}
          guides={guides}
          front={<BusinessCardFront data={data} qr={qr} brand={brand} />}
          back={<BusinessCardBack brand={brand} />}
        />
        <p className="mt-2 text-center text-[11px] text-slate-500">Le QR encode une fiche vCard 3.0, lisible sans connexion par tout smartphone.</p>
      </Card>
    </div>
  );
}
