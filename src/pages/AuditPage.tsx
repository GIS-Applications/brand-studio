import { useEffect, useState } from "react";
import { Card, Notice, Spinner, StatusPill } from "../components/ui.tsx";
import { studio } from "../lib/api.ts";
import { formatDateTimeFR } from "../lib/format.ts";
import { describeError } from "../lib/hooks.ts";
import type { AuditResponse } from "../lib/types.ts";

const ACTIONS: Record<string, string> = {
  "staff.set_status": "Statut de badge modifié",
  "settings.update": "Paramètres modifiés",
  "document.cancel": "Document annulé",
};

function detailText(details: Record<string, unknown>): string {
  return Object.entries(details)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${k} : ${Array.isArray(v) ? v.join(", ") : String(v)}`)
    .join(" · ");
}

export default function AuditPage() {
  const [data, setData] = useState<AuditResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    studio
      .auditList()
      .then(setData)
      .catch((err) => setError(describeError(err)));
  }, []);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) {
    return (
      <div className="py-10 text-center text-xs text-slate-400">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-1 gap-5 lg:grid-cols-2">
      <Card title="Actions sensibles (100 dernières)">
        {data.actions.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">Aucune action enregistrée.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-xs">
            {data.actions.map((a, i) => (
              <li key={i} className="py-2.5">
                <div className="flex justify-between gap-3">
                  <span className="font-semibold text-slate-800">
                    {ACTIONS[a.action] ?? a.action} {a.target ? <span className="font-mono text-gisNavy">{a.target}</span> : null}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-slate-400">{formatDateTimeFR(a.created_at)}</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  {a.actor_name ? `par ${a.actor_name}` : ""} {detailText(a.details) ? `— ${detailText(a.details)}` : ""}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Vérifications publiques (90 jours, IP pseudonymisée)">
        {data.verifications.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">Aucune vérification enregistrée.</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-2">Type</th>
                <th className="py-2">Objet</th>
                <th className="py-2">Résultat</th>
                <th className="py-2 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.verifications.map((v, i) => (
                <tr key={i}>
                  <td className="py-2">{v.kind === "BADGE" ? "Badge" : "Document"}</td>
                  <td className="py-2 font-mono text-gisNavy">{v.subject}</td>
                  <td className="py-2">
                    <StatusPill status={v.resultat} />
                  </td>
                  <td className="py-2 text-right font-mono text-[10px] text-slate-400">{formatDateTimeFR(v.checked_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
