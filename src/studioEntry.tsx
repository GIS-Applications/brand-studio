// Point d'entrée du studio complet, chargé seulement si la plateforme est active
// (VITE_PLATFORM_STATUS=active au build). Sinon, ce module n'est même pas émis.

import { StrictMode } from "react";
import type { Root } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App.tsx";
import { legacyRedirectTarget } from "./lib/urls.ts";

export function mountStudio(root: Root): void {
  // Ancien portail « #verifier?matricule=… » (QR déjà imprimés) → nouvelle route.
  const legacy = legacyRedirectTarget(window.location.hash);
  if (legacy) window.history.replaceState(null, "", legacy);

  root.render(
    <StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StrictMode>,
  );
}
