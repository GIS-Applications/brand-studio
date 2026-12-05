import { lazy, Suspense, type ReactNode } from "react";
import { Link, Route, Routes } from "react-router-dom";
import { StudioLayout } from "./components/Layout.tsx";
import { Notice, Spinner, ToastProvider } from "./components/ui.tsx";
import { LoginPage } from "./pages/LoginPage.tsx";
import { SessionProvider, useSession } from "./session/SessionProvider.tsx";

// Portail public : chargé sans le client d'authentification.
const VerifyHome = lazy(() => import("./public/VerifyHome.tsx"));
const VerifyBadgePage = lazy(() => import("./public/VerifyBadgePage.tsx"));
const VerifyDocumentPage = lazy(() => import("./public/VerifyDocumentPage.tsx"));

const DashboardPage = lazy(() => import("./pages/DashboardPage.tsx"));
const BadgePage = lazy(() => import("./pages/BadgePage.tsx"));
const BusinessCardPage = lazy(() => import("./pages/BusinessCardPage.tsx"));
const CertificatePage = lazy(() => import("./pages/CertificatePage.tsx"));
const MissionPage = lazy(() => import("./pages/MissionPage.tsx"));
const InterventionPage = lazy(() => import("./pages/InterventionPage.tsx"));
const RegistryPage = lazy(() => import("./pages/RegistryPage.tsx"));
const KitPage = lazy(() => import("./pages/KitPage.tsx"));
const StaffPage = lazy(() => import("./pages/StaffPage.tsx"));
const SettingsPage = lazy(() => import("./pages/SettingsPage.tsx"));
const AuditPage = lazy(() => import("./pages/AuditPage.tsx"));

function Loading() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center gap-2 text-xs text-slate-500">
      <Spinner /> Chargement…
    </div>
  );
}

function StudioGate() {
  const { status } = useSession();
  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loading />
      </div>
    );
  }
  if (status === "signed-out") return <LoginPage />;
  return <StudioLayout />;
}

function DirectionOnly({ children }: { children: ReactNode }) {
  const { isDirection } = useSession();
  if (!isDirection) return <Notice tone="warn">Cette page est réservée à la Direction générale.</Notice>;
  return <>{children}</>;
}

function NotFound() {
  return (
    <div className="mx-auto max-w-md space-y-3 p-8 text-center">
      <h1 className="font-display text-lg font-bold text-gisNavy">Page introuvable</h1>
      <Link to="/" className="text-xs font-semibold text-gisNavy underline">
        Retour au studio
      </Link>
    </div>
  );
}

export function App() {
  return (
    <ToastProvider>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/verifier" element={<VerifyHome />} />
          <Route path="/verifier/badge/:matricule" element={<VerifyBadgePage />} />
          <Route path="/verifier/document" element={<VerifyDocumentPage />} />
          <Route
            element={
              <SessionProvider>
                <StudioGate />
              </SessionProvider>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="badge" element={<BadgePage />} />
            <Route path="carte-visite" element={<BusinessCardPage />} />
            <Route path="certificat" element={<CertificatePage />} />
            <Route path="ordre-mission" element={<MissionPage />} />
            <Route path="intervention" element={<InterventionPage />} />
            <Route path="registre" element={<RegistryPage />} />
            <Route path="kit" element={<KitPage />} />
            <Route path="agents" element={<StaffPage />} />
            <Route path="parametres" element={<DirectionOnly><SettingsPage /></DirectionOnly>} />
            <Route path="audit" element={<DirectionOnly><AuditPage /></DirectionOnly>} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </ToastProvider>
  );
}
