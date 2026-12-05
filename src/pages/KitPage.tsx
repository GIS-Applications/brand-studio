import { useRef, useState } from "react";
import { Button, Card, ScaledPreview, SelectField, TextAreaField, TextField, useToast } from "../components/ui.tsx";
import { downloadPng, rasterize } from "../lib/export.ts";
import { firstPhone } from "../lib/format.ts";
import { useBusy } from "../lib/hooks.ts";
import { useSession } from "../session/SessionProvider.tsx";
import { FORMATS, WHATSAPP_DPI } from "../templates/brand.ts";
import { EmailSignature, WhatsAppPoster, type EmailSignatureData, type PosterData, type PosterTheme } from "../templates/Digital.tsx";

const POLES = ["Nettoyage professionnel & industriel", "Désinfection sanitaire", "Désinsectisation complète", "Dératisation préventive & curative", "Abattage d'arbres & élagage sécurisé"];

export default function KitPage() {
  const { brand, user } = useSession();
  const toast = useToast();
  const { busy, run } = useBusy();
  const sigRef = useRef<HTMLTableElement>(null);
  const [sig, setSig] = useState<EmailSignatureData>({ name: user?.name ?? "", role: "", phone: firstPhone(brand.company.telephones), email: brand.company.email });
  const [poster, setPoster] = useState<PosterData>({
    service: POLES[0],
    theme: "navy",
    headline: "Des espaces impeccables pour votre entreprise",
    bullets: ["Équipe formée et identifiée par badge officiel", "Produits homologués respectueux de la santé", "Intervention rapide sur tout Kinshasa"],
    cta: "Demandez un devis gratuit sous 24 h",
  });
  const [bulletsText, setBulletsText] = useState(poster.bullets.join("\n"));

  // Le HTML copié est celui produit par React : toutes les valeurs saisies sont échappées.
  async function copy(kind: "rich" | "html") {
    const html = sigRef.current?.outerHTML ?? "";
    try {
      if (kind === "rich" && "ClipboardItem" in window) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([html], { type: "text/html" }),
            "text/plain": new Blob([sigRef.current?.innerText ?? ""], { type: "text/plain" }),
          }),
        ]);
        toast("Signature copiée : collez-la (Ctrl+V) dans les paramètres de Gmail ou d'Outlook.", "success");
      } else {
        await navigator.clipboard.writeText(html);
        toast("Code HTML de la signature copié.", "success");
      }
    } catch {
      toast("Copie refusée par le navigateur. Sélectionnez l'aperçu et copiez-le manuellement.", "error");
    }
  }

  const F = FORMATS.whatsapp;
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Card
        title="Signature e-mail (Gmail / Outlook)"
        actions={
          <div className="flex gap-2">
            <Button onClick={() => void copy("rich")}>Copier pour Gmail / Outlook</Button>
            <Button variant="outline" onClick={() => void copy("html")}>
              Copier le code HTML
            </Button>
          </div>
        }
      >
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            <TextField className="col-span-2" label="Nom & prénom" value={sig.name} onChange={(e) => setSig({ ...sig, name: e.target.value })} maxLength={80} />
            <TextField className="col-span-2" label="Poste / département" value={sig.role} onChange={(e) => setSig({ ...sig, role: e.target.value })} maxLength={80} />
            <TextField label="Téléphone" value={sig.phone} onChange={(e) => setSig({ ...sig, phone: e.target.value })} maxLength={40} />
            <TextField label="E-mail" type="email" value={sig.email} onChange={(e) => setSig({ ...sig, email: e.target.value })} maxLength={120} />
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-5 lg:col-span-7">
            <EmailSignature ref={sigRef} data={sig} brand={brand} />
          </div>
        </div>
      </Card>

      <Card
        title="Visuel WhatsApp Business & réseaux (1080 × 1080 px)"
        actions={
          <Button
            variant="danger"
            busy={busy === "wa"}
            onClick={() => void run("wa", async () => downloadPng(await rasterize(<WhatsAppPoster data={poster} brand={brand} />, F, WHATSAPP_DPI), "GIS-Visuel-WhatsApp-1080x1080.png"), "Visuel 1080 × 1080 px téléchargé.")}
          >
            Télécharger PNG 1080 × 1080
          </Button>
        }
      >
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <SelectField label="Pôle d'expertise" value={poster.service} onChange={(e) => setPoster({ ...poster, service: e.target.value })}>
              {POLES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </SelectField>
            <SelectField label="Style" value={poster.theme} onChange={(e) => setPoster({ ...poster, theme: e.target.value as PosterTheme })}>
              <option value="navy">Fond bleu marine corporate</option>
              <option value="light">Fond blanc épuré</option>
              <option value="red">Accent rouge impact</option>
            </SelectField>
            <TextField label="Titre accrocheur" value={poster.headline} onChange={(e) => setPoster({ ...poster, headline: e.target.value })} maxLength={90} />
            <TextAreaField
              label="Points clés (un par ligne, 5 au plus)"
              rows={4}
              value={bulletsText}
              onChange={(e) => {
                setBulletsText(e.target.value);
                setPoster({ ...poster, bullets: e.target.value.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 5) });
              }}
            />
            <TextField label="Appel à l'action" value={poster.cta} onChange={(e) => setPoster({ ...poster, cta: e.target.value })} maxLength={60} />
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-100 p-5 lg:col-span-7">
            <ScaledPreview width={F.cssWidth} height={F.cssHeight}>
              <div className="overflow-hidden rounded-xl shadow-xl">
                <WhatsAppPoster data={poster} brand={brand} />
              </div>
            </ScaledPreview>
          </div>
        </div>
      </Card>
    </div>
  );
}
