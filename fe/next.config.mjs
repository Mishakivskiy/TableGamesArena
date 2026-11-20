import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import nextEnv from "@next/env";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const { loadEnvConfig } = nextEnv;

// Monorepo: single source of truth is the repo-root `.env`.
// Next's built-in loader only looks inside `fe/`, so we load the root file
// here and re-expose NEXT_PUBLIC_* via `env` (required for client + middleware).
const feDir = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(feDir, "..");
loadEnvConfig(rootDir, process.env.NODE_ENV !== "production");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL ?? "",
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL ?? "",
    NEXT_PUBLIC_WS_URL: process.env.NEXT_PUBLIC_WS_URL ?? "",
  },
};

initOpenNextCloudflareForDev();

export default nextConfig;
