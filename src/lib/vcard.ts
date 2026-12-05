// vCard 3.0 (RFC 2426) avec échappement des valeurs : une saisie contenant
// « ; », « , », « \ » ou un saut de ligne ne peut pas créer de champ supplémentaire.

export interface VCardInput {
  name: string;
  title?: string;
  organization?: string;
  phone?: string;
  phone2?: string;
  email?: string;
  web?: string;
  address?: string;
}

/** Échappe une valeur texte vCard. */
export function escapeVCardText(value: string): string {
  return value
    .replace(/\r\n|\r|\n/g, " ")
    // eslint-disable-next-line no-control-regex -- retrait volontaire des caractères de contrôle
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .trim();
}

function cleanPhone(value: string): string {
  return value.replace(/[^\d+ ().-]/g, "").trim();
}

function cleanUri(value: string): string {
  // eslint-disable-next-line no-control-regex -- retrait volontaire des caractères de contrôle
  return value.replace(/[\s\u0000-\u001F\u007F]/g, "");
}

export function buildVCard(d: VCardInput): string {
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${escapeVCardText(d.name)};;;;`,
    `FN:${escapeVCardText(d.name)}`,
    `ORG:${escapeVCardText(d.organization ?? "General Investment Services (GIS)")}`,
  ];
  if (d.title) lines.push(`TITLE:${escapeVCardText(d.title)}`);
  if (d.phone && cleanPhone(d.phone)) lines.push(`TEL;TYPE=CELL,VOICE:${cleanPhone(d.phone)}`);
  if (d.phone2 && cleanPhone(d.phone2)) lines.push(`TEL;TYPE=WORK,VOICE:${cleanPhone(d.phone2)}`);
  if (d.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) {
    lines.push(`EMAIL;TYPE=INTERNET,WORK:${cleanUri(d.email)}`);
  }
  if (d.web) {
    const host = cleanUri(d.web).replace(/^https?:\/\//i, "");
    if (/^[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/\S*)?$/.test(host)) lines.push(`URL:https://${host}`);
  }
  if (d.address) lines.push(`ADR;TYPE=WORK:;;${escapeVCardText(d.address)};Kinshasa;;;RDC`);
  lines.push("END:VCARD");
  return lines.join("\r\n");
}
