import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Card, Modal, Notice, Spinner, StatusPill, TextAreaField } from "../components/ui.tsx";
import { studio } from "../lib/api.ts";
import { DOC_LABELS } from "../lib/documents.ts";
import { formatDateFR, formatDateTimeFR } from "../lib/format.ts";
import { describeError, useBusy } from "../lib/hooks.ts";
import { fetchImageAsDataUrl } from "../lib/image.ts";
import type { DocumentRow, InterventionRow } from "../lib/types.ts";
import { documentVerifyPath } from "../lib/urls.ts";
import { useSession } from "../session/SessionProvider.tsx";
import { downloadInterventionPdf } from "../templates/printJobs.tsx";

type Tab = "documents" | "interventions";

export default function RegistryPage() {
  const { isDirection, brand } = useSession();
  const navigate = useNavigate();
  const { busy, run } = useBusy();
  const [tab, setTab] = useState<Tab>("documents");
  const [docs, setDocs] = useState<DocumentRow[] | null>(null);
  const [ints, setInts] = useState<InterventionRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<DocumentRow | null>(null);
  const [motif, setMotif] = useState("");

  useEffect(() => {
    Promise.all([studio.documentsList(), studio.interventionsList()])
      .then(([d, i]) => {
        setDocs(d.documents);
        setInts(i.interventions);
      })
      .catch((err) => setError(describeError(err)));
  }, []);

  function reprint(doc: DocumentRow) {
    navigate(doc.type_doc === "ORDRE_MISSION" ? "/ordre-mission" : "/certificat", { state: { document: doc } });
  }

  async function confirmCancel() {
    if (!cancelling) return;
    const res = await run("cancel", () => studio.documentsCancel(cancelling.reference, motif), (r) => `Document ${r.document.reference} annulé.`);
    if (res) {
      setDocs((list) => list?.map((d) => (d.id === res.document.id ? res.document : d)) ?? null);
      setCancelling(null);
      setMotif("");
    }
  }

  const tabBtn = (t: Tab, label: string) => (
    <button type="button" onClick={() => setTab(t)} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === t ? "bg-white text-gisNavy shadow-sm" : "text-slate-600"}`} aria-pressed={tab === t}>
      {label}
    </button>
  );

  return (
    <div className="mx-auto max-w-6xl">
      <Card
        title="Registre officiel"
        actions={
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
            {tabBtn("documents", "Certificats, macarons & OM")}
            {tabBtn("interventions", "Fiches d'intervention")}
          </div>
        }
      >
        {error ? <Notice tone="error">{error}</Notice> : null}
        {tab === "documents" ? (
          !docs ? (
            !error && <LoadingRow />
          ) : docs.length === 0 ? (
            <Empty />
          ) : (
            <Table head={["Référence", "Type", "Client", "Date", "Statut", "Émis par", ""]}>
              {docs.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5 font-mono font-bold text-gisNavy">{d.reference}</td>
                  <td className="px-3 py-2.5">{DOC_LABELS[d.type_doc]}</td>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-slate-800">{d.client_nom}</div>
                    {d.annule_motif ? <div className="text-[10px] text-red-700">Annulé : {d.annule_motif}</div> : null}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">{formatDateFR(d.date_intervention)}</td>
                  <td className="px-3 py-2.5">
                    <StatusPill status={d.statut} />
                  </td>
                  <td className="px-3 py-2.5 text-slate-500">{d.issued_by_name ?? "—"}</td>
                  <td className="space-x-1.5 whitespace-nowrap px-3 py-2.5 text-right">
                    <a href={documentVerifyPath(d.reference, d.verification_hash)} target="_blank" rel="noopener" className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
                      Vérifier
                    </a>
                    <button type="button" onClick={() => reprint(d)} className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-gisNavy hover:bg-slate-100">
                      Réimprimer
                    </button>
                    {isDirection && d.statut !== "ANNULE" ? (
                      <button type="button" onClick={() => setCancelling(d)} className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-gisRed hover:bg-slate-100">
                        Annuler
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </Table>
          )
        ) : !ints ? (
          !error && <LoadingRow />
        ) : ints.length === 0 ? (
          <Empty />
        ) : (
          <Table head={["Référence", "Client", "Date", "Superviseur", "Saisie par", ""]}>
            {ints.map((i) => (
              <tr key={i.id} className="hover:bg-slate-50">
                <td className="px-3 py-2.5 font-mono font-bold text-gisNavy">{i.reference}</td>
                <td className="px-3 py-2.5 font-semibold text-slate-800">{i.client_nom}</td>
                <td className="whitespace-nowrap px-3 py-2.5">{formatDateTimeFR(i.created_at)}</td>
                <td className="px-3 py-2.5">{i.superviseur_nom ?? "—"}</td>
                <td className="px-3 py-2.5 text-slate-500">{i.created_by_name ?? "—"}</td>
                <td className="space-x-1.5 whitespace-nowrap px-3 py-2.5 text-right">
                  <a href={documentVerifyPath(i.reference, i.verification_hash)} target="_blank" rel="noopener" className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
                    Vérifier
                  </a>
                  <Button
                    variant="outline"
                    className="px-2 py-1 text-[11px]"
                    busy={busy === i.id}
                    onClick={() =>
                      void run(i.id, async () => {
                        const [client, superviseur] = await Promise.all([fetchImageAsDataUrl(i.signature_client_url), fetchImageAsDataUrl(i.signature_superviseur_url)]);
                        await downloadInterventionPdf(i, { client, superviseur }, brand);
                      }, "PDF téléchargé.")
                    }
                  >
                    PDF
                  </Button>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {cancelling ? (
        <Modal
          title={`Annuler ${cancelling.reference}`}
          onClose={() => setCancelling(null)}
          footer={
            <>
              <Button variant="outline" onClick={() => setCancelling(null)}>
                Retour
              </Button>
              <Button variant="danger" busy={busy === "cancel"} disabled={motif.trim().length < 3} onClick={() => void confirmCancel()}>
                Confirmer l'annulation
              </Button>
            </>
          }
        >
          <Notice tone="warn">L'annulation est définitive : la vérification publique affichera « document annulé ».</Notice>
          <TextAreaField label="Motif (obligatoire)" rows={3} maxLength={300} value={motif} onChange={(e) => setMotif(e.target.value)} />
        </Modal>
      ) : null}
    </div>
  );
}

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
            {head.map((h, i) => (
              <th key={i} className="px-3 py-2.5">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
    </div>
  );
}

function LoadingRow() {
  return (
    <div className="py-8 text-center text-xs text-slate-400">
      <Spinner />
    </div>
  );
}

function Empty() {
  return <div className="py-8 text-center text-xs text-slate-400">Aucun élément enregistré.</div>;
}
