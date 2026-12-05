import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useSession } from "../session/SessionProvider.tsx";
import { GisLogo } from "../templates/BrandMarks.tsx";
import { visibleNav } from "./nav.tsx";

export function StudioLayout() {
  const { user, brand, isDirection, signOut } = useSession();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const items = visibleNav(isDirection);
  const current = items.find((n) => (n.to === "/" ? location.pathname === "/" : location.pathname.startsWith(n.to)));
  const sections = [...new Set(items.map((i) => i.section))];

  return (
    <div className="flex min-h-screen w-full">
      <aside className={`no-print fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="w-36">
            <GisLogo brand={brand} />
          </div>
          <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden" aria-label="Fermer le menu">
            ✕
          </button>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3 text-sm" aria-label="Navigation du studio">
          {sections.map((section) => (
            <div key={section}>
              <div className="px-3 pb-1.5 pt-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">{section}</div>
              {items
                .filter((i) => i.section === section)
                .map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === "/"}
                    onClick={() => setOpen(false)}
                    className={({ isActive }) => `nav-item flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-slate-700 hover:bg-slate-100 ${isActive ? "active" : ""}`}
                  >
                    {item.icon}
                    {item.label}
                  </NavLink>
                ))}
            </div>
          ))}
        </nav>
        <div className="space-y-2 border-t border-slate-200 p-3 text-xs">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="truncate font-semibold text-slate-800">{user?.name}</div>
            <div className="text-[11px] text-slate-500">{isDirection ? "Direction générale" : "Opérateur"} · GIS Connect</div>
          </div>
          <a href="/verifier" target="_blank" rel="noopener" className="block rounded-lg border border-slate-200 px-3 py-2 text-center font-semibold text-gisNavy hover:bg-slate-50">
            Portail de vérification ↗
          </a>
          <button type="button" onClick={() => void signOut()} className="w-full rounded-lg bg-gisNavy px-3 py-2 font-semibold text-white hover:bg-gisNavyDark">
            Se déconnecter
          </button>
        </div>
      </aside>

      {open ? <div className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden="true" /> : null}

      <div className="flex min-w-0 flex-1 flex-col lg:ml-64">
        <header className="no-print sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:px-6">
          <button type="button" onClick={() => setOpen(true)} className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Ouvrir le menu">
            ☰
          </button>
          <h1 className="truncate font-display text-base font-bold text-slate-900">{current?.title ?? "GIS Brand & Print Studio"}</h1>
        </header>
        <main className="flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
