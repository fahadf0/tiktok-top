import { z } from "zod";

const blank = (v: unknown) => (v === "" ? undefined : v);
const optional = z.preprocess(blank, z.string().trim().optional());

/** Vercel knows its own address, so APP_URL is only needed there for a custom setup. */
function vercelUrl(): string | undefined {
  const host = process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL;
  return host ? `https://${host}` : undefined;
}

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  APP_URL: z.preprocess((v) => blank(v) ?? vercelUrl(), z.url()).transform((v) => v.replace(/\/+$/, "")),
  BETTER_AUTH_SECRET: z.string().min(32),
  /** 32 bytes, base64. Encrypts provider keys and TikTok tokens at rest. */
  ENCRYPTION_KEY: z.string().refine((v) => Buffer.from(v, "base64").length === 32, "must be 32 bytes in base64"),
  CRON_SECRET: z.string().min(16),
  CURRENCY: z.preprocess(blank, z.string().regex(/^[A-Z]{3}$/).default("SAR")),
  PAYMENT_PROVIDER: z.preprocess(blank, z.enum(["tap", "sandbox"]).default("tap")),
  /** The sandbox takes no money, so a production build refuses it unless told otherwise. */
  ALLOW_SANDBOX: optional,
  TAP_SECRET_KEY: optional,
  TIKTOK_CLIENT_KEY: optional,
  TIKTOK_CLIENT_SECRET: optional,
  TIKTOK_ADS_ACCESS_TOKEN: optional,
  TIKTOK_ADS_ADVERTISER_ID: optional,
  SMTP_URL: optional,
  MAIL_FROM: optional,
  TRUSTED_IP_HEADER: z.preprocess(blank, z.string().default("x-forwarded-for")),
});

export type Env = z.infer<typeof schema>;
let cached: Env | undefined;

/** Read lazily: `next build` must not need production secrets. */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const names = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment settings: ${names}`);
  }
  return (cached = parsed.data);
}

export function sandboxAllowed(): boolean {
  return process.env.NODE_ENV !== "production" || env().ALLOW_SANDBOX === "true";
}
