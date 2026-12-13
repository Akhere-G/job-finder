import { defineConfig, devices } from "@playwright/test";

const isCi = Boolean(process.env.CI);
const e2eDatabaseUrl = process.env.E2E_DATABASE_URL;
const port = e2eDatabaseUrl ? 3100 : 3000;
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "./e2e",
  globalSetup: e2eDatabaseUrl ? "./e2e/seed-database.ts" : undefined,
  fullyParallel: true,
  forbidOnly: isCi,
  retries: isCi ? 2 : 0,
  workers: isCi ? 1 : undefined,
  reporter: isCi ? [["github"], ["html", { open: "never" }]] : "html",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"] },
    },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
    },
  ],
  webServer: {
    command: `npm run ${isCi || e2eDatabaseUrl ? "start" : "dev"} -- --port ${port}`,
    url: baseURL,
    env: e2eDatabaseUrl ? { DATABASE_URL: e2eDatabaseUrl } : undefined,
    reuseExistingServer: !isCi && !e2eDatabaseUrl,
  },
});
