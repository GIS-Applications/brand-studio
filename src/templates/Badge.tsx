import type { PointerEvent as ReactPointerEvent } from "react";
import { firstPhone, formatDateFR, initials } from "../lib/format.ts";
import { safeImageSrc } from "../lib/urls.ts";
import type { StaffStatus } from "../lib/types.ts";
import { GisLogo, OfficialStamp, QrBox, SignatureDG } from "./BrandMarks.tsx";
import { badgeFormat, legalLine, type Brand } from "./brand.ts";

export type BadgeTheme = "classic" | "navy" | "prestige";
export type Orientation = "vertical" | "horizontal";

export interface BadgeData {
  matricule: string;
  nom_complet: string;
  poste: string;
  departement: string;
  telephone: string;
  date_expiration: string;
  statut: StaffStatus;
}

export interface PhotoCrop {
  src: string | null;
  /** Zoom en pourcentage (100 à 250). */
  zoom: number;
  /** Décalage en px du gabarit (indépendant du zoom d'aperçu). */
  x: number;
  y: number;
}

export interface BadgeProps {
  data: BadgeData;
  theme: BadgeTheme;
  orientation: Orientation;
  photo: PhotoCrop;
  qr: string | null;
  brand: Brand;
  /** Aperçu seulement : début du glisser-déposer de la photo. */
  onPhotoPointerDown?: (e: ReactPointerEvent<HTMLElement>) => void;
}

function Photo({ data, photo, onPhotoPointerDown }: Pick<BadgeProps, "data" | "photo" | "onPhotoPointerDown">) {
  const src = safeImageSrc(photo.src);
  if (!src) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-slate-100 text-gisNavy">
        <span className="font-display text-xl font-extrabold tracking-wider">{initials(data.nom_complet)}</span>
        <span className="mt-0.5 text-[9px] uppercase text-slate-400">Photo agent</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      onPointerDown={onPhotoPointerDown}
      className={`h-full w-full select-none object-cover ${onPhotoPointerDown ? "cursor-grab touch-none active:cursor-grabbing" : ""}`}
      style={{ transform: `translate(${photo.x}px, ${photo.y}px) scale(${photo.zoom / 100})` }}
    />
  );
}

function StatusPill({ statut }: { statut: StaffStatus }) {
  return statut === "ACTIF" ? (
    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-bold text-emerald-800">ACTIF</span>
  ) : (
    <span className="rounded-full bg-red-100 px-2 py-0.5 text-[9px] font-bold text-red-700">{statut}</span>
  );
}

