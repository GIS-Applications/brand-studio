import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { telHref } from "../lib/urls.ts";
import type { Company } from "../lib/types.ts";
import { GisLogo } from "../templates/BrandMarks.tsx";

export type BannerTone = "pending" | "ok" | "alert" | "warn";

const TONES: Record<BannerTone, string> = {
  pending: "bg-slate-200 text-slate-700",
  ok: "bg-emerald-600 text-white",
  alert: "bg-gisRed text-white",
  warn: "bg-amber-100 text-amber-900",
};

/** Cadre commun des pages de contrôle (mobile d'abord). */
export function PublicShell({
  subtitle,
  banner,
  tone,
  company,
  children,
}: {
  subtitle: string;
  banner: string;
  tone: BannerTone;
  company?: Company | null;
  children: ReactNode;
}) {
  const tel = telHref(company?.telephones);
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between bg-gisNavy px-6 py-5 text-white">
          <div className="w-32 rounded-lg bg-white px-3 py-1.5">
            <GisLogo />
          </div>
          <div className="text-right">
            <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-300">Contrôle officiel</div>
            <div className="text-xs font-bold">{subtitle}</div>
          </div>
        </div>
        <div role="status" aria-live="polite" className={`px-6 py-3.5 text-center text-sm font-bold uppercase tracking-wide ${TONES[tone]}`}>
          {banner}
        </div>
        <div className="p-6">{children}</div>
        <div className="space-y-2 border-t border-slate-200 bg-slate-50 px-6 py-4 text-center">
          {company ? (
            <p className="text-[11px] text-slate-500">
              RCCM {company.rccm} | ID. NAT. {company.id_nat} | IMPÔT {company.nif}
            </p>
          ) : null}
          <div className="flex items-center justify-center gap-2 pt-1">
            {tel ? (
              <a href={tel} className="inline-flex items-center gap-1.5 rounded-lg bg-gisNavy px-3.5 py-2 text-xs font-semibold text-white hover:bg-gisNavyDark">
                Appeler la Direction GIS
              </a>
            ) : null}
            <Link to="/verifier" className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              Autre vérification
            </Link>
          </div>
        </div>
      </div>
      <p className="mt-4 max-w-md text-center text-[11px] text-slate-500">
        Résultat obtenu en direct auprès du serveur de General Investment Services. En cas de doute, appelez la Direction.
      </p>
    </div>
  );
}
