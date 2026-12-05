import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { DOC_REF_RE, badgeVerifyPath, isValidMatricule, normalizeShortCode } from "../lib/urls.ts";
import { PublicShell } from "./PublicShell.tsx";

/** Saisie manuelle : matricule d'un badge, ou référence + code court d'un document. */
export default function VerifyHome() {
  const navigate = useNavigate();
  const [matricule, setMatricule] = useState("");
  const [ref, setRef] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  function checkBadge(e: FormEvent) {
    e.preventDefault();
    if (!isValidMatricule(matricule)) return setError("Matricule invalide (lettres, chiffres et tirets).");
    navigate(badgeVerifyPath(matricule));
  }

  function checkDocument(e: FormEvent) {
    e.preventDefault();
    const r = ref.trim().toUpperCase();
    const c = normalizeShortCode(code);
    if (!DOC_REF_RE.test(r)) return setError("Référence invalide (ex. GIS-3D-2026-001).");
    if (c.length !== 12) return setError("Le code d'authenticité comporte 12 caractères (ex. ABCD-EF01-2345).");
    navigate(`/verifier/document?${new URLSearchParams({ ref: r, code: c })}`);
  }

  const input = "w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-gisNavy focus:outline-none";
  return (
    <PublicShell subtitle="Portail de vérification" banner="Vérifier un badge ou un document" tone="pending">
      <div className="space-y-6">
        {error ? (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            {error}
          </p>
        ) : null}
        <form onSubmit={checkBadge} className="space-y-2">
          <label htmlFor="v-mat" className="block text-xs font-bold text-gisNavy">
            Carte de service — matricule
          </label>
          <div className="flex gap-2">
            <input id="v-mat" className={input} placeholder="GIS-2026-001" value={matricule} onChange={(e) => setMatricule(e.target.value)} autoComplete="off" />
            <button type="submit" className="rounded-lg bg-gisNavy px-4 py-2 text-xs font-semibold text-white">
              Vérifier
            </button>
          </div>
        </form>
        <form onSubmit={checkDocument} className="space-y-2 border-t border-slate-200 pt-5">
          <div className="text-xs font-bold text-gisNavy">Certificat, macaron, ordre de mission ou bon d'intervention</div>
          <label htmlFor="v-ref" className="block text-[11px] text-slate-600">
            Référence
          </label>
          <input id="v-ref" className={input} placeholder="GIS-3D-2026-001" value={ref} onChange={(e) => setRef(e.target.value)} autoComplete="off" />
          <label htmlFor="v-code" className="block text-[11px] text-slate-600">
            Code d'authenticité (sous le QR)
          </label>
          <input id="v-code" className={input} placeholder="ABCD-EF01-2345" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" />
          <button type="submit" className="w-full rounded-lg bg-gisRed px-4 py-2 text-xs font-semibold text-white">
            Vérifier le document
          </button>
        </form>
      </div>
    </PublicShell>
  );
}
