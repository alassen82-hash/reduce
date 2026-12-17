import { defineConfig, devices } from "@playwright/test";
import path from "node:path";

const PORT = 3100;
const baseURL = `http://127.0.0.1:${PORT}`;
// e2e runs against a production build with its own throwaway data folder
export const E2E_DATA_DIR = path.join(__dirname, ".e2e-data");

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  globalSetup: "./tests/e2e/global-setup.ts",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "mobile-chromium", use: { ...devices["Pixel 7"], viewport: { width: 360, height: 740 } } },
    { name: "mobile-webkit", use: { ...devices["iPhone 15"], viewport: { width: 360, height: 740 } } },
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: {
    command: `npx next start -H 127.0.0.1 -p ${PORT}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATA_DIR: E2E_DATA_DIR,
      E2E_FAKE_IMPORT: "1",
    },
  },
});
