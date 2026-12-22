import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { themeScript } from "./packages/ui/src/lib/theme-script.ts";

export default defineConfig({
  resolve: { alias: { "@ui": fileURLToPath(new URL("./packages/ui/src", import.meta.url)), "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    port: 4401,
    strictPort: true,
    // The Relay service owns /api (including the WebSocket); cookies stay same-origin in development.
    proxy: { "/api": { target: process.env.RELAY_API_URL ?? "http://127.0.0.1:4402", changeOrigin: false, ws: true } },
  },
  plugins: [tailwindcss(), react(), { name: "relay-theme-script", generateBundle() { this.emitFile({ type: "asset", fileName: "theme-init.js", source: themeScript }); }, configureServer(server) { server.middlewares.use("/theme-init.js", (_req, res) => { res.setHeader("Content-Type", "text/javascript"); res.end(themeScript); }); }, transformIndexHtml: () => [{ tag: "script", attrs: { src: "/theme-init.js" }, injectTo: "head-prepend" }] }],
  // Node by default (the API-backed tests need its fetch/crypto); a UI test opts in with `// @vitest-environment jsdom`.
  // Whole-page tests are CPU-bound, so a shared runner can push one past the 5s default.
  test: { environment: "node", globals: false, setupFiles: ["./src/setup-tests.ts"], testTimeout: 20_000, include: ["src/**/*.test.{ts,tsx}"] },
});
