import { useRef, useState } from "react";
import { SignaturePad, type SignaturePadHandle } from "../components/SignaturePad.tsx";
import { Button, Card, Checkbox, Notice, TextAreaField, TextField } from "../components/ui.tsx";
import { studio } from "../lib/api.ts";
import { useBusy } from "../lib/hooks.ts";
import type { InterventionRow } from "../lib/types.ts";
import { useSession } from "../session/SessionProvider.tsx";
import { downloadInterventionPdf, PRODUITS } from "../templates/printJobs.tsx";

const EMPTY = { client: "", site: "", superviseur: "", produits: [] as string[], observations: "", recommandations: "Aérer les locaux pendant 2 heures après traitement. Ne pas déplacer les postes d'appâtage numérotés." };

export default function InterventionPage() {
  const { brand, user } = useSession();
  const { busy, run } = useBusy();
  const [form, setForm] = useState({ ...EMPTY, superviseur: user?.name ?? "" });
  const [saved, setSaved] = useState<{ row: InterventionRow; signatures: { client: string | null; superviseur: string | null } } | null>(null);
  const clientPad = useRef<SignaturePadHandle>(null);
  const supPad = useRef<SignaturePadHandle>(null);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const locked = Boolean(saved);

  async function saveAndExport() {
    if (form.client.trim().length < 2) return run("save", () => Promise.reject(new Error("Le nom du client est obligatoire.")));
    const signatures = { client: clientPad.current?.toDataUrl() ?? null, superviseur: supPad.current?.toDataUrl() ?? null };
    const res = await run("save", async () => {
      const { intervention } = await studio.interventionsSave({
        client_nom: form.client,
        site_adresse: form.site || undefined,
        superviseur_nom: form.superviseur || undefined,
        produits_appliques: form.produits,
        observations: form.observations || undefined,
        recommandations: form.recommandations || undefined,
        signature_client: signatures.client,
        signature_superviseur: signatures.superviseur,
      });
      setSaved({ row: intervention, signatures });
      // PDF généré seulement après attribution de la référence serveur.
      await downloadInterventionPdf(intervention, signatures, brand);
      return intervention;
    }, (r) => `Fiche ${r.reference} enregistrée, PDF téléchargé.`);
    return res;
  }

  function reset() {
    setSaved(null);
    setForm({ ...EMPTY, superviseur: user?.name ?? "" });
    clientPad.current?.clear();
    supPad.current?.clear();
  }

  return (
    <div className="mx-auto max-w-4xl">
      <Card>
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-gisRed">Rapport mobile & tablette</div>
              <h2 className="font-display text-lg font-bold text-gisNavy">Bon de passage & fiche d'intervention</h2>
            </div>
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-600">{saved ? saved.row.reference : "Référence attribuée à l'enregistrement"}</span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <TextField label="Client / site *" value={form.client} disabled={locked} onChange={(e) => set("client", e.target.value)} maxLength={160} placeholder="Nom de l'entreprise ou du client" />
            <TextField label="Adresse / commune" value={form.site} disabled={locked} onChange={(e) => set("site", e.target.value)} maxLength={200} placeholder="Ex. Gombe, Kinshasa" />
            <TextField label="Superviseur GIS" value={form.superviseur} disabled={locked} onChange={(e) => set("superviseur", e.target.value)} maxLength={120} />
          </div>

          <fieldset>
            <legend className="mb-2 text-xs font-semibold text-slate-700">Opérations & produits appliqués</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {PRODUITS.map((p) => (
                <Checkbox key={p} boxed label={p} disabled={locked} checked={form.produits.includes(p)} onChange={(on) => set("produits", on ? [...form.produits, p] : form.produits.filter((x) => x !== p))} />
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <TextAreaField label="Observations techniques" rows={3} value={form.observations} disabled={locked} onChange={(e) => set("observations", e.target.value)} maxLength={2000} placeholder="Zones traitées, constats sur site…" />
            <TextAreaField label="Consignes de sécurité client" rows={3} value={form.recommandations} disabled={locked} onChange={(e) => set("recommandations", e.target.value)} maxLength={2000} />
          </div>

          <div className="grid grid-cols-1 gap-5 pt-2 md:grid-cols-2">
            {[
              { ref: clientPad, label: "Signature client (bon pour exécution)" },
              { ref: supPad, label: "Signature superviseur GIS" },
            ].map(({ ref, label }) => (
              <div key={label} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-gisNavy">{label}</span>
                  {!locked ? (
                    <button type="button" onClick={() => ref.current?.clear()} className="text-[11px] font-semibold text-gisRed hover:underline">
                      Effacer
                    </button>
                  ) : null}
                </div>
                <SignaturePad ref={ref} label={label} disabled={locked} />
              </div>
            ))}
          </div>

          {saved ? (
            <Notice tone="success">
              Fiche <strong>{saved.row.reference}</strong> enregistrée — code d'authenticité <span className="font-mono">{saved.row.verification_code}</span>.
            </Notice>
          ) : null}

          <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-3">
            {saved ? (
              <>
                <Button variant="outline" onClick={reset}>
                  Nouvelle fiche
                </Button>
                <Button variant="danger" busy={busy === "pdf"} onClick={() => void run("pdf", () => downloadInterventionPdf(saved.row, saved.signatures, brand), "PDF téléchargé.")}>
                  Télécharger à nouveau le PDF
                </Button>
              </>
            ) : (
              <Button variant="danger" className="px-5 py-2.5" busy={busy === "save"} onClick={() => void saveAndExport()}>
                Enregistrer & télécharger le rapport PDF A4
              </Button>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
