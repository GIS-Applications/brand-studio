/// <reference types="vitest/config" />
import { readFileSync } from "node:fs";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { assertCspAllows } from "./build/headers.ts";

const REQUIRED = ["VITE_CONNECT_URL", "VITE_CONNECT_PUBLISHABLE_KEY", "VITE_FUNCTIONS_URL"] as const;

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), "VITE_"), ...pickEnv(process.env) };
  // Plateforme en conception (défaut) : seule la page « En conception » est construite,
  // sans configuration Supabase.
  const active = env.VITE_PLATFORM_STATUS === "active";
  if (mode === "production" && active) {
    const missing = REQUIRED.filter((k) => !env[k]);
    if (missing.length) {
      throw new Error(`Variables manquantes pour le build : ${missing.join(", ")} (voir .env.example).`);
    }
    // public/_headers est copié tel quel dans dist/ : sa CSP doit couvrir les hôtes configurés.
    assertCspAllows(readFileSync(new URL("./public/_headers", import.meta.url), "utf8"), env);
  }
  return {
    plugins: [react()],
    build: {
      target: "es2022",
      sourcemap: false,
      chunkSizeWarningLimit: 900,
    },
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test/setup.ts"],
      include: ["src/**/*.test.{ts,tsx}", "build/**/*.test.ts"],
      env: {
        VITE_CONNECT_URL: "https://connect.example.supabase.co",
        VITE_CONNECT_PUBLISHABLE_KEY: "sb_publishable_test",
        VITE_FUNCTIONS_URL: "https://functions.example.supabase.co/functions/v1",
        VITE_PUBLIC_APP_URL: "https://studio.gis.test",
      },
    },
  };
});

function pickEnv(source: NodeJS.ProcessEnv): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(source)) if (k.startsWith("VITE_") && v) out[k] = v;
  return out;
}