export function BadgeFront(props: BadgeProps) {
  const { data, theme, orientation, brand } = props;
  const fmt = badgeFormat(orientation);
  const isNavy = theme === "navy";
  const dark = theme === "navy" || theme === "prestige";

  if (orientation === "vertical") {
    const topBg = isNavy ? "bg-gisNavy" : theme === "prestige" ? "bg-gradient-to-r from-gisNavy to-gisNavyDark" : "border-b border-slate-200 bg-white";
    return (
      <div style={{ width: fmt.cssWidth, height: fmt.cssHeight }} className={`relative flex flex-col justify-between overflow-hidden ${isNavy ? "bg-gisNavyDark text-white" : "bg-white text-slate-900"}`}>
        <div className={`${topBg} px-4 pb-3 pt-3.5 text-center`}>
          <div className="mx-auto w-28">
            <GisLogo brand={brand} inverse={dark} />
          </div>
          <div className="mt-2 h-1 w-full rounded-full bg-gisRed" />
          <div className={`mt-1.5 text-[9px] font-bold uppercase tracking-[0.2em] ${dark ? "text-slate-200" : "text-gisNavy"}`}>Carte de Service Officielle</div>
        </div>
        <div className="flex flex-1 flex-col items-center justify-center px-5 py-3 text-center">
          <div className="relative h-28 w-28 overflow-hidden rounded-xl border-[3px] border-gisNavy bg-white shadow-md">
            <Photo {...props} />
          </div>
          <div className={`mt-3 font-display text-[14px] font-extrabold uppercase leading-tight ${isNavy ? "text-white" : "text-gisNavy"}`}>{data.nom_complet}</div>
          <div className="mt-1 text-[11px] font-semibold text-gisRed">{data.poste}</div>
          <div className={`mt-1.5 inline-flex items-center rounded-full px-2.5 py-0.5 text-[9px] font-semibold ${isNavy ? "bg-white/10 text-slate-200" : "bg-slate-100 text-slate-700"}`}>
            {data.departement}
          </div>
        </div>
        <div className={`flex items-center justify-between px-4 py-2.5 text-[10px] ${isNavy ? "border-t border-white/10 bg-black/25" : "bg-gisNavy text-white"}`}>
          <div>
            <div className="text-[8px] uppercase tracking-wider text-slate-300">Matricule</div>
            <div className="font-mono font-bold tracking-wider">{data.matricule}</div>
          </div>
          <div className="text-right">
            <div className="text-[8px] uppercase tracking-wider text-slate-300">Validité</div>
            <div className="font-semibold">{formatDateFR(data.date_expiration)}</div>
          </div>
        </div>
      </div>
    );
  }

  const leftPanel = dark ? "bg-gisNavy text-white" : "border-r border-slate-200 bg-slate-50 text-gisNavy";
  return (
    <div style={{ width: fmt.cssWidth, height: fmt.cssHeight }} className="relative flex overflow-hidden bg-white">
      <div className={`flex w-[38%] flex-col items-center justify-between p-4 text-center ${leftPanel}`}>
        <div className="w-24">
          <GisLogo brand={brand} inverse={dark} />
        </div>
        <div className={`relative h-28 w-24 overflow-hidden rounded-lg border-2 bg-white shadow ${dark ? "border-white" : "border-gisNavy"}`}>
          <Photo {...props} />
        </div>
        <div className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-white ${dark ? "bg-gisRed" : "bg-gisNavy"}`}>{data.matricule}</div>
      </div>
      <div className="flex flex-1 flex-col justify-between p-5">
        <div className="flex items-start justify-between border-b border-slate-200 pb-2">
          <div>
            <div className="text-[9px] font-bold uppercase tracking-widest text-gisRed">Carte de Service</div>
            <div className="text-[10px] font-semibold text-slate-500">General Investment Services</div>
          </div>
          <StatusPill statut={data.statut} />
        </div>
        <div className="space-y-1">
          <div className="font-display text-base font-extrabold uppercase leading-tight text-gisNavy">{data.nom_complet}</div>
          <div className="text-xs font-bold text-gisRed">{data.poste}</div>
          <div className="text-[11px] font-medium text-slate-600">Dépt : {data.departement}</div>
        </div>
        <div className="flex items-end justify-between border-t border-slate-100 pt-2 text-[10px] text-slate-600">
          <div>
            <div>
              Tél : <strong className="text-slate-800">{data.telephone || firstPhone(brand.company.telephones)}</strong>
            </div>
            <div>
              Valide jusqu'au : <strong className="text-slate-800">{formatDateFR(data.date_expiration)}</strong>
            </div>
          </div>
          <div className="rounded border border-slate-200 bg-white p-1">
            <QrBox src={props.qr} size={44} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function BadgeBack({ orientation, qr, brand }: Pick<BadgeProps, "orientation" | "qr" | "brand">) {
  const fmt = badgeFormat(orientation);
  const vertical = orientation === "vertical";
  return (
    <div style={{ width: fmt.cssWidth, height: fmt.cssHeight }} className="relative flex flex-col justify-between overflow-hidden bg-white p-4 text-slate-800">
      <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-gisNavy via-gisNavy to-gisRed" />
      <div className={`my-auto flex ${vertical ? "flex-col items-center gap-2.5 text-center" : "items-center justify-between gap-4"}`}>
        <div className="shrink-0 rounded-lg border border-slate-200 bg-white p-2">
          <QrBox src={qr} size={vertical ? 88 : 96} />
          <div className="mt-1 text-center text-[8px] font-bold uppercase tracking-wider text-gisNavy">Scanner pour vérifier</div>
        </div>
        <div className={`space-y-2 ${vertical ? "text-center" : "flex-1 text-left"}`}>
          <p className="text-[9.5px] leading-relaxed text-slate-600">
            Cette carte est la propriété exclusive de <strong>General Investment Services (GIS)</strong>. Elle est strictement personnelle et doit être
            restituée en fin de contrat ou en cas de perte.
          </p>
          <div className="text-[9px] font-semibold text-gisNavy">
            Direction &amp; Urgences : {brand.company.telephones}
            <br />
            {brand.company.adresse}
          </div>
          <div className={`flex items-center gap-4 pt-1 ${vertical ? "justify-center" : "justify-start"}`}>
            <OfficialStamp brand={brand} size={54} />
            <div className="text-center">
              <SignatureDG brand={brand} height={34} />
              <div className="mt-0.5 text-[8px] font-bold uppercase text-slate-500">La Direction Générale</div>
            </div>
          </div>
        </div>
      </div>
      <div className="border-t border-slate-200 pt-1.5 text-center text-[8px] text-slate-500">{legalLine(brand)}</div>
    </div>
  );
}
