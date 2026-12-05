import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { CardStage } from "../components/CardStage.tsx";
import { Button, Card, Notice, SelectField, StatusPill, TextField, useDebounced } from "../components/ui.tsx";
import { studio } from "../lib/api.ts";
import { downloadPdf, downloadPng, rasterize } from "../lib/export.ts";
import { addDays, safeFilename, todayKinshasa } from "../lib/format.ts";
import { useBusy, useStaffList } from "../lib/hooks.ts";
import { ACCEPT_ATTR, fetchImageAsDataUrl, prepareImage } from "../lib/image.ts";
import { useQrCode } from "../lib/qr.ts";
import type { Staff } from "../lib/types.ts";
import { badgeVerifyUrl, isValidEmail, isValidMatricule, normalizeMatricule } from "../lib/urls.ts";
import { useSession } from "../session/SessionProvider.tsx";
import { BadgeBack, BadgeFront, type BadgeTheme, type Orientation, type PhotoCrop } from "../templates/Badge.tsx";
import { badgeFormat, DEPARTEMENTS } from "../templates/brand.ts";

interface Form {
  matricule: string;
  nom_complet: string;
  poste: string;
  departement: string;
  telephone: string;
  email: string;
  date_expiration: string;
}

const EMPTY: Form = {
  matricule: "",
  nom_complet: "",
  poste: "",
  departement: DEPARTEMENTS[0],
  telephone: "",
  email: "",
  date_expiration: addDays(todayKinshasa(), 365),
};

const NO_PHOTO: PhotoCrop = { src: null, zoom: 100, x: 0, y: 0 };

function formFromStaff(s: Staff): Form {
  return {
    matricule: s.matricule,
    nom_complet: s.nom_complet,
    poste: s.poste,
    departement: s.departement,
    telephone: s.telephone ?? "",
    email: s.email ?? "",
    date_expiration: s.date_expiration,
  };
}

