/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CONNECT_URL: string;
  readonly VITE_CONNECT_PUBLISHABLE_KEY: string;
  readonly VITE_FUNCTIONS_URL: string;
  readonly VITE_PUBLIC_APP_URL?: string;
  /** « active » : studio complet. Absent ou autre valeur : page « En conception ». */
  readonly VITE_PLATFORM_STATUS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
