import type { ReactNode } from "react";
import { ScaledPreview } from "./ui.tsx";

/**
 * Aperçu recto/verso avec retournement 3D et calques d'imprimerie
 * (fonds perdus, zone de sécurité de 3 mm, traits de coupe). Aperçu seulement :
 * les calques ne sont jamais exportés.
 */
export function CardStage({
  width,
  height,
  front,
  back,
  flipped,
  guides,
  pxPerMm,
}: {
  width: number;
  height: number;
  front: ReactNode;
  back: ReactNode;
  flipped: boolean;
  guides: boolean;
  pxPerMm: number;
}) {
  const safe = 3 * pxPerMm;
  return (
    <div className="w-full max-w-[520px] py-4" style={{ perspective: 1400 }}>
      <ScaledPreview width={width + 24} height={height + 24}>
        <div className="p-3">
          <div className="card-flipper relative" style={{ width, height, transform: flipped ? "rotateY(180deg)" : undefined }}>
            <div className="card-face overflow-hidden rounded-xl border border-slate-200 shadow-lg">{front}</div>
            <div className="card-face card-face-back overflow-hidden rounded-xl border border-slate-200 shadow-lg">{back}</div>
            {guides ? (
              <div className="pointer-events-none absolute inset-0 z-40" aria-hidden="true">
                <div className="absolute inset-0 border border-dashed border-red-500/80" />
                <div className="absolute border border-dashed border-gisNavy/70" style={{ inset: safe }} />
                {(["tl", "tr", "bl", "br"] as const).map((c) => (
                  <div key={c} className={`crop-mark crop-${c}`} />
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </ScaledPreview>
    </div>
  );
}
