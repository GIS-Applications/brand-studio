/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CONNECT_URL: string;
  readonly VITE_CONNECT_PUBLISHABLE_KEY: string;
  readonly VITE_FUNCTIONS_URL: string;
  readonly VITE_PUBLIC_APP_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
