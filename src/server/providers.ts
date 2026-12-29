import { ApiError, callApi, logApi } from "./api-log";
import { sandboxAllowed } from "./env";
import { adsCredentials } from "./settings";

export type Submission = {
  orderId: string;
  orderNumber: string;
  providerServiceId: string | null;
  username: string;
  postUrl: string | null;
  quantity: number;
  budget: number;
  currency: string;
};

export type SyncResult = { status: string; completed?: boolean; metrics?: Record<string, string | number> };

export type FulfillmentProvider = {
  id: string;
  nameAr: string;
  nameEn: string;
  /** Absent: the team carries the order out and links the reference by hand. */
  submit?: (s: Submission) => Promise<{ externalId: string; status?: string; raw: unknown }>;
  sync?: (o: { externalId: string; orderId: string; since: Date }) => Promise<SyncResult>;
  test?: () => Promise<{ name: string; status: string; balance?: string; currency?: string }>;
};

// ---------------------------------------------------------------------------
// TikTok API for Business v1.3. Paths, parameters and the Access-Token header
// follow TikTok's own SDK (github.com/tiktok/tiktok-business-api-sdk).
// Campaigns are created in Ads Manager and linked here; this reads them back.
// ---------------------------------------------------------------------------
const ADS_BASE = "https://business-api.tiktok.com/open_api/v1.3";

type Envelope<D> = { code: number; message: string; request_id?: string; data?: D };

async function ads<D>(operation: string, path: string, params: Record<string, unknown>, orderId?: string): Promise<D> {
  const { token } = await adsCredentials();
  if (!token) throw new ApiError("TikTok Ads access token is not set", false);
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) query.set(k, typeof v === "string" ? v : JSON.stringify(v));
  const body = await callApi<Envelope<D>>({
    provider: "tiktok_ads",
    operation,
    url: `${ADS_BASE}${path}?${query}`,
    headers: { "Access-Token": token },
    orderId,
  });
  // TikTok answers HTTP 200 with a non-zero code on errors.
  if (body.code !== 0 || !body.data) {
    const message = `TikTok ${body.code}: ${body.message}`;
    await logApi({ provider: "tiktok_ads", operation, ok: false, error: message, orderId, response: { request_id: body.request_id } });
    throw new ApiError(message, false);
  }
  return body.data;
}

async function advertiser(): Promise<string> {
  const { advertiserId } = await adsCredentials();
  if (!advertiserId) throw new ApiError("TikTok advertiser ID is not set", false);
  return advertiserId;
}

const METRICS = ["spend", "impressions", "clicks", "video_play_actions", "reach"];
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

const tiktokAds: FulfillmentProvider = {
  id: "tiktok_ads",
  nameAr: "إعلانات TikTok",
  nameEn: "TikTok Ads",
  async test() {
    const data = await ads<{ list?: { name?: string; status?: string; balance?: number | string; currency?: string }[] }>(
      "advertiser.info",
      "/advertiser/info/",
      { advertiser_ids: [await advertiser()] },
    );
    const a = data.list?.[0];
    if (!a) throw new ApiError("TikTok returned no advertiser for this ID", false);
    return { name: a.name ?? "", status: a.status ?? "", balance: a.balance == null ? undefined : String(a.balance), currency: a.currency };
  },
  async sync({ externalId, orderId, since }) {
    const advertiser_id = await advertiser();
    const found = await ads<{ list?: { campaign_id: string; operation_status?: string; secondary_status?: string }[] }>(
      "campaign.get",
      "/campaign/get/",
      { advertiser_id, filtering: { campaign_ids: [externalId] } },
      orderId,
    );
    const campaign = found.list?.find((c) => c.campaign_id === externalId);
    if (!campaign) throw new ApiError(`Campaign ${externalId} was not found in this ad account`, false);

    // Daily reports cover at most 30 days per request, so ask for the latest window.
    const end = new Date();
    const start = new Date(Math.max(since.getTime(), end.getTime() - 29 * 86_400_000));
    const report = await ads<{ list?: { metrics: Record<string, string> }[] }>(
      "report.integrated",
      "/report/integrated/get/",
      {
        advertiser_id,
        report_type: "BASIC",
        data_level: "AUCTION_CAMPAIGN",
        dimensions: ["campaign_id"],
        metrics: METRICS,
        filtering: [{ field_name: "campaign_ids", filter_type: "IN", filter_value: JSON.stringify([externalId]) }],
        start_date: isoDay(start),
        end_date: isoDay(end),
      },
      orderId,
    );
    return {
      status: campaign.secondary_status ?? campaign.operation_status ?? "UNKNOWN",
      metrics: { ...(report.list?.[0]?.metrics ?? {}), from: isoDay(start), to: isoDay(end) },
    };
  },
};

const manual: FulfillmentProvider = { id: "manual", nameAr: "تنفيذ يدوي", nameEn: "Handled by the team" };

/**
 * Stand-in for a provider with automatic ordering. It lets the whole pipeline
 * (send, refusal, timeout, retry, sync) be exercised without a real account.
 * The service's provider ID picks the behaviour: "ok", "refuse" or "timeout".
 */
const sandbox: FulfillmentProvider = {
  id: "sandbox",
  nameAr: "مزود تجريبي",
  nameEn: "Sandbox",
  async submit(s) {
    if (!sandboxAllowed()) throw new ApiError("The sandbox provider is off in production", false);
    const mode = s.providerServiceId ?? "ok";
    const ok = mode === "ok";
    const raw = ok ? { reference: `SBX-${s.orderNumber}` } : { error: mode };
    await logApi({ provider: "sandbox", operation: "submit", orderId: s.orderId, request: s, response: raw, ok, error: ok ? undefined : mode });
    if (mode === "refuse") throw new ApiError("Sandbox refused the order", false, 400);
    if (!ok) throw new ApiError("Sandbox timed out", true);
    return { externalId: raw.reference!, status: "accepted", raw };
  },
  async sync({ externalId, orderId }) {
    await logApi({ provider: "sandbox", operation: "status", orderId, ok: true, response: { externalId, status: "done" } });
    return { status: "done", completed: true };
  },
  async test() {
    return { name: "Sandbox", status: "OK", balance: "0", currency: "SAR" };
  },
};

const registry: Record<string, FulfillmentProvider> = { manual, tiktok_ads: tiktokAds, sandbox };

export function provider(id: string): FulfillmentProvider {
  const found = registry[id];
  if (!found) throw new Error(`Unknown fulfilment provider: ${id}`);
  return found;
}

export function providerChoices(): FulfillmentProvider[] {
  return Object.values(registry).filter((p) => p.id !== "sandbox" || sandboxAllowed());
}
