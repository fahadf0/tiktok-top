import { execFileSync } from "node:child_process";

/**
 * Runs before each Vercel production build: creates or updates the tables,
 * fills an empty catalogue, and makes the first admin from ADMIN_EMAIL and
 * ADMIN_PASSWORD. Safe to repeat. Preview builds never touch the database.
 */
async function main() {
  if (process.env.VERCEL_ENV !== "production") return console.log("Setup skipped: not a production build.");
  // The first deployment happens before the database is connected.
  if (!process.env.DATABASE_URL) return console.log("Setup skipped: connect a database, then redeploy.");

  const run = (...args: string[]) => execFileSync("npx", args, { stdio: "inherit" });
  run("prisma", "generate");
  run("prisma", "migrate", "deploy");
  run("tsx", "prisma/seed.ts");

  const { db } = await import("../src/server/db");
  const admins = await db.user.count({ where: { role: "ADMIN" } });
  await db.$disconnect();
  if (admins > 0) return console.log("An admin already exists; ADMIN_EMAIL and ADMIN_PASSWORD are ignored.");
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) return console.log("No admin yet: set ADMIN_EMAIL and ADMIN_PASSWORD, then redeploy.");
  run("tsx", "scripts/create-admin.ts");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
