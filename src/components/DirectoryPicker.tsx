import { useEffect, useState } from "react";
import { studio } from "../lib/api.ts";
import { describeError } from "../lib/hooks.ts";
import type { DirectoryPerson } from "../lib/types.ts";
import { Button, Modal, Notice, Spinner, useDebounced } from "./ui.tsx";

type Answer = { key: string; people: DirectoryPerson[] } | { key: string; error: string };

/**
 * Choix d'une personne inscrite dans GIS Connect pour créer son badge.
 * Les personnes déjà badgées sont affichées grisées, avec leur matricule, et ne sont pas sélectionnables.
 * La saisie manuelle reste accessible à tout moment, notamment si Connect ne répond pas.
 */
export function DirectoryPicker({ onPick, onManual, onClose }: { onPick: (p: DirectoryPerson) => void; onManual: () => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const search = useDebounced(query.trim(), 300);
  const [attempt, setAttempt] = useState(0);
  const requestKey = `${search}#${attempt}`;
  // La réponse est rattachée à sa requête : une réponse tardive d'une ancienne recherche est ignorée.
  const [answer, setAnswer] = useState<Answer | null>(null);
  const current = answer?.key === requestKey ? answer : null;

  useEffect(() => {
    let live = true;
    studio
      .directoryList(search || undefined)
      .then((r) => live && setAnswer({ key: requestKey, people: r.people }))
      .catch((err) => live && setAnswer({ key: requestKey, error: describeError(err) }));
    return () => {
      live = false;
    };
  }, [search, requestKey]);

  const manualButton = (
    <Button variant="outline" onClick={onManual}>
      Saisie manuelle (agent sans compte GIS Connect)
    </Button>
  );

  return (
    <Modal wide title="Choisir dans GIS Connect" onClose={onClose} footer={manualButton}>
      <p className="text-slate-600">
        Le nom, la fonction et l'e-mail de la personne choisie sont copiés une seule fois dans la fiche, puis restent modifiables. Ils ne sont pas synchronisés ensuite avec GIS Connect.
      </p>
      <input
        type="search"
        aria-label="Rechercher dans GIS Connect"
        placeholder="Rechercher par nom ou e-mail…"
        value={query}
        maxLength={100}
        onChange={(e) => setQuery(e.target.value)}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-gisNavy focus:outline-none"
      />

      {!current ? (
        <div className="py-8 text-center text-slate-400" aria-live="polite">
          <Spinner /> <span className="ml-1">Chargement de l'annuaire…</span>
        </div>
      ) : "error" in current ? (
        <div className="space-y-3">
          <Notice tone="error">{current.error}</Notice>
          <p className="text-slate-600">Vous pouvez réessayer, ou créer la fiche en saisie manuelle.</p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setAttempt((n) => n + 1)}>
              Réessayer
            </Button>
            <Button onClick={onManual}>Passer en saisie manuelle</Button>
          </div>
        </div>
      ) : current.people.length === 0 ? (
        <p className="py-8 text-center text-slate-500">
          {search ? `Aucune personne ne correspond à « ${search} » dans GIS Connect.` : "Aucune personne active dans GIS Connect."} Utilisez la saisie manuelle pour un agent sans compte.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200" aria-label="Personnes inscrites dans GIS Connect">
          {current.people.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                disabled={p.already_badged}
                onClick={() => onPick(p)}
                className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-60"
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-slate-800">{p.full_name || "(nom non renseigné)"}</span>
                  <span className="block truncate text-[11px] text-slate-500">
                    {[p.job_title, p.email].filter(Boolean).join(" · ") || "Fonction et e-mail non renseignés"}
                  </span>
                </span>
                {p.already_badged ? (
                  <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    Déjà badgé · <span className="font-mono">{p.matricule}</span>
                  </span>
                ) : (
                  <span className="shrink-0 text-[11px] font-semibold text-gisNavy">Choisir</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {current && "people" in current && current.people.length >= 200 ? (
        <p className="text-[11px] text-slate-500">Seules les 200 premières personnes sont affichées : affinez la recherche.</p>
      ) : null}
    </Modal>
  );
}

/** Premier choix à la création : depuis GIS Connect ou en saisie manuelle. */
export function NewAgentChoice({ onConnect, onManual, onClose }: { onConnect: () => void; onManual: () => void; onClose: () => void }) {
  const option = "w-full rounded-xl border border-slate-200 p-4 text-left hover:border-gisNavy hover:bg-slate-50";
  return (
    <Modal title="Nouvel agent" onClose={onClose}>
      <button type="button" className={option} onClick={onConnect}>
        <span className="block text-sm font-bold text-gisNavy">Choisir dans GIS Connect</span>
        <span className="mt-1 block text-slate-600">Reprend le nom, la fonction et l'e-mail d'une personne inscrite. Vous complétez ensuite le reste.</span>
      </button>
      <button type="button" className={option} onClick={onManual}>
        <span className="block text-sm font-bold text-gisNavy">Saisie manuelle (agent sans compte GIS Connect)</span>
        <span className="mt-1 block text-slate-600">Pour les agents de terrain qui n'ont pas de compte.</span>
      </button>
    </Modal>
  );
}
