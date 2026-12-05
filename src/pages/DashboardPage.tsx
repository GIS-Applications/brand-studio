import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Card, Notice, Spinner } from "../components/ui.tsx";
import { studio } from "../lib/api.ts";
import { formatDateTimeFR } from "../lib/format.ts";
import { describeError } from "../lib/hooks.ts";
import type { DashboardResponse } from "../lib/types.ts";
import { useSession } from "../session/SessionProvider.tsx";
import { LEGAL } from "../templates/brand.ts";

export default function DashboardPage() {
  const { brand, isDirection, user } = useSession();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    studio
      .dashboard()
      .then(setData)
      .catch((err) => setError(describeError(err)));
  }, []);

  const kpis = [
    { label: "Agents actifs", value: data?.kpi.staffActive, hint: "Vérifiables par QR", tone: "text-gisNavy" },
    { label: "Certificats & macarons", value: data?.kpi.certs, hint: "Registre séquentiel", tone: "text-gisNavy" },
    { label: "Ordres de mission", value: data?.kpi.missions, hint: "Déploiements terrain", tone: "text-gisNavy" },
    { label: "Fiches signées", value: data?.kpi.interventions, hint: "Validation tactile client", tone: "text-gisRed" },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 md:flex-row md:items-center">
        <div className="space-y-1">
          <div className="text-xs font-bold uppercase tracking-widest text-gisRed">General Investment Services — Kinshasa</div>
          <h2 className="font-display text-xl font-bold text-gisNavy">Bonjour {user?.name}</h2>
          <p className="text-sm text-slate-600">{LEGAL.slogan}.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/badge" className="rounded-lg bg-gisNavy px-4 py-2 text-xs font-semibold text-white hover:bg-gisNavyDark">
            Nouveau badge
          </Link>
          <Link to="/certificat" className="rounded-lg bg-gisRed px-4 py-2 text-xs font-semibold text-white hover:bg-gisRedDark">
            Certificat 3D
          </Link>
          <Link to="/intervention" className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            Fiche terrain
          </Link>
        </div>
      </section>

      {error ? <Notice tone="error">{error}</Notice> : null}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">{k.label}</div>
            <div className={`mt-1 font-display text-2xl font-extrabold ${k.tone}`}>{k.value ?? (error ? "—" : <Spinner />)}</div>
            <div className="mt-1 text-[11px] text-slate-500">{k.hint}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          title="Dernières émissions & actions"
          actions={
            <Link to="/registre" className="text-xs font-semibold text-gisNavy hover:underline">
              Registre complet
            </Link>
          }
        >
          {!data ? (
            error ? null : (
              <div className="py-6 text-center text-xs text-slate-400">
                <Spinner />
              </div>
            )
          ) : data.activity.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">Aucune émission pour l'instant. Créez un badge, un certificat ou un ordre de mission.</div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.activity.map((a, i) => (
                <li key={`${a.at}-${i}`} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-800">{a.title}</div>
                    <div className="truncate text-[11px] text-slate-500">{a.meta}</div>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-slate-400">{formatDateTimeFR(a.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Fiche légale">
          <dl className="space-y-2.5 text-xs">
            {[
              ["RCCM", brand.company.rccm],
              ["ID. NAT.", brand.company.id_nat],
              ["IMPÔT (NIF)", brand.company.nif],
              ["Téléphones", brand.company.telephones],
              ["Siège", brand.company.adresse],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b border-slate-100 py-1.5 last:border-0">
                <dt className="text-slate-500">{k}</dt>
                <dd className="text-right font-semibold text-slate-800">{v}</dd>
              </div>
            ))}
          </dl>
          {isDirection ? (
            <Link to="/parametres" className="mt-4 block rounded-lg border border-slate-200 py-2 text-center text-xs font-semibold text-gisNavy hover:bg-slate-50">
              Coordonnées, cachet & signature
            </Link>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
