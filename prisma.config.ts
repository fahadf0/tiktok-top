import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  // `prisma generate` runs at install time, before DATABASE_URL may exist.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
