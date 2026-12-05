import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { errorMessage, verifyDocument } from "../lib/api.ts";
import { formatDateFR, formatDateTimeFR } from "../lib/format.ts";
import type { DocumentVerification } from "../lib/types.ts";
import { DOC_LABELS, readDocumentParams } from "../lib/documents.ts";
import { PublicShell, type BannerTone } from "./PublicShell.tsx";

type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "done"; result: DocumentVerification };
type Answer = { key: string; state: State };

const BANNERS: Record<DocumentVerification["status"], [string, BannerTone]> = {
  VALIDE: ["Document authentique et valide", "ok"],
  EXPIRE: ["Document authentique mais expiré", "warn"],
  ANNULE: ["Alerte : document annulé", "alert"],
  CODE_INVALIDE: ["Alerte : code d'authenticité incorrect", "alert"],
  INTROUVABLE: ["Document inconnu", "alert"],
};

export default function VerifyDocumentPage() {
  const [search] = useSearchParams();
  const query = readDocumentParams(search);
  const key = query ? `${query.ref}|${query.h ?? query.code}` : "";
  const [attempt, setAttempt] = useState(0);
  const requestKey = `${key}#${attempt}`;
  // La réponse est rattachée à la requête : tant qu'elle ne correspond pas, on affiche « en cours ».
  const [answer, setAnswer] = useState<Answer | null>(null);
  const state: State = answer?.key === requestKey ? answer.state : { kind: "loading" };

  useEffect(() => {
    if (!key) return;
    const [ref, secret] = key.split("|");
    const ctrl = new AbortController();
    verifyDocument(secret.length === 64 ? { ref, h: secret } : { ref, code: secret }, ctrl.signal)
      .then((result) => setAnswer({ key: requestKey, state: { kind: "done", result } }))
      .catch((err) => {
        if ((err as Error).name !== "AbortError") setAnswer({ key: requestKey, state: { kind: "error", message: errorMessage(err) } });
      });
    return () => ctrl.abort();
  }, [key, requestKey]);

  if (!query) {
    return (
      <PublicShell subtitle="Vérification document" banner="Lien incomplet" tone="warn">
        <p className="text-center text-xs text-slate-600">
          Le lien ne contient pas de référence et de code valides. Saisissez la référence et le code imprimés sous le QR depuis la page « Autre vérification ».
        </p>
      </PublicShell>
    );
  }
  if (state.kind === "loading") {
    return (
      <PublicShell subtitle="Vérification document" banner="Vérification en cours…" tone="pending">
        <p className="text-center font-mono text-sm font-bold text-gisNavy">{query.ref}</p>
      </PublicShell>
    );
  }
  if (state.kind === "error") {
    return (
      <PublicShell subtitle="Vérification document" banner="Vérification impossible" tone="warn">
        <div className="space-y-3 text-center">
          <p className="font-mono text-sm font-bold text-gisNavy">{query.ref}</p>
          <p className="text-xs text-slate-600">{state.message} Le document ne peut pas être considéré comme authentique tant que la vérification n'a pas abouti.</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="rounded-lg bg-gisNavy px-4 py-2 text-xs font-semibold text-white">
            Réessayer
          </button>
        </div>
      </PublicShell>
    );
  }

  const { result } = state;
  const [banner, tone] = BANNERS[result.status];
  const d = result.document;
  return (
    <PublicShell subtitle="Vérification document" banner={banner} tone={tone} company={result.company}>
      {!d ? (
        <div className="space-y-3 text-center">
          <div className="font-mono text-lg font-bold text-gisRed">{query.ref}</div>
          <p className="text-xs leading-relaxed text-slate-600">
            {result.status === "CODE_INVALIDE"
              ? "Le code ne correspond pas à ce document : il a pu être falsifié ou mal recopié. Vérifiez la saisie, puis contactez la Direction générale."
              : "Aucun document de General Investment Services ne porte cette référence. Contactez la Direction générale."}
          </p>
        </div>
      ) : (
        <div className="space-y-3 text-xs">
          <div className="text-center">
            <div className="text-[10px] font-bold uppercase tracking-widest text-gisRed">{DOC_LABELS[d.type_doc] ?? d.type_doc}</div>
            <div className="font-mono text-base font-bold text-gisNavy">{d.reference}</div>
          </div>
          <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50 px-3">
            <Row label="Client / établissement" value={d.client_nom} />
            {d.site_adresse ? <Row label="Site" value={d.site_adresse} /> : null}
            <Row label={d.type_doc === "ORDRE_MISSION" ? "Début de mission" : "Date d'intervention"} value={formatDateFR(d.date_intervention)} />
            {d.date_fin ? <Row label="Fin de mission" value={formatDateFR(d.date_fin)} /> : null}
            {d.prochain_controle ? <Row label="Prochain contrôle" value={formatDateFR(d.prochain_controle)} /> : null}
            <Row label="Émis le" value={formatDateTimeFR(d.emis_le)} />
          </dl>
          <p className="text-center text-[10px] text-slate-400">Contrôlé le {formatDateTimeFR(result.checked_at)}</p>
        </div>
      )}
    </PublicShell>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 py-2">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-semibold text-slate-800">{value}</dd>
    </div>
  );
}
