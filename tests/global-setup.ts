import { execFileSync } from "node:child_process";

export default function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgresql://app:app@localhost:5432/app_test";
  // The tests empty every table, so refuse anything that is not clearly a test database.
  if (!new URL(url).pathname.endsWith("_test")) throw new Error("The test database name must end in _test");
  execFileSync("npx", ["prisma", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}
