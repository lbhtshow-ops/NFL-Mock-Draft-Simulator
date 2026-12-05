import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { Agent as HttpAgent } from "node:http";
import path from "node:path";

const UNWATCHED_ROOT_DIRS = /^(data|staging|dist|supabase|P27_HCFIT_DATA_[^/]*)(\/|$)/;

// https://vite.dev/config/
export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const proxyTarget =
    env.VITE_API_PROXY_TARGET ||
    env.VITE_API_URL ||
    "https://lbht-mds-api.onrender.com";
  const proxyHost = new URL(proxyTarget).hostname.toLowerCase();
  const localProxy = proxyHost === "127.0.0.1" || proxyHost === "localhost" || proxyHost === "::1";
  if (command === "serve" && !localProxy && env.VITE_ALLOW_REMOTE_API_MUTATION !== "true") {
    throw new Error(
      `Local mutation testing is blocked because VITE_API_PROXY_TARGET resolves to remote host ${proxyHost}. ` +
      "Set VITE_API_PROXY_TARGET to a verified localhost backend."
    );
  }

  return {
    plugins: [react()],
    // BETA-13: the project root also holds ~1,600 cached research HTML pages and ~15,000 staging files.
    // Without explicit entries the dependency scanner treats every .html file as an app entry, and the
    // watcher crawls every file; together they stalled the dev server for minutes before the first page.
    optimizeDeps: { entries: ["index.html"] },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            const normalized = id.replaceAll("\\", "/");
            if (normalized.includes("/teamOrganization/2026/")) return "nfl-team-organization-2026";
            if (normalized.includes("/engines/tradeIntelligence/")) return "mds-trade-intelligence";
            if (normalized.includes("/prospectCatalog/generated/")) return "prospect-intelligence-snapshots";
            return undefined;
          },
        },
      },
    },
    server: {
      // Only the frontend root's own data/staging/build folders are skipped; src/data (application code) stays watched.
      watch: { ignored: [(file) => UNWATCHED_ROOT_DIRS.test(path.relative(process.cwd(), file).replaceAll("\\", "/"))] },
      proxy: {
        "/api": {
          target: proxyTarget,
          changeOrigin: true,
          // The functional-test backend is plain HTTP on a verified loopback
          // address. Enabling TLS verification for that target can leave the
          // Vite proxy response pending even after upstream returns HTTP 200.
          secure: !localProxy,
          agent: localProxy ? new HttpAgent({ keepAlive: false }) : undefined,
          rewrite: (path) => path.replace(/^\/api/, ""),
        },
      },
    },
  };
});
