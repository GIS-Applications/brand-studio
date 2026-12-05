/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { buildHeadersFile } from "./build/headers.ts";

const REQUIRED = ["VITE_CONNECT_URL", "VITE_CONNECT_PUBLISHABLE_KEY", "VITE_FUNCTIONS_URL"] as const;

/** Écrit dist/_headers (CSP + HSTS) pour Cloudflare Pages. */
function cloudflareHeaders(env: Record<string, string>): Plugin {
  return {
    name: "gis-cloudflare-headers",
    apply: "build",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "_headers", source: buildHeadersFile(env) });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), "VITE_"), ...pickEnv(process.env) };
  if (mode === "production") {
    const missing = REQUIRED.filter((k) => !env[k]);
    if (missing.length) {
      throw new Error(`Variables manquantes pour le build : ${missing.join(", ")} (voir .env.example).`);
    }
  }
  return {
    plugins: [react(), cloudflareHeaders(env)],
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
