import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { errorMessage, verifyBadge } from "../lib/api.ts";
import { formatDateFR, formatDateTimeFR, initials } from "../lib/format.ts";
import type { BadgeVerification } from "../lib/types.ts";
import { MATRICULE_RE, normalizeMatricule, safeImageSrc } from "../lib/urls.ts";
import { PublicShell, type BannerTone } from "./PublicShell.tsx";

type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "done"; result: BadgeVerification };
type Answer = { key: string; state: State };

const BANNERS: Record<BadgeVerification["status"], [string, BannerTone]> = {
  VALIDE: ["Agent actif — badge authentique", "ok"],
  SUSPENDU: ["Alerte : badge suspendu", "alert"],
  EXPIRE: ["Alerte : badge expiré", "alert"],
  INTROUVABLE: ["Badge inconnu / non reconnu", "alert"],
};

export default function VerifyBadgePage() {
  const params = useParams();
  const matricule = normalizeMatricule(params.matricule ?? "");
  const invalid = !MATRICULE_RE.test(matricule);
  const [attempt, setAttempt] = useState(0);
  const requestKey = `${matricule}#${attempt}`;
  // La réponse est rattachée à la requête : tant qu'elle ne correspond pas, on affiche « en cours ».
  const [answer, setAnswer] = useState<Answer | null>(null);
  const state: State = answer?.key === requestKey ? answer.state : { kind: "loading" };

  useEffect(() => {
    if (invalid) return;
    const ctrl = new AbortController();
    verifyBadge(matricule, ctrl.signal)
      .then((result) => setAnswer({ key: requestKey, state: { kind: "done", result } }))
      .catch((err) => {
        if ((err as Error).name !== "AbortError") setAnswer({ key: requestKey, state: { kind: "error", message: errorMessage(err) } });
      });
    return () => ctrl.abort();
  }, [matricule, invalid, requestKey]);

  if (invalid) {
    return (
      <PublicShell subtitle="Vérification badge" banner="Matricule invalide" tone="warn">
        <p className="text-center text-xs text-slate-600">Le code scanné ne correspond pas au format d'un matricule GIS. Le badge n'est pas authentique ou est endommagé.</p>
      </PublicShell>
    );
  }
  if (state.kind === "loading") {
    return (
      <PublicShell subtitle="Vérification badge" banner="Vérification en cours…" tone="pending">
        <p className="text-center font-mono text-sm font-bold text-gisNavy">{matricule}</p>
      </PublicShell>
    );
  }
  if (state.kind === "error") {
    // Jamais de résultat positif sans réponse du serveur.
    return (
      <PublicShell subtitle="Vérification badge" banner="Vérification impossible" tone="warn">
        <div className="space-y-3 text-center">
          <p className="font-mono text-sm font-bold text-gisNavy">{matricule}</p>
          <p className="text-xs text-slate-600">{state.message} Le badge ne peut pas être considéré comme valide tant que la vérification n'a pas abouti.</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="rounded-lg bg-gisNavy px-4 py-2 text-xs font-semibold text-white">
            Réessayer
          </button>
        </div>
      </PublicShell>
    );
  }

  const { result } = state;
  const [banner, tone] = BANNERS[result.status];
  const agent = result.agent;
  const ok = result.status === "VALIDE";
  return (
    <PublicShell subtitle="Vérification badge" banner={banner} tone={tone} company={result.company}>
      {!agent ? (
        <div className="space-y-3 text-center">
          <div className="font-mono text-lg font-bold text-gisRed">{matricule}</div>
          <p className="text-xs leading-relaxed text-slate-600">
            Ce matricule ne correspond à aucun agent de <strong>General Investment Services</strong>. Contactez immédiatement la Direction générale.
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center space-y-3 text-center">
          <div className={`flex h-24 w-24 items-center justify-center overflow-hidden rounded-xl border-[3px] bg-slate-100 ${ok ? "border-emerald-600" : "border-gisRed"}`}>
            {safeImageSrc(agent.photo_url) ? (
              <img src={safeImageSrc(agent.photo_url)} alt={`Photo de ${agent.nom_complet}`} className="h-full w-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <span className="font-display text-2xl font-extrabold text-gisNavy">{initials(agent.nom_complet)}</span>
            )}
          </div>
          <div>
            <div className="font-display text-lg font-extrabold text-gisNavy">{agent.nom_complet}</div>
            <div className="text-xs font-bold text-gisRed">{agent.poste}</div>
            <div className="mt-0.5 text-xs text-slate-500">{agent.departement}</div>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
            <div>
              <div className="text-[10px] uppercase text-slate-500">Matricule</div>
              <div className="font-mono font-bold text-gisNavy">{agent.matricule}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-500">Validité</div>
              <div className={`font-bold ${result.status === "EXPIRE" ? "text-gisRed" : "text-slate-800"}`}>{formatDateFR(agent.date_expiration)}</div>
            </div>
          </div>
          <p className="text-[10px] text-slate-400">Contrôlé le {formatDateTimeFR(result.checked_at)}</p>
        </div>
      )}
    </PublicShell>
  );
}
