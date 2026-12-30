import { defineConfig, devices } from "@playwright/test";
import { PAGE } from "anchor-integration/shared/endpoints";

// The servers in Docker must already run: `pnpm test:integration` starts them.
export default defineConfig({
  testDir: "specs",
  outputDir: "../.artifacts/integration-results",
  forbidOnly: process.env.CI !== undefined,
  timeout: 30_000,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: PAGE,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium" }],
  webServer: {
    command: "pnpm page",
    url: `${PAGE}/keycloak/`,
    reuseExistingServer: process.env.CI === undefined,
    timeout: 60_000,
  },
});
