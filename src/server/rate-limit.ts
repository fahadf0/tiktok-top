import { headers } from "next/headers";
import { db } from "./db";
import { env } from "./env";

/** Fixed window counter in Postgres, shared by every server instance. */
export async function allow(name: string, id: string, max: number, windowSeconds: number): Promise<boolean> {
  const key = `app:${name}:${id}`;
  const now = Date.now();
  const cutoff = now - windowSeconds * 1000;
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("id", "key", "count", "lastRequest")
    VALUES (${crypto.randomUUID()}, ${key}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."lastRequest" < ${cutoff} THEN 1 ELSE "RateLimit"."count" + 1 END,
      "lastRequest" = CASE WHEN "RateLimit"."lastRequest" < ${cutoff} THEN ${now} ELSE "RateLimit"."lastRequest" END
    RETURNING "count"`;
  return (rows[0]?.count ?? 0) <= max;
}

export async function clientIp(): Promise<string> {
  const value = (await headers()).get(env().TRUSTED_IP_HEADER);
  return value?.split(",")[0]?.trim() || "unknown";
}
