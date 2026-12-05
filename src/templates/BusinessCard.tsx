import { GisLogo, QrBox } from "./BrandMarks.tsx";
import { FORMATS, LEGAL, SERVICES, type Brand } from "./brand.ts";

export type BusinessCardTheme = "white" | "navy" | "split";

export interface BusinessCardData {
  theme: BusinessCardTheme;
  name: string;
  title: string;
  phone: string;
  phone2: string;
  email: string;
  web: string;
  address: string;
}

const F = FORMATS.businessCard;

export function BusinessCardFront({ data, qr, brand }: { data: BusinessCardData; qr: string | null; brand: Brand }) {
  if (data.theme === "split") {
    return (
      <div style={{ width: F.cssWidth, height: F.cssHeight }} className="flex overflow-hidden bg-white">
        <div className="flex w-[38%] flex-col items-center justify-between bg-gisNavy p-5 text-white">
          <div className="mt-2 w-32">
            <GisLogo brand={brand} inverse />
          </div>
          <div className="w-full space-y-2 text-center">
            <div className="mx-auto h-0.5 w-10 bg-gisRed" />
            <div className="text-[8.5px] leading-snug text-slate-300">{LEGAL.slogan}</div>
          </div>
        </div>
        <div className="flex flex-1 flex-col justify-between p-6">
          <div>
            <div className="font-display text-lg font-extrabold leading-tight text-gisNavy">{data.name}</div>
            <div className="mt-0.5 text-xs font-bold text-gisRed">{data.title}</div>
          </div>
          <div className="space-y-1.5 text-[10.5px] text-slate-700">
            {data.phone ? (
              <div>
                <strong className="text-gisNavy">T :</strong> {data.phone}
                {data.phone2 ? ` / ${data.phone2}` : ""}
              </div>
            ) : null}
            {data.email ? (
              <div>
                <strong className="text-gisNavy">E :</strong> {data.email}
              </div>
            ) : null}
            {data.web ? (
              <div>
                <strong className="text-gisNavy">W :</strong> {data.web}
              </div>
            ) : null}
            {data.address ? (
              <div>
                <strong className="text-gisNavy">A :</strong> {data.address}
              </div>
            ) : null}
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 pt-2">
            <span className="text-[8px] text-slate-400">RCCM {brand.company.rccm}</span>
            <div className="rounded border border-slate-200 bg-white p-1">
              <QrBox src={qr} size={54} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const navy = data.theme === "navy";
  return (
    <div style={{ width: F.cssWidth, height: F.cssHeight }} className={`relative flex flex-col justify-between overflow-hidden p-6 ${navy ? "bg-gisNavy text-white" : "bg-white text-slate-900"}`}>
      <div className="absolute left-0 right-0 top-0 h-1.5 bg-gisRed" />
      <div className="flex items-start justify-between">
        <div className="w-36">
          <GisLogo brand={brand} inverse={navy} />
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-1.5">
          <QrBox src={qr} size={62} />
        </div>
      </div>
      <div>
        <div className={`font-display text-xl font-extrabold ${navy ? "text-white" : "text-gisNavy"}`}>{data.name}</div>
        <div className={`mt-0.5 text-xs font-bold uppercase tracking-wider ${navy ? "text-red-300" : "text-gisRed"}`}>{data.title}</div>
      </div>
      <div className={`grid grid-cols-2 gap-x-4 gap-y-1 pt-2.5 text-[10px] ${navy ? "border-t border-white/15 text-slate-200" : "border-t border-slate-200 text-slate-600"}`}>
        <div>{data.phone}</div>
        <div className="truncate text-right">{data.email}</div>
        <div>{data.phone2 || data.web}</div>
        <div className="truncate text-right">{data.address}</div>
      </div>
    </div>
  );
}

export function BusinessCardBack({ brand }: { brand: Brand }) {
  return (
    <div style={{ width: F.cssWidth, height: F.cssHeight }} className="relative flex flex-col justify-between overflow-hidden bg-gisNavy p-6 text-white">
      <div className="absolute bottom-0 left-0 right-0 h-2 bg-gisRed" />
      <div className="flex items-center justify-between">
        <div className="w-36">
          <GisLogo brand={brand} inverse />
        </div>
        <span className="rounded bg-white/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-widest text-slate-200">Kinshasa — RDC</span>
      </div>
      <div className="space-y-2">
        <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-red-300">Nos Pôles d'Expertise</div>
        <div className="grid grid-cols-2 gap-2 text-[11px] font-medium">
          {SERVICES.map((s, i) => (
            <div key={s} className={`flex items-center gap-2 ${i === SERVICES.length - 1 ? "col-span-2" : ""}`}>
              <span className="h-1.5 w-1.5 rounded-full bg-gisRed" />
              {s}
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-white/15 pb-1 pt-2 text-[8.5px] text-slate-300">
        <span className="italic">{LEGAL.slogan}</span>
        <span className="font-mono">{brand.company.nif}</span>
      </div>
    </div>
  );
}
