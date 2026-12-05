import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

// ---------------------------------------------------------------------------
// Boutons et champs
// ---------------------------------------------------------------------------

type Variant = "primary" | "danger" | "outline" | "ghost";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-gisNavy text-white hover:bg-gisNavyDark",
  danger: "bg-gisRed text-white hover:bg-gisRedDark",
  outline: "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
  ghost: "bg-slate-100 text-slate-800 hover:bg-slate-200",
};

export function Button({
  variant = "primary",
  busy = false,
  className = "",
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`btn-gis inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
    >
      {busy ? <Spinner /> : null}
      {children}
    </button>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return <span className={`inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`} aria-hidden="true" />;
}

const INPUT = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-gisNavy focus:outline-none focus:ring-1 focus:ring-gisNavy disabled:bg-slate-50 disabled:text-slate-500";

function Labelled({ label, hint, children, id, className = "" }: { label: string; hint?: string; children: ReactNode; id: string; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-slate-700">
        {label}
      </label>
      {children}
      {hint ? <p className="mt-1 text-[11px] text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function TextField({ label, hint, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <Labelled label={label} hint={hint} id={id} className={className}>
      <input id={id} {...rest} className={`${INPUT} ${rest.type === "date" ? "" : ""}`} />
    </Labelled>
  );
}

export function SelectField({ label, hint, className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <Labelled label={label} hint={hint} id={id} className={className}>
      <select id={id} {...rest} className={INPUT}>
        {children}
      </select>
    </Labelled>
  );
}

export function TextAreaField({ label, hint, className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <Labelled label={label} hint={hint} id={id} className={className}>
      <textarea id={id} {...rest} className={INPUT} />
    </Labelled>
  );
}

export function Checkbox({ label, checked, onChange, disabled, boxed = false }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; boxed?: boolean }) {
  return (
    <label className={`flex cursor-pointer items-center gap-2 text-xs text-slate-700 ${boxed ? "rounded-lg border border-slate-200 p-2.5 hover:bg-slate-50" : ""}`}>
      <input type="checkbox" className="accent-gisNavy" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function Card({ children, className = "", title, actions }: { children: ReactNode; className?: string; title?: ReactNode; actions?: ReactNode }) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white p-5 ${className}`}>
      {title || actions ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          {title ? <h2 className="font-display text-sm font-bold text-gisNavy">{title}</h2> : <span />}
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "error" | "success"; children: ReactNode }) {
  const tones = {
    info: "border-slate-200 bg-slate-50 text-slate-700",
    warn: "border-amber-200 bg-amber-50 text-amber-900",
    error: "border-red-200 bg-red-50 text-red-800",
    success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  };
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-lg border px-3 py-2 text-xs ${tones[tone]}`}>
      {children}
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const cls =
    status === "ACTIF" || status === "VALIDE"
      ? "bg-emerald-100 text-emerald-800"
      : status === "SUSPENDU" || status === "ANNULE" || status === "CODE_INVALIDE" || status === "INTROUVABLE"
        ? "bg-red-100 text-red-700"
        : "bg-amber-100 text-amber-800";
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${cls}`}>{status}</span>;
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

type ToastType = "success" | "error" | "info";
interface Toast {
  id: number;
  message: string;
  type: ToastType;
}

const ToastContext = createContext<(message: string, type?: ToastType) => void>(() => undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const counter = useRef(0);
  const push = useCallback((message: string, type: ToastType = "info") => {
    const id = ++counter.current;
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), type === "error" ? 6000 : 3600);
  }, []);
  const colors: Record<ToastType, string> = {
    success: "bg-emerald-700 border-emerald-800",
    error: "bg-gisRed border-gisRedDark",
    info: "bg-gisNavy border-gisNavyDark",
  };
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} role={t.type === "error" ? "alert" : "status"} className={`toast-item max-w-sm rounded-lg border px-4 py-2.5 text-xs font-medium text-white shadow-lg ${colors[t.type]}`}>
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

// ---------------------------------------------------------------------------
// Fenêtre modale
// ---------------------------------------------------------------------------

export function Modal({ title, onClose, children, footer, wide = false }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    ref.current?.querySelector<HTMLElement>("input, select, textarea, button")?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div ref={ref} className={`flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl ${wide ? "max-w-2xl" : "max-w-md"}`}>
        <div className="flex items-center justify-between bg-gisNavy px-5 py-3.5 text-white">
          <h3 className="font-display text-sm font-bold">{title}</h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1 hover:bg-white/10" aria-label="Fermer">
            ✕
          </button>
        </div>
        <div className="space-y-4 overflow-y-auto p-5 text-xs">{children}</div>
        {footer ? <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Aperçu mis à l'échelle : le gabarit garde sa taille fixe, seul l'affichage
// est réduit pour tenir dans la colonne (l'export, lui, n'en dépend pas).
// ---------------------------------------------------------------------------

export function ScaledPreview({ width, height, children, maxScale = 1 }: { width: number; height: number; children: ReactNode; maxScale?: number }) {
  const outer = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(maxScale);
  useLayoutEffect(() => {
    const el = outer.current;
    if (!el) return;
    const update = () => setScale(Math.min(maxScale, el.clientWidth / width));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, maxScale]);
  return (
    <div ref={outer} className="w-full">
      <div style={{ width: width * scale, height: height * scale }} className="mx-auto">
        <div style={{ width, height, transform: `scale(${scale})`, transformOrigin: "top left" }}>{children}</div>
      </div>
    </div>
  );
}

/** Retourne la valeur avec un délai (évite de régénérer un QR à chaque frappe). */
export function useDebounced<T>(value: T, delay = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}
