import { useRef, useState } from "react";
import { Button, Card, Notice, TextField } from "../components/ui.tsx";
import { studio, type SettingsInput } from "../lib/api.ts";
import { formatDateTimeFR } from "../lib/format.ts";
import { useBusy } from "../lib/hooks.ts";
import { ACCEPT_ATTR, prepareImage } from "../lib/image.ts";
import { isValidEmail, safeImageSrc } from "../lib/urls.ts";
import { useSession } from "../session/SessionProvider.tsx";

type AssetKey = "logo" | "cachet" | "signature_dg";

const ASSETS: { key: AssetKey; label: string; hint: string; current: (b: ReturnType<typeof useSession>["brand"]) => string | null }[] = [
  { key: "logo", label: "Logo personnalisé", hint: "Sinon : logo officiel vectoriel.", current: (b) => b.logo },
  { key: "cachet", label: "Cachet humide", hint: "PNG transparent conseillé. Sinon : sceau vectoriel.", current: (b) => b.cachet },
  { key: "signature_dg", label: "Signature du DG", hint: "PNG transparent conseillé.", current: (b) => b.signatureDg },
];

/** Paramètres officiels (Direction générale uniquement, contrôlé aussi côté serveur). */
export default function SettingsPage() {
  const { settings, brand, applySettings } = useSession();
  const { busy, run } = useBusy();
  const [fields, setFields] = useState({
    adresse_siege: settings?.adresse_siege ?? "",
    telephones: settings?.telephones ?? "",
    email_officiel: settings?.email_officiel ?? "",
    site_web: settings?.site_web ?? "",
  });
  const [assets, setAssets] = useState<Partial<Record<AssetKey, string | null>>>({});
  const inputs = useRef<Partial<Record<AssetKey, HTMLInputElement | null>>>({});

  async function pick(key: AssetKey, file: File | undefined) {
    if (!file) return;
    await run(key, async () => {
      const src = await prepareImage(file, { maxSize: key === "logo" ? 1600 : 900, format: "image/png", maxBytes: 1_400_000 });
      setAssets((a) => ({ ...a, [key]: src }));
    });
  }

  async function save() {
    if (fields.email_officiel && !isValidEmail(fields.email_officiel)) return run("save", () => Promise.reject(new Error("L'e-mail officiel n'est pas valide.")));
    const input: SettingsInput = { ...fields };
    for (const [key, value] of Object.entries(assets) as [AssetKey, string | null][]) {
      if (value) input[key] = value;
      else input[`remove_${key}`] = true;
    }
    const res = await run("save", () => studio.settingsUpdate(input), "Paramètres enregistrés.");
    if (res) {
      await applySettings(res.settings);
      setAssets({});
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Card title="Coordonnées officielles">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField className="sm:col-span-2" label="Adresse physique du siège" value={fields.adresse_siege} onChange={(e) => setFields({ ...fields, adresse_siege: e.target.value })} maxLength={200} />
          <TextField label="Téléphones officiels" value={fields.telephones} onChange={(e) => setFields({ ...fields, telephones: e.target.value })} maxLength={120} hint="Séparés par « / »." />
          <TextField label="E-mail officiel" type="email" value={fields.email_officiel} onChange={(e) => setFields({ ...fields, email_officiel: e.target.value })} maxLength={160} />
          <TextField label="Site web" value={fields.site_web} onChange={(e) => setFields({ ...fields, site_web: e.target.value })} maxLength={120} />
        </div>
        <p className="mt-3 text-[11px] text-slate-500">
          RCCM {brand.company.rccm} · ID. NAT. {brand.company.id_nat} · NIF {brand.company.nif} (identifiants légaux verrouillés).
        </p>
      </Card>

      <Card title="Logo, cachet & signature (PNG, JPEG ou WebP)">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {ASSETS.map(({ key, label, hint, current }) => {
            const pending = key in assets;
            const shown = safeImageSrc(pending ? assets[key] : current(brand));
            return (
              <div key={key} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="font-semibold text-slate-700">{label}</div>
                <div className="flex h-20 items-center justify-center rounded border border-dashed border-slate-300 bg-white">
                  {shown ? <img src={shown} alt={label} className="max-h-16 max-w-full object-contain" /> : <span className="text-[11px] text-slate-400">Par défaut</span>}
                </div>
                <p className="text-[11px] text-slate-500">{hint}</p>
                <div className="flex flex-wrap gap-1.5">
                  <Button variant="outline" className="px-2.5 py-1 text-[11px]" busy={busy === key} onClick={() => inputs.current[key]?.click()}>
                    Choisir
                  </Button>
                  {shown ? (
                    <Button variant="ghost" className="px-2.5 py-1 text-[11px]" onClick={() => setAssets((a) => ({ ...a, [key]: null }))}>
                      Retirer
                    </Button>
                  ) : null}
                </div>
                <input ref={(el) => void (inputs.current[key] = el)} type="file" accept={ACCEPT_ATTR} className="hidden" onChange={(e) => { void pick(key, e.target.files?.[0]); e.target.value = ""; }} />
                {pending ? <div className="text-[11px] font-semibold text-amber-700">Modification non enregistrée</div> : null}
              </div>
            );
          })}
        </div>
      </Card>

      {settings?.updated_by_name ? <Notice>Dernière modification par {settings.updated_by_name} le {formatDateTimeFR(settings.updated_at)}.</Notice> : null}
      <div className="flex justify-end">
        <Button className="px-6 py-2.5" busy={busy === "save"} onClick={() => void save()}>
          Enregistrer les paramètres
        </Button>
      </div>
    </div>
  );
}
