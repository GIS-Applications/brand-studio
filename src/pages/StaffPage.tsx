import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { DirectoryPicker, NewAgentChoice } from "../components/DirectoryPicker.tsx";
import { Button, Card, Modal, Notice, SelectField, Spinner, StatusPill, TextAreaField, TextField } from "../components/ui.tsx";
import { studio } from "../lib/api.ts";
import { SHEET_CAPACITY } from "../lib/export.ts";
import { addDays, initials, todayKinshasa } from "../lib/format.ts";
import { useBusy, useStaffList } from "../lib/hooks.ts";
import { ACCEPT_ATTR, prepareImage } from "../lib/image.ts";
import { type ConnectPrefill, prefillFromConnect, staffWithMatricule } from "../lib/staffForm.ts";
import type { Staff, StaffStatus } from "../lib/types.ts";
import { badgeVerifyPath, isValidEmail, isValidMatricule, normalizeMatricule, safeImageSrc } from "../lib/urls.ts";
import { useSession } from "../session/SessionProvider.tsx";
import type { BadgeTheme } from "../templates/Badge.tsx";
import { DEPARTEMENTS } from "../templates/brand.ts";
import { downloadStaffSheet } from "../templates/printJobs.tsx";

export default function StaffPage() {
  const { isDirection, brand } = useSession();
  const { staff, loading, error, upsert } = useStaffList();
  const { busy, run } = useBusy();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sheetTheme, setSheetTheme] = useState<BadgeTheme>("navy");
  const [progress, setProgress] = useState<string | null>(null);
  // Fiche ouverte : agent existant, ou création (préremplie ou non depuis GIS Connect).
  const [editing, setEditing] = useState<Staff | { prefill: ConnectPrefill | null } | null>(null);
  // Étape avant la création : choix de la source, puis annuaire GIS Connect.
  const [creating, setCreating] = useState<"choose" | "connect" | null>(null);
  const [statusFor, setStatusFor] = useState<Staff | null>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return staff.filter((s) => !q || [s.nom_complet, s.matricule, s.poste, s.departement].some((v) => v.toLowerCase().includes(q)));
  }, [staff, query]);

  function toggle(s: Staff, on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (!on) next.delete(s.id);
      else if (next.size < SHEET_CAPACITY) next.add(s.id);
      return next;
    });
  }

  async function printSheet() {
    const agents = staff.filter((s) => selected.has(s.id));
    await run(
      "sheet",
      async () => {
        await downloadStaffSheet(agents, sheetTheme, brand, (done, total) => setProgress(`${done}/${total}`));
      },
      `Planche A4 de ${agents.length} badge(s) téléchargée (recto + verso miroir).`,
    );
    setProgress(null);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Card
        title="Base du personnel & impression par lot"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              aria-label="Rechercher un agent"
              placeholder="Nom, matricule, poste…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-52 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <Button onClick={() => setCreating("choose")}>+ Nouvel agent</Button>
          </div>
        }
      >
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="max-w-md text-xs text-slate-600">
            Cochez jusqu'à {SHEET_CAPACITY} agents <strong>actifs</strong> pour une planche A4 : cartes CR80 au format réel, traits de coupe, verso en miroir pour l'impression recto-verso.
          </p>
          <div className="flex items-end gap-2">
            <SelectField label="Thème" value={sheetTheme} onChange={(e) => setSheetTheme(e.target.value as BadgeTheme)}>
              <option value="classic">Classique blanc</option>
              <option value="navy">Corporate marine</option>
              <option value="prestige">Prestige bicolore</option>
            </SelectField>
            <Button variant="danger" busy={busy === "sheet"} disabled={selected.size === 0} onClick={() => void printSheet()}>
              Planche A4 ({progress ?? `${selected.size}/${SHEET_CAPACITY}`})
            </Button>
          </div>
        </div>

        {error ? <Notice tone="error">{error}</Notice> : null}
        {loading ? (
          <div className="py-8 text-center text-xs text-slate-400">
            <Spinner />
          </div>
        ) : rows.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">{staff.length ? "Aucun agent ne correspond à la recherche." : "Aucun agent enregistré."}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="w-8 px-3 py-2.5">
                    <span className="sr-only">Sélection</span>
                  </th>
                  <th className="px-3 py-2.5">Agent</th>
                  <th className="px-3 py-2.5">Matricule</th>
                  <th className="px-3 py-2.5">Fonction / dépt</th>
                  <th className="px-3 py-2.5">Statut</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((s) => {
                  const photo = safeImageSrc(s.photo_url);
                  const active = s.statut_effectif === "ACTIF";
                  return (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          aria-label={`Sélectionner ${s.nom_complet}`}
                          className="accent-gisNavy"
                          disabled={!active || (!selected.has(s.id) && selected.size >= SHEET_CAPACITY)}
                          checked={selected.has(s.id)}
                          onChange={(e) => toggle(s, e.target.checked)}
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          {photo ? (
                            <img src={photo} alt="" className="h-8 w-8 rounded-full border border-slate-200 object-cover" />
                          ) : (
                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gisNavy/10 text-[11px] font-bold text-gisNavy">{initials(s.nom_complet)}</div>
                          )}
                          <div>
                            <div className="font-semibold text-slate-800">
                              {s.nom_complet}
                              {s.connect_user_id ? <ConnectPill /> : null}
                            </div>
                            <div className="text-[10px] text-slate-500">{s.telephone ?? ""}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono font-bold text-gisNavy">{s.matricule}</td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-800">{s.poste}</div>
                        <div className="text-[10px] text-slate-500">{s.departement}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusPill status={s.statut_effectif} />
                      </td>
                      <td className="space-x-1.5 whitespace-nowrap px-3 py-2.5 text-right">
                        <Link to={`/badge?matricule=${encodeURIComponent(s.matricule)}`} className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-gisNavy hover:bg-slate-100">
                          Badge
                        </Link>
                        <button type="button" onClick={() => setEditing(s)} className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
                          Fiche
                        </button>
                        <a href={badgeVerifyPath(s.matricule)} target="_blank" rel="noopener" className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
                          QR
                        </a>
                        {isDirection ? (
                          <button type="button" onClick={() => setStatusFor(s)} className={`rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold hover:bg-slate-100 ${s.statut === "ACTIF" ? "text-gisRed" : "text-emerald-700"}`}>
                            Statut
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!isDirection ? <p className="mt-3 text-[11px] text-slate-500">Seule la Direction générale peut suspendre ou réactiver un badge.</p> : null}
      </Card>

      {creating === "choose" ? (
        <NewAgentChoice
          onConnect={() => setCreating("connect")}
          onManual={() => {
            setCreating(null);
            setEditing({ prefill: null });
          }}
          onClose={() => setCreating(null)}
        />
      ) : null}
      {creating === "connect" ? (
        <DirectoryPicker
          onPick={(person) => {
            setCreating(null);
            setEditing({ prefill: prefillFromConnect(person) });
          }}
          onManual={() => {
            setCreating(null);
            setEditing({ prefill: null });
          }}
          onClose={() => setCreating(null)}
        />
      ) : null}
      {editing ? (
        <StaffForm
          agent={"prefill" in editing ? null : editing}
          prefill={"prefill" in editing ? editing.prefill : null}
          staff={staff}
          onClose={() => setEditing(null)}
          onSaved={(s) => {
            upsert(s);
            setEditing(null);
          }}
        />
      ) : null}
      {statusFor ? (
        <StatusDialog
          agent={statusFor}
          onClose={() => setStatusFor(null)}
          onSaved={(s) => {
            upsert(s);
            setStatusFor(null);
            if (s.statut_effectif !== "ACTIF") setSelected((prev) => new Set([...prev].filter((id) => id !== s.id)));
          }}
        />
      ) : null}
    </div>
  );
}

function ConnectPill() {
  return (
    <span title="Lié à GIS Connect" className="ml-1.5 rounded-full bg-gisNavy/10 px-1.5 py-0.5 align-middle text-[9px] font-semibold uppercase tracking-wide text-gisNavy">
      GIS Connect
    </span>
  );
}

function StaffForm({
  agent,
  prefill,
  staff,
  onClose,
  onSaved,
}: {
  agent: Staff | null;
  prefill: ConnectPrefill | null;
  staff: Staff[];
  onClose: () => void;
  onSaved: (s: Staff) => void;
}) {
  const { busy, run } = useBusy();
  const file = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    matricule: agent?.matricule ?? "",
    nom_complet: agent?.nom_complet ?? prefill?.nom_complet ?? "",
    poste: agent?.poste ?? prefill?.poste ?? "",
    departement: agent?.departement ?? DEPARTEMENTS[0],
    telephone: agent?.telephone ?? "",
    email: agent?.email ?? prefill?.email ?? "",
    date_expiration: agent?.date_expiration ?? addDays(todayKinshasa(), 365),
  });
  const [photo, setPhoto] = useState<{ src: string | null; changed: boolean }>({ src: safeImageSrc(agent?.photo_url) ?? null, changed: false });
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function save() {
    const matricule = normalizeMatricule(form.matricule);
    // Une création sur un matricule existant écraserait la fiche de cet agent.
    const taken = agent ? undefined : staffWithMatricule(staff, matricule);
    const problem = !isValidMatricule(matricule)
      ? "Matricule invalide (lettres, chiffres et tirets, 3 à 40 caractères)."
      : taken
        ? `Le matricule ${matricule} est déjà attribué à ${taken.nom_complet}. Ouvrez sa fiche pour la modifier.`
      : form.nom_complet.trim().length < 2 || form.poste.trim().length < 2
        ? "Nom et fonction sont obligatoires."
        : form.email && !isValidEmail(form.email)
          ? "L'e-mail n'est pas valide."
          : !form.date_expiration
            ? "La date d'expiration est obligatoire."
            : null;
    const res = await run(
      "save",
      () =>
        problem
          ? Promise.reject(new Error(problem))
          : studio.staffSave({
              ...form,
              matricule,
              telephone: form.telephone || undefined,
              email: form.email || undefined,
              photo: photo.changed ? photo.src : undefined,
              remove_photo: photo.changed && !photo.src ? true : undefined,
              connect_user_id: !agent && prefill ? prefill.connect_user_id : undefined,
            }),
      (r) => (r.created ? `Agent ${matricule} créé (statut ACTIF).` : `Agent ${matricule} mis à jour.`),
    );
    if (res) onSaved(res.staff);
  }

  return (
    <Modal
      wide
      title={agent ? `Fiche ${agent.matricule}` : "Nouvel agent"}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button busy={busy === "save"} onClick={() => void save()}>
            Enregistrer
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField label="Matricule *" value={form.matricule} disabled={Boolean(agent)} onChange={(e) => set("matricule", e.target.value.toUpperCase())} maxLength={40} placeholder="GIS-2026-001" />
        <TextField label="Valide jusqu'au *" type="date" value={form.date_expiration} onChange={(e) => set("date_expiration", e.target.value)} />
        <TextField className="sm:col-span-2" label="Nom, post-nom & prénom *" value={form.nom_complet} onChange={(e) => set("nom_complet", e.target.value)} maxLength={120} />
        <TextField label="Fonction *" value={form.poste} onChange={(e) => set("poste", e.target.value)} maxLength={120} />
        <SelectField label="Département *" value={form.departement} onChange={(e) => set("departement", e.target.value)}>
          {[...new Set([...DEPARTEMENTS, form.departement])].map((d) => (
            <option key={d}>{d}</option>
          ))}
        </SelectField>
        <TextField label="Téléphone" value={form.telephone} onChange={(e) => set("telephone", e.target.value)} maxLength={40} />
        <TextField label="E-mail" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} maxLength={160} />
      </div>
      <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
        {photo.src ? <img src={photo.src} alt="" className="h-14 w-14 rounded-lg object-cover" /> : <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-slate-200 text-[10px] text-slate-500">Photo</div>}
        <Button variant="outline" busy={busy === "photo"} onClick={() => file.current?.click()}>
          Importer une photo
        </Button>
        {photo.src ? (
          <Button variant="ghost" onClick={() => setPhoto({ src: null, changed: true })}>
            Retirer
          </Button>
        ) : null}
        <input
          ref={file}
          type="file"
          accept={ACCEPT_ATTR}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void run("photo", async () => setPhoto({ src: await prepareImage(f, { maxSize: 900, format: "image/jpeg", maxBytes: 1_100_000 }), changed: true }));
            e.target.value = "";
          }}
        />
      </div>
      {!agent && prefill ? (
        <Notice>
          <strong>Lié à GIS Connect</strong> : {prefill.connect_name}. Le nom, la fonction et l'e-mail ont été repris une seule fois et restent modifiables. Complétez le matricule, le
          département, le téléphone, la photo et la date d'expiration.
        </Notice>
      ) : null}
      {agent?.connect_user_id ? (
        <Notice>
          <strong>Lié à GIS Connect.</strong> Les informations ont été copiées à la création ; elles ne sont pas synchronisées avec GIS Connect.
        </Notice>
      ) : null}
      {!agent ? <Notice>Un nouvel agent est créé avec le statut ACTIF. Seule la Direction peut ensuite le suspendre.</Notice> : null}
    </Modal>
  );
}

