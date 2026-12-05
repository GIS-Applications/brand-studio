import { forwardRef } from "react";
import { mailtoHref, telHref, websiteHref } from "../lib/urls.ts";
import { GisLogo } from "./BrandMarks.tsx";
import { FORMATS, LEGAL, type Brand } from "./brand.ts";

// ---------------------------------------------------------------------------
// Signature e-mail : tableau à styles en ligne (seul format fiable dans Gmail
// et Outlook). Le HTML copié est celui que React a produit (valeurs échappées).
// ---------------------------------------------------------------------------

export interface EmailSignatureData {
  name: string;
  role: string;
  phone: string;
  email: string;
}

export const EmailSignature = forwardRef<HTMLTableElement, { data: EmailSignatureData; brand: Brand }>(function EmailSignature({ data, brand }, ref) {
  const tel = telHref(data.phone);
  const mail = mailtoHref(data.email);
  const web = websiteHref(brand.company.site);
  const link = { color: "#123466", textDecoration: "none", fontWeight: 600 } as const;
  return (
    <table ref={ref} cellPadding={0} cellSpacing={0} style={{ fontFamily: "Arial, Helvetica, sans-serif", color: "#0F172A", maxWidth: 520, borderCollapse: "collapse" }}>
      <tbody>
        <tr>
          <td style={{ paddingRight: 16, borderRight: "3px solid #DC141E", verticalAlign: "middle" }}>
            <div style={{ fontFamily: "Montserrat, Arial, sans-serif", fontWeight: 900, fontSize: 28, color: "#DC141E", letterSpacing: 2, lineHeight: 1 }}>GIS</div>
            <div style={{ fontSize: 8, fontWeight: 700, color: "#123466", letterSpacing: 0.6, marginTop: 4 }}>GENERAL INVESTMENT SERVICES</div>
          </td>
          <td style={{ paddingLeft: 16, verticalAlign: "middle" }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#123466" }}>{data.name}</div>
            <div style={{ fontSize: 12, fontWeight: 600, color: "#DC141E", marginBottom: 6 }}>{data.role}</div>
            <div style={{ fontSize: 11, color: "#334155", lineHeight: 1.5 }}>
              Tél : {tel ? <a href={tel} style={link}>{data.phone}</a> : data.phone}
              <br />
              E-mail : {mail ? <a href={mail} style={{ ...link, fontWeight: 400 }}>{data.email}</a> : data.email}
              {brand.company.site ? (
                <>
                  {" | "}
                  {web ? <a href={web} style={{ ...link, fontWeight: 400 }}>{brand.company.site}</a> : brand.company.site}
                </>
              ) : null}
              <br />
              {brand.company.adresse}
            </div>
            <div style={{ fontSize: 9.5, color: "#64748B", marginTop: 6, paddingTop: 5, borderTop: "1px solid #E2E8F0" }}>
              Nettoyage • Désinfection • Désinsectisation • Dératisation • Abattage d'arbres
              <br />
              <em>{LEGAL.slogan}</em>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  );
});

// ---------------------------------------------------------------------------
// Visuel WhatsApp Business 1080 × 1080 (rendu 540 px, exporté ×2)
// ---------------------------------------------------------------------------

export type PosterTheme = "navy" | "light" | "red";

export interface PosterData {
  service: string;
  theme: PosterTheme;
  headline: string;
  bullets: string[];
  cta: string;
}

export function WhatsAppPoster({ data, brand }: { data: PosterData; brand: Brand }) {
  const F = FORMATS.whatsapp;
  const navy = data.theme === "navy";
  const red = data.theme === "red";
  const dark = navy || red;
  const bg = navy ? "bg-gisNavy text-white" : red ? "bg-gisRed text-white" : "bg-white text-slate-900";
  return (
    <div style={{ width: F.cssWidth, height: F.cssHeight }} className={`relative flex flex-col justify-between overflow-hidden p-8 ${bg}`}>
      <div className="flex items-center justify-between">
        <div className={dark ? "w-40 rounded-xl bg-white px-3.5 py-2 shadow" : "w-40"}>
          <GisLogo brand={brand} />
        </div>
        <span className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-white ${navy ? "bg-gisRed" : "bg-gisNavy"}`}>Kinshasa • RDC</span>
      </div>
      <div className="space-y-4">
        <div className={`text-xs font-extrabold uppercase tracking-[0.2em] ${navy ? "text-red-300" : red ? "text-slate-100" : "text-gisRed"}`}>{data.service}</div>
        <div className={`font-display text-3xl font-black leading-tight ${dark ? "text-white" : "text-gisNavy"}`}>{data.headline}</div>
        <ul className="space-y-2 pt-1">
          {data.bullets.map((b, i) => (
            <li key={`${i}-${b}`} className={`flex items-center gap-2.5 text-sm font-medium ${dark ? "text-slate-100" : "text-slate-700"}`}>
              <span className={`h-2 w-2 shrink-0 rounded-full ${red ? "bg-gisNavy" : "bg-gisRed"}`} />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className={`flex items-center justify-between rounded-xl p-4 ${navy ? "bg-white text-gisNavy" : "bg-gisNavy text-white"}`}>
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider opacity-80">{data.cta}</div>
          <div className="mt-0.5 font-display text-sm font-extrabold">{brand.company.telephones}</div>
        </div>
        <div className="text-right text-[10px] opacity-85">
          <div>{brand.company.email}</div>
          <div>{brand.company.site}</div>
        </div>
      </div>
    </div>
  );
}
