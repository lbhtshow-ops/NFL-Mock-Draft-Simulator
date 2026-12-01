import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { Agent as HttpAgent } from "node:http";

// https://vite.dev/config/
export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const proxyTarget =
    env.VITE_API_PROXY_TARGET ||
    env.VITE_API_URL ||
    "https://nfl-mock-draft-simulator-5q81.onrender.com";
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
