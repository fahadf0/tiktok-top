import { db } from "./db";
import { decrypt, encrypt } from "./crypto";
import { env } from "./env";

export const DEFAULTS = {
  brandAr: "رواج",
  brandEn: "Rawaj",
  supportEmail: "",
} as const;
export type PublicSettings = { [K in keyof typeof DEFAULTS]: string };

export async function publicSettings(): Promise<PublicSettings> {
  const rows = await db.setting.findMany({ where: { key: { in: Object.keys(DEFAULTS) }, encrypted: false } });
  const saved = Object.fromEntries(rows.filter((r) => r.value !== "").map((r) => [r.key, r.value]));
  return { ...DEFAULTS, ...saved };
}

export async function saveSetting(key: string, value: string, secret = false) {
  const data = { value: secret ? encrypt(value) : value, encrypted: secret };
  await db.setting.upsert({ where: { key }, create: { key, ...data }, update: data });
}

export async function clearSetting(key: string) {
  await db.setting.deleteMany({ where: { key } });
}

async function read(key: string): Promise<string | undefined> {
  const row = await db.setting.findUnique({ where: { key } });
  if (!row) return undefined;
  return row.encrypted ? decrypt(row.value) : row.value;
}

export type Source = "env" | "admin" | "none";

/** Environment settings win over what the admin saved in the dashboard. */
export async function adsCredentials() {
  const e = env();
  const token = e.TIKTOK_ADS_ACCESS_TOKEN ?? (await read("tiktokAdsToken"));
  const advertiserId = e.TIKTOK_ADS_ADVERTISER_ID ?? (await read("tiktokAdsAdvertiserId"));
  const tokenSource: Source = e.TIKTOK_ADS_ACCESS_TOKEN ? "env" : token ? "admin" : "none";
  const idSource: Source = e.TIKTOK_ADS_ADVERTISER_ID ? "env" : advertiserId ? "admin" : "none";
  return { token, advertiserId, tokenSource, idSource };
}
