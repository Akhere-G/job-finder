import { defineConfig, devices } from "@playwright/test";
import { EMAIL_OUTBOX_PATH } from "./e2e/email-outbox";

const isCi = Boolean(process.env.CI);
const e2eDatabaseUrl = process.env.E2E_DATABASE_URL;
const port = 3100;
const baseURL = `http://localhost:${port}`;
const bedrockPort = 3101;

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
    env: {
      ...(e2eDatabaseUrl ? { DATABASE_URL: e2eDatabaseUrl } : {}),
      RATE_LIMIT_SECRET: "playwright-fixture-key-not-a-secret",
      RATE_LIMIT_TRUSTED_HOPS: "1",
      UPSTASH_REDIS_REST_URL: "https://127.0.0.1:1",
      UPSTASH_REDIS_REST_TOKEN: "playwright-fixture-token",
      BETTER_AUTH_SECRET: "playwright-fixture-auth-key-not-a-secret",
      UNSUBSCRIBE_SECRET: "playwright-fixture-unsubscribe-key-not-secret",
      BETTER_AUTH_URL: baseURL,
      GOOGLE_CLIENT_ID: "playwright-fixture-google-client-id",
      GOOGLE_CLIENT_SECRET: "playwright-fixture-google-client-secret",
      RESEND_API_KEY: "playwright-fixture-resend-key",
      EMAIL_FROM: "BuzzScout <noreply@example.invalid>",
      E2E_EMAIL_OUTBOX: EMAIL_OUTBOX_PATH,
      CV_IMPORT_ENABLED: "true",
      E2E_BEDROCK_PORT: String(bedrockPort),
      AWS_ENDPOINT_URL_BEDROCK_RUNTIME: `http://127.0.0.1:${bedrockPort}`,
      AWS_ACCESS_KEY_ID: "playwright-fixture-access-key",
      AWS_SECRET_ACCESS_KEY: "playwright-fixture-secret-key",
      NODE_OPTIONS: [
        process.env.NODE_OPTIONS,
        "--require=./e2e/upstash-fixture.cjs",
        "--require=./e2e/auth-providers-fixture.cjs",
        "--require=./e2e/bedrock-fixture.cjs",
      ]
        .filter(Boolean)
        .join(" "),
    },
    reuseExistingServer: false,
  },
});
