import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

/**
 * Browser checks against the real `relay` binary (build it first: `make build`).
 * Playwright starts it on a private port with a throwaway data directory.
 * RELAY_E2E_URL targets an already running service instead. RELAY_E2E_CHANNEL=chrome uses an installed Chrome.
 */
const port = Number(process.env.RELAY_E2E_PORT ?? 7795);
const home = mkdtempSync(join(tmpdir(), "relay-e2e-"));
const external = process.env.RELAY_E2E_URL;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  reporter: [["list"]],
  use: {
    baseURL: external ?? `http://127.0.0.1:${port}`,
    ...(process.env.RELAY_E2E_CHANNEL ? { channel: process.env.RELAY_E2E_CHANNEL } : {}),
    viewport: { width: 1280, height: 800 },
    trace: "retain-on-failure",
  },
  webServer: external
    ? undefined
    : {
        command: "../../bin/relay start --foreground",
        url: `http://127.0.0.1:${port}/api/healthz`,
        reuseExistingServer: false,
        env: { RELAY_HOME: home, RELAY_ADDR: `127.0.0.1:${port}`, RELAY_DEV: "1", RELAY_MOCK_PACE: "0.15" },
      },
});
