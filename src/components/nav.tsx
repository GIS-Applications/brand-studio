import type { ReactNode } from "react";

/** Menu du studio : les entrées « directionOnly » ne sont visibles que pour le rôle Direction. */
export interface NavItem {
  to: string;
  label: string;
  title: string;
  section: string;
  directionOnly?: boolean;
  icon: ReactNode;
}

const icon = (d: ReactNode) => (
  <svg className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
    {d}
  </svg>
);

export const NAV: NavItem[] = [
  { to: "/", label: "Tableau de bord", title: "Tableau de bord", section: "Pilotage", icon: icon(<><rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" /></>) },
  { to: "/badge", label: "Carte de service PVC", title: "Carte de service PVC (CR80)", section: "Identité & cartes", icon: icon(<><rect x="4" y="3" width="16" height="18" rx="2" /><circle cx="12" cy="10" r="2.5" /><path d="M8 17c.8-1.8 2.2-2.5 4-2.5s3.2.7 4 2.5" /></>) },
  { to: "/carte-visite", label: "Carte de visite", title: "Carte de visite corporate", section: "Identité & cartes", icon: icon(<><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M6 10h6M6 14h4M16 11h2" /></>) },
  { to: "/certificat", label: "Certificat 3D & macaron", title: "Certificat sanitaire 3D & macaron", section: "Opérations terrain", icon: icon(<><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="M9 12l2 2 4-4" /></>) },
  { to: "/ordre-mission", label: "Ordre de mission", title: "Ordre de mission A4", section: "Opérations terrain", icon: icon(<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="8" y1="13" x2="16" y2="13" /><line x1="8" y1="17" x2="13" y2="17" /></>) },
  { to: "/intervention", label: "Fiche d'intervention", title: "Fiche d'intervention terrain", section: "Opérations terrain", icon: icon(<path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />) },
  { to: "/registre", label: "Registre des documents", title: "Registre des documents", section: "Opérations terrain", icon: icon(<><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" /></>) },
  { to: "/kit", label: "Kit digital & WhatsApp", title: "Kit digital & WhatsApp Business", section: "Communication & base", icon: icon(<><rect x="3" y="4" width="18" height="16" rx="2" /><polyline points="3 7 12 13 21 7" /></>) },
  { to: "/agents", label: "Base agents & planche A4", title: "Base agents & planche A4", section: "Communication & base", icon: icon(<><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>) },
  { to: "/parametres", label: "Paramètres", title: "Paramètres officiels", section: "Direction générale", directionOnly: true, icon: icon(<><circle cx="12" cy="12" r="3" /><path d="M12 1v3M12 20v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M1 12h3M20 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></>) },
  { to: "/audit", label: "Journal d'audit", title: "Journal d'audit & vérifications", section: "Direction générale", directionOnly: true, icon: icon(<><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></>) },
];

export function visibleNav(isDirection: boolean): NavItem[] {
  return NAV.filter((n) => !n.directionOnly || isDirection);
}
