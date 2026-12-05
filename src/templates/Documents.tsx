import type { ReactNode } from "react";
import { firstPhone, formatDateFR } from "../lib/format.ts";
import { safeImageSrc } from "../lib/urls.ts";
import type { MissionAgent } from "../lib/types.ts";
import { GisLogo, OfficialStamp, QrBox, SignatureDG } from "./BrandMarks.tsx";
import { FORMATS, LEGAL, legalLine, type Brand } from "./brand.ts";

/** Référence officielle et code d'authenticité, connus seulement après émission. */
export interface Issued {
  reference: string;
  code: string;
  qr: string | null;
  cancelled?: boolean;
}

export const PENDING_REF = "Attribuée à l'émission";

function CancelledOverlay({ show }: { show?: boolean }) {
  if (!show) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
      <div className="-rotate-12 rounded-lg border-[6px] border-gisRed px-10 py-3 font-display text-6xl font-black uppercase tracking-widest text-gisRed opacity-60">
        Annulé
      </div>
    </div>
  );
}

function Watermark({ brand, width }: { brand: Brand; width: number }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center opacity-[0.045]">
      <div style={{ width }}>
        <GisLogo brand={brand} />
      </div>
    </div>
  );
}

/** Bloc QR + code court + mode d'emploi de la vérification manuelle. */
function VerifyBlock({ issued, verifyHost, size }: { issued: Issued | null; verifyHost: string; size: number }) {
  return (
    <div className="flex items-center gap-3">
      <div className="rounded border border-slate-200 bg-white p-1">
        <QrBox src={issued?.qr ?? null} size={size} label={issued?.code} />
      </div>
      <div className="max-w-[210px] text-[9px] leading-snug text-slate-500">
        <div className="font-bold uppercase text-gisNavy">Authenticité vérifiable</div>
        Scannez le QR ou saisissez la référence et le code sur <span className="font-semibold text-slate-700">{verifyHost}/verifier</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Certificat sanitaire 3D (A4 paysage)
// ---------------------------------------------------------------------------

export interface CertificateData {
  client: string;
  site: string;
  services: string[];
  dateIntervention: string;
  prochainControle: string;
  superviseur: string;
}

export function Certificate({ data, issued, brand, verifyHost }: { data: CertificateData; issued: Issued | null; brand: Brand; verifyHost: string }) {
  const F = FORMATS.a4Landscape;
  return (
    <div style={{ width: F.cssWidth, height: F.cssHeight }} className="relative overflow-hidden bg-white p-8">
      <div className="relative flex h-full flex-col justify-between border-[10px] border-double border-gisNavy p-10">
        <Watermark brand={brand} width={460} />
        <CancelledOverlay show={issued?.cancelled} />
        <div className="relative z-10 flex items-start justify-between border-b-2 border-gisRed pb-5">
          <div className="w-60">
            <GisLogo brand={brand} />
          </div>
          <div className="text-right">
            <div className="font-display text-3xl font-extrabold uppercase tracking-wide text-gisNavy">Certificat Sanitaire 3D</div>
            <div className="mt-1 font-mono text-sm font-bold text-gisRed">Réf : {issued?.reference ?? PENDING_REF}</div>
            <div className="mt-1 text-xs text-slate-500">Kinshasa, le {formatDateFR(data.dateIntervention)}</div>
          </div>
        </div>

        <div className="relative z-10 space-y-6 py-6">
          <p className="text-[15px] leading-relaxed text-slate-600">
            Nous soussignés, <strong>General Investment Services (GIS)</strong>, certifions avoir réalisé, conformément aux normes d'hygiène et de
            salubrité publique, les opérations sanitaires ci-dessous au profit de :
          </p>
          <div className="rounded-r-lg border-l-[6px] border-gisNavy bg-slate-50 px-6 py-4">
            <div className="font-display text-2xl font-extrabold text-gisNavy">{data.client || "—"}</div>
            {data.site ? <div className="mt-1 text-sm text-slate-600">Site : {data.site}</div> : null}
          </div>
          <div className="flex flex-wrap gap-2.5">
            {(data.services.length ? data.services : ["Traitement sanitaire"]).map((s) => (
              <span key={s} className="rounded-md bg-gisNavy/10 px-4 py-1.5 text-sm font-bold text-gisNavy">
                {s}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-5 text-sm">
            <Info label="Date d'intervention" value={formatDateFR(data.dateIntervention)} tone="navy" />
            <Info label="Prochain contrôle" value={data.prochainControle ? formatDateFR(data.prochainControle) : "—"} tone="red" />
            <Info label="Superviseur" value={data.superviseur || "—"} />
          </div>
        </div>

        <div className="relative z-10 flex items-end justify-between border-t border-slate-200 pt-4">
          <div className="space-y-2">
            <VerifyBlock issued={issued} verifyHost={verifyHost} size={86} />
            <div className="text-[9px] leading-snug text-slate-500">
              <div className="font-bold text-gisNavy">{LEGAL.name}</div>
              <div>{legalLine(brand)}</div>
              <div>
                {brand.company.telephones} — {brand.company.adresse}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-5">
            <OfficialStamp brand={brand} size={96} />
            <div className="text-center">
              <SignatureDG brand={brand} height={52} />
              <div className="mt-1 text-[10px] font-bold uppercase text-gisNavy">Direction Générale</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Info({ label, value, tone }: { label: string; value: string; tone?: "navy" | "red" }) {
  const color = tone === "navy" ? "text-gisNavy" : tone === "red" ? "text-gisRed" : "text-slate-800";
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <div className="text-[11px] uppercase text-slate-500">{label}</div>
      <div className={`mt-0.5 truncate font-bold ${color}`}>{value}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Macaron vitrine (120 × 120 mm)
// ---------------------------------------------------------------------------

export function Macaron({ data, issued, brand }: { data: CertificateData; issued: Issued | null; brand: Brand }) {
  const F = FORMATS.macaron;
  return (
    <div style={{ width: F.cssWidth, height: F.cssHeight }} className="relative overflow-hidden bg-white">
      <div className="relative flex h-full flex-col justify-between rounded-2xl border-[6px] border-gisNavy p-6 text-center">
        <CancelledOverlay show={issued?.cancelled} />
        <div className="absolute left-0 right-0 top-0 h-2 bg-gisRed" />
        <div className="mx-auto w-40 pt-1">
          <GisLogo brand={brand} />
        </div>
        <div className="space-y-1.5">
          <div className="inline-block rounded-full bg-gisNavy px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-white">Site protégé &amp; traité 3D</div>
          <div className="font-display text-base font-extrabold leading-tight text-gisNavy">{data.client || "—"}</div>
          <div className="text-[11px] font-semibold text-gisRed">{data.services.join(" • ") || "Traitement sanitaire 3D"}</div>
        </div>
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
          <div>
            <div className="text-[9px] font-semibold uppercase text-slate-500">Dernier passage</div>
            <div className="font-bold text-gisNavy">{formatDateFR(data.dateIntervention)}</div>
          </div>
          <div>
            <div className="text-[9px] font-semibold uppercase text-slate-500">Prochain contrôle</div>
            <div className="font-bold text-gisRed">{data.prochainControle ? formatDateFR(data.prochainControle) : "—"}</div>
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-left">
          <div className="text-[9px] text-slate-500">
            <div className="font-mono font-bold text-gisNavy">{issued?.reference ?? PENDING_REF}</div>
            <div>Tél : {firstPhone(brand.company.telephones)}</div>
            <div className="mt-0.5">Code : <span className="font-mono font-bold text-slate-700">{issued?.code ?? "—"}</span></div>
          </div>
          <div className="rounded border border-slate-200 bg-white p-1">
            <QrBox src={issued?.qr ?? null} size={64} />
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Feuille A4 portrait commune (OM, fiche d'intervention)
// ---------------------------------------------------------------------------

function A4Sheet({ children, brand, cancelled }: { children: ReactNode; brand: Brand; cancelled?: boolean }) {
  const F = FORMATS.a4Portrait;
  return (
    <div style={{ width: F.cssWidth, height: F.cssHeight }} className="relative flex flex-col justify-between overflow-hidden bg-white p-10 text-slate-900">
      <Watermark brand={brand} width={400} />
      <CancelledOverlay show={cancelled} />
      {children}
    </div>
  );
}

function SheetFooter({ brand, extra }: { brand: Brand; extra?: string }) {
  return (
    <div className="relative z-10 border-t-2 border-gisRed pt-2 text-center text-[9px] text-slate-500">
      {LEGAL.name} — {legalLine(brand)} — {extra ?? LEGAL.slogan}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Ordre de mission (A4 portrait)
// ---------------------------------------------------------------------------

export interface MissionData {
  client: string;
  site: string;
  objet: string;
  dateDebut: string;
  dateFin: string;
  materiel: string;
  agents: MissionAgent[];
  dateEmission: string;
}

export function MissionOrder({ data, issued, brand, verifyHost }: { data: MissionData; issued: Issued | null; brand: Brand; verifyHost: string }) {
  return (
    <A4Sheet brand={brand} cancelled={issued?.cancelled}>
      <div className="relative z-10 space-y-6">
        <div className="flex items-start justify-between border-b-2 border-gisNavy pb-5">
          <div className="w-48">
            <GisLogo brand={brand} />
          </div>
          <div className="space-y-0.5 text-right text-xs text-slate-600">
            <div className="font-display text-sm font-extrabold text-gisNavy">{LEGAL.name}</div>
            <div>{brand.company.adresse}</div>
            <div>Tél : {brand.company.telephones}</div>
            <div>E-mail : {brand.company.email}</div>
          </div>
        </div>

        <div className="py-1 text-center">
          <div className="inline-block rounded bg-gisNavy px-6 py-2 font-display text-base font-extrabold uppercase tracking-widest text-white">Ordre de Mission Officiel</div>
          <div className="mt-2 font-mono text-xs font-bold text-gisRed">
            N° {issued?.reference ?? PENDING_REF} — Kinshasa, le {formatDateFR(data.dateEmission)}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-500">Client / Site d'intervention</div>
            <div className="mt-0.5 text-sm font-bold text-gisNavy">{data.client || "—"}</div>
            {data.site ? <div className="text-slate-600">{data.site}</div> : null}
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-500">Période autorisée</div>
            <div className="mt-0.5 text-sm font-bold text-slate-800">
              Du {formatDateFR(data.dateDebut)} au {formatDateFR(data.dateFin)}
            </div>
          </div>
          <div className="col-span-2 border-t border-slate-200 pt-2">
            <div className="text-[10px] font-bold uppercase text-slate-500">Objet de la mission</div>
            <div className="mt-0.5 font-semibold text-slate-800">{data.objet || "—"}</div>
          </div>
        </div>

        <div>
          <div className="mb-2 text-xs font-bold uppercase tracking-wider text-gisNavy">Équipe accréditée &amp; identifiée</div>
          <table className="w-full border-collapse border border-slate-200 text-xs">
            <thead>
              <tr className="bg-gisNavy text-white">
                <th className="px-3 py-2 text-left">Matricule</th>
                <th className="px-3 py-2 text-left">Nom &amp; post-nom</th>
                <th className="px-3 py-2 text-left">Fonction</th>
                <th className="px-3 py-2 text-left">Département</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {data.agents.length ? (
                data.agents.map((a) => (
                  <tr key={a.matricule}>
                    <td className="px-3 py-2 font-mono font-bold text-gisNavy">{a.matricule}</td>
                    <td className="px-3 py-2 font-semibold">{a.nom_complet}</td>
                    <td className="px-3 py-2">{a.poste}</td>
                    <td className="px-3 py-2">{a.departement}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="px-3 py-3 text-center text-slate-400">
                    Sélectionnez au moins un agent actif.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="space-y-1 rounded-lg border border-slate-200 p-4 text-xs">
          <div className="text-[10px] font-bold uppercase text-gisNavy">Matériel &amp; produits autorisés sur site</div>
          <p className="whitespace-pre-line leading-relaxed text-slate-700">{data.materiel || "—"}</p>
        </div>

        <p className="text-xs leading-relaxed text-slate-600">
          Les autorités administratives, services de sécurité et responsables de site sont priés d'accorder libre accès et assistance aux agents
          désignés ci-dessus, porteurs de leur carte de service GIS en cours de validité, pour la période indiquée.
        </p>
      </div>

      <div className="relative z-10 space-y-5 pt-6">
        <div className="flex items-end justify-between">
          <VerifyBlock issued={issued} verifyHost={verifyHost} size={92} />
          <div className="w-60 space-y-1 text-center">
            <div className="text-[10px] font-bold uppercase text-gisNavy">Pour la Direction Générale</div>
            <div className="flex items-center justify-center gap-3 py-1">
              <OfficialStamp brand={brand} size={74} />
              <SignatureDG brand={brand} />
            </div>
            <div className="text-[10px] font-semibold text-slate-600">General Investment Services</div>
          </div>
        </div>
        <div className="w-48 text-center">
          <div className="mb-8 text-[10px] font-bold uppercase text-slate-500">Visa &amp; accusé de réception client</div>
          <div className="border-b border-slate-400" />
        </div>
        <SheetFooter brand={brand} />
      </div>
    </A4Sheet>
  );
}

// ---------------------------------------------------------------------------
// Bon de passage / fiche d'intervention (A4 portrait)
// ---------------------------------------------------------------------------

export interface InterventionData {
  client: string;
  site: string;
  superviseur: string;
  date: string;
  produits: string[];
  observations: string;
  recommandations: string;
  signatureClient: string | null;
  signatureSuperviseur: string | null;
}

function SignatureBox({ label, src }: { label: string; src: string | null }) {
  const safe = safeImageSrc(src);
  return (
    <div className="rounded-lg border border-slate-200 p-3 text-center">
      <div className="mb-2 text-[10px] font-bold uppercase text-gisNavy">{label}</div>
      {safe ? (
        <img src={safe} alt={label} className="mx-auto h-24 object-contain" />
      ) : (
        <div className="flex h-24 items-center justify-center text-xs text-slate-400">Non signée</div>
      )}
    </div>
  );
}

export function InterventionReport({ data, issued, brand, verifyHost }: { data: InterventionData; issued: Issued | null; brand: Brand; verifyHost: string }) {
  return (
    <A4Sheet brand={brand}>
      <div className="relative z-10 space-y-6">
        <div className="flex items-start justify-between border-b-2 border-gisNavy pb-4">
          <div className="w-44">
            <GisLogo brand={brand} />
          </div>
          <div className="text-right">
            <div className="font-display text-base font-extrabold uppercase text-gisNavy">Bon de Passage &amp; Intervention</div>
            <div className="font-mono text-xs font-bold text-gisRed">{issued?.reference ?? PENDING_REF}</div>
            <div className="text-xs text-slate-500">Date : {formatDateFR(data.date)}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
          <div>
            <span className="block text-slate-500">Client / Site</span>
            <strong className="text-sm text-gisNavy">{data.client}</strong>
          </div>
          <div>
            <span className="block text-slate-500">Adresse</span>
            <strong>{data.site || "—"}</strong>
          </div>
          <div className="col-span-2">
            <span className="block text-slate-500">Superviseur GIS</span>
            <strong>{data.superviseur || "—"}</strong>
          </div>
        </div>

        <div>
          <div className="mb-2 text-xs font-bold uppercase text-gisNavy">Opérations &amp; produits appliqués</div>
          <ul className="grid grid-cols-2 gap-2 text-xs">
            {(data.produits.length ? data.produits : ["Intervention standard GIS"]).map((p) => (
              <li key={p} className="rounded border border-slate-200 bg-white p-2 font-medium text-slate-800">
                • {p}
              </li>
            ))}
          </ul>
        </div>

        <div className="grid grid-cols-2 gap-4 text-xs">
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="mb-1 text-[10px] font-bold uppercase text-gisNavy">Observations techniques</div>
            <p className="whitespace-pre-line leading-relaxed text-slate-700">{data.observations || "—"}</p>
          </div>
          <div className="rounded-lg border border-red-200 bg-red-50/40 p-3">
            <div className="mb-1 text-[10px] font-bold uppercase text-gisRed">Consignes de sécurité</div>
            <p className="whitespace-pre-line leading-relaxed text-slate-700">{data.recommandations || "—"}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 pt-2">
          <SignatureBox label="Signature client (bon pour exécution)" src={data.signatureClient} />
          <SignatureBox label="Signature superviseur GIS" src={data.signatureSuperviseur} />
        </div>
      </div>

      <div className="relative z-10 space-y-4">
        <VerifyBlock issued={issued} verifyHost={verifyHost} size={84} />
        <SheetFooter brand={brand} extra={brand.company.telephones} />
      </div>
    </A4Sheet>
  );
}
