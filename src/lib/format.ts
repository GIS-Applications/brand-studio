// Dates (fuseau de Kinshasa, UTC+1) et petits utilitaires d'affichage.

/** Date du jour à Kinshasa, AAAA-MM-JJ. */
export function todayKinshasa(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kinshasa" }).format(now);
}

/** Ajoute n jours à une date AAAA-MM-JJ (calcul en UTC, sans dérive de fuseau). */
export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

export function formatDateFR(iso: string | null | undefined): string {
  if (!iso) return "--/--/----";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  if (!y || !m || !d) return String(iso);
  return `${d}/${m}/${y}`;
}

export function formatDateTimeFR(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Kinshasa",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0] ?? "")
      .join("")
      .toUpperCase() || "GIS"
  );
}

/** Nom de fichier sûr pour un téléchargement. */
export function safeFilename(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 120) || "GIS";
}

/** Premier numéro d'une liste « +243 … / +243 … ». */
export function firstPhone(phones: string | null | undefined): string {
  return (phones ?? "").split("/")[0]?.trim() ?? "";
}