export default function BadgePage() {
  const { brand } = useSession();
  const { staff, loading: staffLoading, upsert } = useStaffList();
  const { busy, run } = useBusy();
  const [search, setSearch] = useSearchParams();
  const [form, setForm] = useState<Form>(EMPTY);
  const [photo, setPhoto] = useState<PhotoCrop>(NO_PHOTO);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [orientation, setOrientation] = useState<Orientation>("vertical");
  const [theme, setTheme] = useState<BadgeTheme>("classic");
  const [flipped, setFlipped] = useState(false);
  const [guides, setGuides] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const matricule = normalizeMatricule(form.matricule);
  const registered = staff.find((s) => s.matricule === matricule) ?? null;
  const dirty = registered
    ? photoChanged || (Object.keys(EMPTY) as (keyof Form)[]).some((k) => (k === "matricule" ? false : (registered[k] ?? "") !== form[k]))
    : true;
  const qrText = useDebounced(isValidMatricule(matricule) ? badgeVerifyUrl(matricule) : null);
  const qr = useQrCode(qrText);

  const applyAgent = useCallback((s: Staff, src: string | null) => {
    setForm(formFromStaff(s));
    setPhoto({ ...NO_PHOTO, src });
    setPhotoChanged(false);
  }, []);

  async function loadAgent(s: Staff) {
    applyAgent(s, await fetchImageAsDataUrl(s.photo_url));
  }

  // ?matricule=… depuis la base agents
  const wanted = search.get("matricule");
  useEffect(() => {
    if (!wanted || staffLoading) return;
    const s = staff.find((x) => x.matricule === normalizeMatricule(wanted));
    setSearch({}, { replace: true });
    if (s) void fetchImageAsDataUrl(s.photo_url).then((src) => applyAgent(s, src));
  }, [wanted, staff, staffLoading, setSearch, applyAgent]);

  const data = useMemo(
    () => ({ ...form, matricule: matricule || "GIS-XXXX-000", nom_complet: form.nom_complet || "NOM DE L'AGENT", poste: form.poste || "Fonction", statut: registered?.statut_effectif ?? ("ACTIF" as const) }),
    [form, matricule, registered],
  );
  const fmt = badgeFormat(orientation);

  function set<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    await run("photo", async () => {
      const src = await prepareImage(file, { maxSize: 900, format: "image/jpeg", maxBytes: 1_100_000 });
      setPhoto({ src, zoom: 100, x: 0, y: 0 });
      setPhotoChanged(true);
    });
    if (fileInput.current) fileInput.current.value = "";
  }

  // Recadrage : déplacement converti dans l'unité du gabarit (indépendant du zoom d'aperçu).
  function onPhotoPointerDown(e: ReactPointerEvent<HTMLElement>) {
    e.preventDefault();
    const el = e.currentTarget;
    const scale = el.getBoundingClientRect().width / el.offsetWidth || 1;
    const start = { x: e.clientX, y: e.clientY, ox: photo.x, oy: photo.y };
    const move = (ev: PointerEvent) =>
      setPhoto((p) => ({ ...p, x: Math.round(start.ox + (ev.clientX - start.x) / scale), y: Math.round(start.oy + (ev.clientY - start.y) / scale) }));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  async function save() {
    if (!isValidMatricule(matricule)) return run("save", () => Promise.reject(new Error("Matricule invalide (lettres, chiffres et tirets, 3 à 40 caractères).")));
    if (form.email && !isValidEmail(form.email)) return run("save", () => Promise.reject(new Error("L'e-mail n'est pas valide.")));
    const res = await run(
      "save",
      () =>
        studio.staffSave({
          ...form,
          matricule,
          telephone: form.telephone || undefined,
          email: form.email || undefined,
          photo: photoChanged ? photo.src : undefined,
          remove_photo: photoChanged && !photo.src ? true : undefined,
        }),
      (r) => (r.created ? `Agent ${matricule} créé (statut ACTIF).` : `Agent ${matricule} mis à jour.`),
    );
    if (res) {
      upsert(res.staff);
      setPhotoChanged(false);
    }
  }

  const props = { data, theme, orientation, photo, qr, brand };
  const name = safeFilename(`GIS-Badge-${matricule || "agent"}`);

  async function exportPng() {
    await run("png", async () => {
      const canvas = await rasterize(flipped ? <BadgeBack {...props} /> : <BadgeFront {...props} />, fmt);
      await downloadPng(canvas, `${name}-${flipped ? "verso" : "recto"}-300dpi.png`);
    }, "PNG 300 DPI téléchargé.");
  }

  async function exportPdf() {
    await run("pdf", async () => {
      const front = await rasterize(<BadgeFront {...props} />, fmt);
      const back = await rasterize(<BadgeBack {...props} />, fmt);
      await downloadPdf(
        [
          { canvas: front, widthMm: fmt.widthMm, heightMm: fmt.heightMm },
          { canvas: back, widthMm: fmt.widthMm, heightMm: fmt.heightMm },
        ],
        `${name}-CR80.pdf`,
      );
    }, `PDF CR80 (${fmt.widthMm} × ${fmt.heightMm} mm) téléchargé.`);
  }

  const printBlocked = !registered ? "Enregistrez l'agent dans la base avant l'impression : le QR d'un badge non enregistré affiche « Badge inconnu »." : dirty ? "Modifications non enregistrées : enregistrez avant d'imprimer pour que le badge corresponde à la vérification en ligne." : null;

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 lg:grid-cols-12">
      <Card className="h-fit space-y-4 lg:col-span-5" title="Badge PVC CR80 (85,6 × 54 mm)">
        <div className="space-y-4">
          <SelectField
            label="Charger un agent de la base"
            value={registered?.id ?? ""}
            onChange={(e) => {
              const s = staff.find((x) => x.id === e.target.value);
              if (s) void loadAgent(s);
              else {
                setForm(EMPTY);
                setPhoto(NO_PHOTO);
                setPhotoChanged(false);
              }
            }}
          >
            <option value="">— Nouvel agent —</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nom_complet} ({s.matricule})
              </option>
            ))}
          </SelectField>

          <div className="grid grid-cols-2 gap-3">
            <SelectField label="Orientation" value={orientation} onChange={(e) => setOrientation(e.target.value as Orientation)}>
              <option value="vertical">Verticale (portrait)</option>
              <option value="horizontal">Horizontale (paysage)</option>
            </SelectField>
            <SelectField label="Thème GIS" value={theme} onChange={(e) => setTheme(e.target.value as BadgeTheme)}>
              <option value="classic">Classique blanc</option>
              <option value="navy">Corporate marine</option>
              <option value="prestige">Prestige bicolore</option>
            </SelectField>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <TextField label="Matricule *" value={form.matricule} onChange={(e) => set("matricule", e.target.value.toUpperCase())} className="font-mono" placeholder="GIS-2026-001" maxLength={40} />
            <div>
              <div className="mb-1 text-xs font-semibold text-slate-700">Statut (base)</div>
              <div className="flex h-[34px] items-center">{registered ? <StatusPill status={registered.statut_effectif} /> : <span className="text-[11px] text-slate-500">Nouvel agent → ACTIF</span>}</div>
            </div>
          </div>
          <TextField label="Nom, post-nom & prénom *" value={form.nom_complet} onChange={(e) => set("nom_complet", e.target.value)} maxLength={120} />
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Fonction *" value={form.poste} onChange={(e) => set("poste", e.target.value)} maxLength={120} />
            <SelectField label="Département *" value={form.departement} onChange={(e) => set("departement", e.target.value)}>
              {[...new Set([...DEPARTEMENTS, form.departement])].map((d) => (
                <option key={d}>{d}</option>
              ))}
            </SelectField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Téléphone" value={form.telephone} onChange={(e) => set("telephone", e.target.value)} maxLength={40} />
            <TextField label="Validité jusqu'au *" type="date" value={form.date_expiration} onChange={(e) => set("date_expiration", e.target.value)} />
          </div>
          <TextField label="E-mail (non imprimé)" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} maxLength={160} />

          <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">Photo (glisser dans le cadre pour recadrer)</span>
              <div className="flex gap-1.5">
                {photo.src ? (
                  <Button variant="outline" className="px-2.5 py-1 text-[11px]" onClick={() => { setPhoto(NO_PHOTO); setPhotoChanged(true); }}>
                    Retirer
                  </Button>
                ) : null}
                <Button className="px-2.5 py-1 text-[11px]" busy={busy === "photo"} onClick={() => fileInput.current?.click()}>
                  Importer
                </Button>
                <input ref={fileInput} type="file" accept={ACCEPT_ATTR} className="hidden" onChange={(e) => void onPhoto(e.target.files?.[0])} />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <label htmlFor="zoom" className="w-10 text-[11px] text-slate-500">
                Zoom
              </label>
              <input id="zoom" type="range" min={100} max={250} value={photo.zoom} onChange={(e) => setPhoto((p) => ({ ...p, zoom: Number(e.target.value) }))} className="flex-1 accent-gisNavy" />
              <button type="button" onClick={() => setPhoto((p) => ({ ...p, zoom: 100, x: 0, y: 0 }))} className="text-[11px] font-semibold text-gisNavy hover:underline">
                Centrer
              </button>
            </div>
          </div>

          {printBlocked ? <Notice tone="warn">{printBlocked}</Notice> : null}

          <div className="flex flex-wrap gap-2 pt-1">
            <Button className="flex-1 py-2.5" busy={busy === "save"} onClick={() => void save()}>
              {registered ? "Enregistrer les modifications" : "Enregistrer dans la base"}
            </Button>
            <Button variant="outline" className="py-2.5" busy={busy === "png"} disabled={!!printBlocked || !qr} onClick={() => void exportPng()}>
              PNG 300 DPI
            </Button>
            <Button variant="danger" className="py-2.5" busy={busy === "pdf"} disabled={!!printBlocked || !qr} onClick={() => void exportPdf()}>
              PDF CR80
            </Button>
          </div>
        </div>
      </Card>

      <Card className="flex flex-col items-center lg:col-span-7">
        <div className="mb-2 flex w-full flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" onClick={() => setFlipped((f) => !f)}>
              ⟲ Retourner (recto / verso)
            </Button>
            <label className="flex cursor-pointer select-none items-center gap-1.5 text-xs text-slate-600">
              <input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} className="accent-gisRed" />
              Traits de coupe &amp; marges
            </label>
          </div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-gisNavy">Face : {flipped ? "verso" : "recto"}</span>
        </div>
        <CardStage
          width={fmt.cssWidth}
          height={fmt.cssHeight}
          pxPerMm={fmt.cssWidth / fmt.widthMm}
          flipped={flipped}
          guides={guides}
          front={<BadgeFront {...props} onPhotoPointerDown={onPhotoPointerDown} />}
          back={<BadgeBack {...props} />}
        />
        <p className="mt-2 text-center text-[11px] text-slate-500">
          Le QR renvoie vers la vérification en ligne du matricule. Les exports sont rendus à taille fixe, 300 DPI, sans les calques d'aperçu.
        </p>
      </Card>
    </div>
  );
}
