import { defineConfig, devices } from "@playwright/test";

// Admin E2E: the real website + portal + admin in Chrome, against a running API.
//   pnpm test:e2e
// Needs: the website on E2E_BASE_URL (default http://localhost:3000) and the API on E2E_API_URL
// (default http://localhost:5000/api), started with NODE_ENV=test (emails stay in memory, no rate limits)
// on a throwaway database with a super admin: E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD.
// Uses the installed Google Chrome (GitHub's machines have it): nothing to download.

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]] : "list",
  outputDir: "test-results",
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://localhost:3000",
    channel: "chrome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    { name: "computer", use: { ...devices["Desktop Chrome"], channel: "chrome", viewport: { width: 1440, height: 900 }, storageState: "e2e/.auth/admin.json" }, dependencies: ["setup"], testIgnore: /phone\.spec\.ts/ },
    { name: "phone", use: { ...devices["Pixel 7"], channel: "chrome", storageState: "e2e/.auth/admin.json" }, dependencies: ["setup"], testMatch: /phone\.spec\.ts/ },
  ],
});
