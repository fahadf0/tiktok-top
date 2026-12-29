import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

/** Runs against a production build: `npm run build` first. Uses the database in .env. */
const PORT = 3100;
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  timeout: 45_000,
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure", launchOptions: { executablePath: process.env.CHROMIUM_PATH } },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /pages/ },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    env: { APP_URL: `http://localhost:${PORT}`, PAYMENT_PROVIDER: "sandbox", ALLOW_SANDBOX: "true" },
  },
});
