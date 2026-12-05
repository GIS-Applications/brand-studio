import { useId } from "react";
import { safeImageSrc } from "../lib/urls.ts";
import type { Brand } from "./brand.ts";

export function GisLogo({ brand, inverse = false, className = "" }: { brand?: Brand; inverse?: boolean; className?: string }) {
  const custom = safeImageSrc(brand?.logo);
  if (custom) return <img src={custom} alt="Logo GIS" className={`block h-auto w-full object-contain ${className}`} />;
  const navy = inverse ? "#FFFFFF" : "#123466";
  const red = inverse ? "#FF4D55" : "#DC141E";
  return (
    <svg viewBox="0 0 600 320" className={`block h-auto w-full ${className}`} role="img" aria-label="General Investment Services">
      <text x="300" y="166" textAnchor="middle" fontFamily="Montserrat, Arial, sans-serif" fontWeight="800" fontSize="162" letterSpacing="6" fill={red}>
        GIS
      </text>
      <path
        d="M 116 196 C 122 180, 132 170, 142 173 C 224 208, 376 208, 458 173 C 468 170, 478 180, 484 196 C 486 203, 478 209, 466 214 C 378 244, 222 244, 134 214 C 122 209, 114 203, 116 196 Z"
        fill={navy}
      />
      <rect x="44" y="246" width="512" height="4.5" fill={red} />
      <text x="300" y="294" textAnchor="middle" fontFamily="Montserrat, Arial, sans-serif" fontWeight="700" fontSize="31" letterSpacing="2" fill={navy}>
        GENERAL INVESTMENT SERVICES
      </text>
    </svg>
  );
}

export function OfficialStamp({ brand, size = 82 }: { brand: Brand; size?: number }) {
  const uid = useId().replace(/:/g, "");
  const cachet = safeImageSrc(brand.cachet);
  if (cachet) return <img src={cachet} alt="Cachet GIS" style={{ width: size, height: size }} className="mx-auto object-contain" />;
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className="mx-auto opacity-90" role="img" aria-label="Sceau GIS">
      <circle cx="60" cy="60" r="54" fill="none" stroke="#123466" strokeWidth="2.5" />
      <circle cx="60" cy="60" r="48" fill="none" stroke="#123466" strokeWidth="1" strokeDasharray="3 2" />
      <circle cx="60" cy="60" r="30" fill="none" stroke="#DC141E" strokeWidth="1.2" />
      <defs>
        {/* Arcs entre les deux anneaux : haut lu de gauche à droite, bas aussi (sens inverse). */}
        <path id={`${uid}-top`} d="M 24 60 A 36 36 0 0 1 96 60" />
        <path id={`${uid}-bottom`} d="M 16 60 A 44 44 0 0 0 104 60" />
      </defs>
      <text fontFamily="Montserrat, Arial, sans-serif" fontSize="7" fontWeight="700" letterSpacing="0.6" fill="#123466">
        <textPath href={`#${uid}-top`} startOffset="50%" textAnchor="middle">
          GENERAL INVESTMENT
        </textPath>
      </text>
      <text fontFamily="Montserrat, Arial, sans-serif" fontSize="7" fontWeight="700" letterSpacing="0.6" fill="#123466">
        <textPath href={`#${uid}-bottom`} startOffset="50%" textAnchor="middle">
          SERVICES • KINSHASA
        </textPath>
      </text>
      <text x="60" y="61" textAnchor="middle" fontFamily="Montserrat, Arial, sans-serif" fontSize="18" fontWeight="800" fill="#DC141E">
        GIS
      </text>
      <text x="60" y="74" textAnchor="middle" fontFamily="Montserrat, Arial, sans-serif" fontSize="6.5" fontWeight="700" fill="#123466">
        DIRECTION
      </text>
    </svg>
  );
}

export function SignatureDG({ brand, height = 40 }: { brand: Brand; height?: number }) {
  const sig = safeImageSrc(brand.signatureDg);
  if (sig) return <img src={sig} alt="Signature de la Direction" style={{ height }} className="mx-auto object-contain" />;
  return <div style={{ height: height * 0.8 }} className="mx-auto w-28 border-b border-dashed border-slate-400" />;
}

/** Image QR (data URL) avec un espace réservé tant qu'elle n'est pas prête. */
export function QrBox({ src, size, label }: { src: string | null; size: number; label?: string }) {
  const safe = safeImageSrc(src);
  return (
    <div className="flex flex-col items-center">
      {safe ? (
        <img src={safe} alt="QR code de vérification" width={size} height={size} style={{ width: size, height: size, imageRendering: "pixelated" }} />
      ) : (
        <div
          style={{ width: size, height: size }}
          className="flex items-center justify-center border border-dashed border-slate-300 bg-slate-50 text-center text-[8px] leading-tight text-slate-400"
        >
          QR après
          <br />
          émission
        </div>
      )}
      {label ? <div className="mt-0.5 font-mono text-[8px] font-bold tracking-wider text-gisNavy">{label}</div> : null}
    </div>
  );
}
