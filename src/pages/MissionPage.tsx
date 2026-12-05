import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button, Card, Notice, ScaledPreview, TextAreaField, TextField } from "../components/ui.tsx";
import { studio } from "../lib/api.ts";
import { reprintedDocument } from "../lib/documents.ts";
import { downloadPdf, rasterize } from "../lib/export.ts";
import { addDays, safeFilename, todayKinshasa } from "../lib/format.ts";
import { useBusy, useStaffList } from "../lib/hooks.ts";
import { useQrCode } from "../lib/qr.ts";
import type { DocumentRow, MissionAgent } from "../lib/types.ts";
import { documentVerifyUrl, verifyHost } from "../lib/urls.ts";
import { useSession } from "../session/SessionProvider.tsx";
import { FORMATS } from "../templates/brand.ts";
import { MissionOrder, type Issued } from "../templates/Documents.tsx";

interface Form {
  client: string;
  site: string;
  objet: string;
  dateDebut: string;
  dateFin: string;
  materiel: string;
  agents: string[];
}

function blank(): Form {
  const today = todayKinshasa();
  return { client: "", site: "", objet: "", dateDebut: today, dateFin: addDays(today, 1), materiel: "", agents: [] };
}

/** Ordre de mission : référence et date de fin enregistrées par le serveur, agents actifs uniquement. */
export default function MissionPage() {
  const { brand } = useSession();
  const { staff, loading } = useStaffList();
  const { busy, run } = useBusy();
  const location = useLocation();
  const navigate = useNavigate();
  // Réimpression depuis le registre : le document est transmis dans l'état de navigation.
  const [reprint] = useState(() => reprintedDocument(location.state, ["ORDRE_MISSION"]));
  const [form, setForm] = useState<Form>(() =>
    reprint
      ? {
          client: reprint.client_nom,
          site: reprint.site_adresse ?? "",
          objet: reprint.details?.objet ?? reprint.service_concerne ?? "",
          dateDebut: reprint.date_intervention,
          dateFin: reprint.date_fin ?? reprint.date_intervention,
          materiel: reprint.details?.materiel ?? reprint.observations ?? "",
          agents: reprint.agents_ids ?? [],
        }
      : blank(),
  );
  const [issued, setIssued] = useState<DocumentRow | null>(reprint);
  const qr = useQrCode(issued ? documentVerifyUrl(issued.reference, issued.verification_hash) : null);
  const active = useMemo(() => staff.filter((s) => s.statut_effectif === "ACTIF"), [staff]);

  // Efface l'état de navigation pour qu'un rechargement reparte d'un formulaire vierge.
  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null });
  }, [location, navigate]);

  const locked = Boolean(issued);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  // Après émission : instantané serveur des agents (une réimpression reste identique).
  const agents: MissionAgent[] = issued?.details?.agents ?? active.filter((s) => form.agents.includes(s.matricule));
  const issuedView: Issued | null = issued ? { reference: issued.reference, code: issued.verification_code, qr, cancelled: issued.statut === "ANNULE" } : null;
  const node = (
    <MissionOrder
      data={{ ...form, agents, dateEmission: issued ? issued.created_at.slice(0, 10) : todayKinshasa() }}
      issued={issuedView}
      brand={brand}
      verifyHost={verifyHost()}
    />
  );
  const F = FORMATS.a4Portrait;

  async function issue() {
    const problem =
      form.client.trim().length < 2
        ? "Le nom du client est obligatoire."
        : form.objet.trim().length < 3
          ? "L'objet de la mission est obligatoire."
          : !form.dateFin || form.dateFin < form.dateDebut
            ? "La date de fin doit suivre la date de début."
            : form.agents.length === 0
              ? "Sélectionnez au moins un agent actif."
              : null;
    if (problem) return run("issue", () => Promise.reject(new Error(problem)));
    const res = await run(
      "issue",
      () =>
        studio.documentsIssue({
          type_doc: "ORDRE_MISSION",
          client_nom: form.client,
          site_adresse: form.site || undefined,
          date_intervention: form.dateDebut,
          date_fin: form.dateFin,
          objet: form.objet,
          materiel: form.materiel || undefined,
          agents: form.agents,
        }),
      (r) => `Ordre de mission ${r.document.reference} émis.`,
    );
    if (res) setIssued(res.document);
  }

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 lg:grid-cols-12">
      <Card className="h-fit lg:col-span-4" title="Ordre de mission (A4)">
        <div className="space-y-4">
          <TextField label="Client / institution *" value={form.client} disabled={locked} onChange={(e) => set("client", e.target.value)} maxLength={160} />
          <TextField label="Site d'intervention" value={form.site} disabled={locked} onChange={(e) => set("site", e.target.value)} maxLength={200} />
          <TextField label="Objet de la mission *" value={form.objet} disabled={locked} onChange={(e) => set("objet", e.target.value)} maxLength={300} />
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Date de début" type="date" value={form.dateDebut} disabled={locked} onChange={(e) => set("dateDebut", e.target.value)} />
            <TextField label="Date de fin *" type="date" value={form.dateFin} min={form.dateDebut} disabled={locked} onChange={(e) => set("dateFin", e.target.value)} />
          </div>
          <TextAreaField label="Équipements & logistique autorisés" rows={3} value={form.materiel} disabled={locked} onChange={(e) => set("materiel", e.target.value)} maxLength={1000} />
          <fieldset>
            <legend className="mb-1.5 text-xs font-semibold text-slate-700">Équipe accréditée (agents actifs)</legend>
            <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs">
              {loading ? (
                <div className="p-1 text-slate-400">Chargement…</div>
              ) : active.length === 0 ? (
                <div className="p-1 italic text-slate-400">Aucun agent actif dans la base.</div>
              ) : (
                active.map((s) => (
                  <label key={s.id} className="flex cursor-pointer items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2 py-1.5 hover:bg-slate-50">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="accent-gisNavy"
                        disabled={locked}
                        checked={form.agents.includes(s.matricule)}
                        onChange={(e) => set("agents", e.target.checked ? [...form.agents, s.matricule].slice(0, 20) : form.agents.filter((m) => m !== s.matricule))}
                      />
                      <span className="font-semibold text-slate-800">{s.nom_complet}</span>
                    </span>
                    <span className="font-mono text-[10px] text-gisNavy">{s.matricule}</span>
                  </label>
                ))
              )}
            </div>
          </fieldset>

          {issued ? (
            <Notice tone={issued.statut === "ANNULE" ? "error" : "success"}>
              <strong>{issued.reference}</strong> — code <span className="font-mono">{issued.verification_code}</span>
              {issued.statut === "ANNULE" ? " — document ANNULÉ" : ""}
            </Notice>
          ) : (
            <Notice>La référence officielle et le QR sont attribués par le serveur à l'émission. L'export PDF n'est possible qu'après.</Notice>
          )}

          <div className="flex gap-2 pt-1">
            {!issued ? (
              <Button className="flex-1 py-2.5" busy={busy === "issue"} onClick={() => void issue()}>
                Émettre l'ordre de mission
              </Button>
            ) : (
              <>
                <Button variant="outline" className="py-2.5" onClick={() => { setIssued(null); setForm(blank()); }}>
                  Nouveau
                </Button>
                <Button
                  variant="danger"
                  className="flex-1 py-2.5"
                  busy={busy === "pdf"}
                  disabled={!qr}
                  onClick={() =>
                    void run(
                      "pdf",
                      async () => downloadPdf([{ canvas: await rasterize(node, F), widthMm: F.widthMm, heightMm: F.heightMm }], `${safeFilename(`${issued.reference}-${form.client}`)}.pdf`),
                      "PDF A4 téléchargé.",
                    )
                  }
                >
                  Exporter PDF A4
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
