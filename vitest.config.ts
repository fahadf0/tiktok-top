import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: "tests/global-setup.ts",
    // Integration tests share one database.
    fileParallelism: false,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgresql://app:app@localhost:5432/app_test",
      APP_URL: "https://shop.test",
      BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-test",
      ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
      CRON_SECRET: "test-cron-secret-test",
      CURRENCY: "SAR",
      PAYMENT_PROVIDER: "tap",
      TAP_SECRET_KEY: "sk_test_unit",
    },
  },
});