function StatusDialog({ agent, onClose, onSaved }: { agent: Staff; onClose: () => void; onSaved: (s: Staff) => void }) {
  const { busy, run } = useBusy();
  const [statut, setStatut] = useState<StaffStatus>(agent.statut === "ACTIF" ? "SUSPENDU" : "ACTIF");
  const [motif, setMotif] = useState("");
  return (
    <Modal
      title={`Statut du badge ${agent.matricule}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button
            variant={statut === "ACTIF" ? "primary" : "danger"}
            busy={busy === "status"}
            disabled={statut === agent.statut}
            onClick={async () => {
              const res = await run("status", () => studio.staffSetStatus(agent.matricule, statut, motif || undefined), `Statut de ${agent.matricule} : ${statut}.`);
              if (res) onSaved(res.staff);
            }}
          >
            Appliquer
          </Button>
        </>
      }
    >
      <p>
        {agent.nom_complet} — statut actuel <StatusPill status={agent.statut} />
        {agent.statut_effectif !== agent.statut ? (
          <>
            {" "}
            (effectif <StatusPill status={agent.statut_effectif} /> : date de validité dépassée)
          </>
        ) : null}
      </p>
      <SelectField label="Nouveau statut" value={statut} onChange={(e) => setStatut(e.target.value as StaffStatus)}>
        <option value="ACTIF">ACTIF</option>
        <option value="SUSPENDU">SUSPENDU</option>
        <option value="EXPIRE">EXPIRÉ</option>
      </SelectField>
      <TextAreaField label="Motif (journal d'audit)" rows={2} maxLength={300} value={motif} onChange={(e) => setMotif(e.target.value)} />
      <Notice tone="warn">Le changement est immédiat : un scan du badge affichera ce statut.</Notice>
    </Modal>
  );
}
