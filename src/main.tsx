import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/montserrat/600.css";
import "@fontsource/montserrat/700.css";
import "@fontsource/montserrat/800.css";
import "@fontsource/montserrat/900.css";
import "./index.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { DesignNotice } from "./DesignNotice.tsx";

const root = createRoot(document.getElementById("root")!);

// La plateforme « brand » est en conception dans GIS Connect : aucun accès avant sa mise en ligne.
// Le studio n'est construit que si VITE_PLATFORM_STATUS vaut « active » au build ; sinon,
// Vite élimine cette branche et aucun code du studio n'est publié.
if (import.meta.env.VITE_PLATFORM_STATUS === "active") {
  void import("./studioEntry.tsx").then(({ mountStudio }) => mountStudio(root));
} else {
  root.render(
    <StrictMode>
      <DesignNotice />
    </StrictMode>,
  );
}
