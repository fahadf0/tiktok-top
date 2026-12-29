import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { confirmNotSent, dispatch, linkExternal, syncAll, syncOrder } from "@/server/fulfillment";
import { createOrder, setStatusByStaff, type NewOrder } from "@/server/orders";
import { applyTapCharge, capture, handleTapWebhook, reconcilePayments, refund, startCheckout, tapHash, type TapCharge } from "@/server/payments";
import { saveSetting } from "@/server/settings";

type Call = { url: string; method: string; body: any; headers: Record<string, string> };
let calls: Call[] = [];
let respond: (c: Call) => unknown;
class Http {
  constructor(readonly status: number, readonly body: unknown) {}
}

beforeEach(async () => {
  await db.$executeRawUnsafe('TRUNCATE "User","Service","Order","ApiLog","Setting","RateLimit" CASCADE');
  await db.user.create({ data: { id: "u1", name: "Test User", email: "u1@example.com" } });
  calls = [];
  respond = () => {
    throw new Error("unexpected call");
  };
  vi.stubGlobal("fetch", async (url: string | URL, init: RequestInit = {}) => {
    const c: Call = { url: String(url), method: init.method ?? "GET", body: typeof init.body === "string" ? JSON.parse(init.body) : null, headers: init.headers as Record<string, string> };
    calls.push(c);
    const r = respond(c);
    return r instanceof Http ? new Response(JSON.stringify(r.body), { status: r.status }) : new Response(JSON.stringify(r));
  });
});
afterEach(() => vi.unstubAllGlobals());
afterAll(() => db.$disconnect());

async function service(over: Record<string, unknown> = {}) {
  return db.service.create({
    data: {
      slug: "svc", category: "VIEWS", nameAr: "خدمة", nameEn: "Service", descriptionAr: "وصف", descriptionEn: "Desc", unitAr: "وحدة", unitEn: "unit",
      unitCost: 2000, unitPrice: 5000, maxQuantity: 10, requiresPost: false, provider: "sandbox", ...over,
    },
  });
}
const input = (over: Partial<NewOrder> = {}): NewOrder => ({ userId: "u1", submissionKey: randomUUID(), serviceSlug: "svc", tiktokUsername: "name", quantity: 2, budget: 0, expectedTotal: 10000, ...over });

async function order(over: Record<string, unknown> = {}) {
  await service(over);
  const r = await createOrder(input());
  if (!r.ok) throw new Error(r.error);
  return db.order.findUniqueOrThrow({ where: { number: r.number } });
}
const reload = (id: string) => db.order.findUniqueOrThrow({ where: { id }, include: { fulfillment: true, payments: true, events: true } });
const addPayment = (orderId: string, ref: string, over = {}) => db.payment.create({ data: { orderId, provider: "tap", providerRef: ref, amount: 10000, currency: "SAR", ...over } });
const charge = (id: string, over: Partial<TapCharge> = {}): TapCharge => ({ id, status: "CAPTURED", amount: 100, currency: "SAR", reference: { gateway: "g1", payment: "p1" }, transaction: { created: "1700000000000" }, ...over });
const signed = (c: TapCharge) => [JSON.stringify(c), tapHash(c, "sk_test_unit")] as const;

describe("creating orders", () => {
  it("creates one order for a form sent twice at once", async () => {
    await service();
    const same = input();
    const results = await Promise.all([createOrder(same), createOrder(same), createOrder(same)]);
    expect(new Set(results.map((r) => r.ok && r.number)).size).toBe(1);
    expect(await db.order.count()).toBe(1);
  });
  it("prices on the server and refuses a stale or forged total", async () => {
    await service();
    expect(await createOrder(input({ expectedTotal: 1 }))).toEqual({ ok: false, error: "priceChanged" });
    expect(await createOrder(input({ quantity: 11 }))).toEqual({ ok: false, error: "quantity" });
  });
  it("checks that the post belongs to the account", async () => {
    await service({ requiresPost: true });
    expect(await createOrder(input())).toEqual({ ok: false, error: "post" });
    expect(await createOrder(input({ postUrl: "https://www.tiktok.com/@other/video/7123456789012345678" }))).toEqual({ ok: false, error: "postOwner" });
  });
  it("refuses a disabled service", async () => {
    await service({ active: false });
    expect(await createOrder(input())).toEqual({ ok: false, error: "service" });
  });
});

describe("payment", () => {
  it("never dispatches before payment", async () => {
    const o = await order();
    expect(await dispatch(o.id)).toBe("skipped");
    await syncAll();
    expect(await linkExternal(o.id, "123", "staff")).toBe(false);
    expect((await reload(o.id)).status).toBe("PENDING_PAYMENT");
  });

  it("opens a Tap checkout with the server's amount, and reuses it", async () => {
    const o = await order();
    respond = () => ({ id: "chg_1", status: "INITIATED", transaction: { url: "https://pay.tap.test/1" } });
    expect(await startCheckout(o.number, "u1", "")).toEqual({ ok: true, url: "https://pay.tap.test/1" });
    expect(await startCheckout(o.number, "u1", "")).toEqual({ ok: true, url: "https://pay.tap.test/1" });
    expect(calls).toHaveLength(1);
    const payment = (await reload(o.id)).payments[0]!;
    expect(calls[0]!.body).toMatchObject({ amount: 100, currency: "SAR", reference: { idempotent: payment.id }, post: { url: "https://shop.test/api/webhooks/tap" } });
    expect(await startCheckout(o.number, "someone-else", "")).toEqual({ ok: false, error: "notPayable" });
    const log = await db.apiLog.findFirstOrThrow();
    expect(JSON.stringify(log)).not.toContain("u1@example.com");
    expect(JSON.stringify(log)).not.toContain("sk_test_unit");
  });

  it("marks paid once for repeated and parallel webhooks, and sends once", async () => {
    const o = await order();
    await addPayment(o.id, "chg_1");
    const [raw, sig] = signed(charge("chg_1"));
    expect(await Promise.all([1, 2, 3, 4].map(() => handleTapWebhook(raw, sig)))).toEqual([200, 200, 200, 200]);
    expect(await handleTapWebhook(raw, sig)).toBe(200);
    const after = await reload(o.id);
    expect(after.status).toBe("IN_PROGRESS");
    expect(after.fulfillment).toMatchObject({ state: "SENT", attempts: 1 });
    expect(after.events.filter((e) => e.to === "PAID")).toHaveLength(1);
    expect(await db.apiLog.count({ where: { provider: "sandbox", operation: "submit" } })).toBe(1);
  });

  it("rejects forged webhooks", async () => {
    const o = await order();
    await addPayment(o.id, "chg_1");
    const [raw] = signed(charge("chg_1"));
    expect(await handleTapWebhook(raw, null)).toBe(401);
    expect(await handleTapWebhook(raw, "00")).toBe(401);
    expect(await handleTapWebhook("{", "00")).toBe(400);
    expect((await reload(o.id)).status).toBe("PENDING_PAYMENT");
  });

  it("does not accept a wrong amount or currency", async () => {
    const o = await order();
    await addPayment(o.id, "chg_1");
    expect(await applyTapCharge(charge("chg_1", { amount: 1 }))).toBe("mismatch");
    expect(await applyTapCharge(charge("chg_1", { currency: "USD" }))).toBe("mismatch");
    expect((await reload(o.id)).paidAt).toBeNull();
  });

  it("flags a second payment instead of losing or reusing it", async () => {
    const o = await order();
    const a = await addPayment(o.id, "chg_1");
    const b = await addPayment(o.id, "chg_2");
    await Promise.all([capture(a.id), capture(b.id)]);
    const after = await reload(o.id);
    expect(after.payments.map((p) => p.surplus).sort()).toEqual([false, true]);
    expect(after.fulfillment!.attempts).toBe(1);
  });

  it("recovers a payment whose creation response was lost", async () => {
    const o = await order();
    respond = () => {
      throw new TypeError("socket closed");
    };
    expect(await startCheckout(o.number, "u1", "")).toEqual({ ok: false, error: "gateway" });
    const p = (await reload(o.id)).payments[0]!;
    expect(p.status).toBe("INITIATED");
    expect(await applyTapCharge(charge("chg_late", { reference: { transaction: p.id } }))).toBe("applied");
    expect((await reload(o.id)).paidAt).not.toBeNull();
  });

  it("finds payments whose webhook never came", async () => {
    const o = await order();
    await addPayment(o.id, "chg_1", { createdAt: new Date(Date.now() - 10 * 60_000) });
    respond = () => charge("chg_1");
    expect(await reconcilePayments()).toEqual({ checked: 1 });
    expect((await reload(o.id)).status).toBe("IN_PROGRESS");
  });

  it("records a declined payment and leaves the order payable", async () => {
    const o = await order();
    await addPayment(o.id, "chg_1");
    await applyTapCharge(charge("chg_1", { status: "DECLINED" }));
    expect(await reload(o.id)).toMatchObject({ status: "PENDING_PAYMENT", payments: [{ status: "FAILED" }] });
  });
});

describe("sending to a provider", () => {
  async function paid(mode: string) {
    const o = await order({ providerServiceId: mode });
    await capture((await addPayment(o.id, "chg_1")).id);
    return o;
  }
  it("allows a retry after a refusal, and only one of several clicks sends", async () => {
    const o = await paid("refuse");
    expect((await reload(o.id)).fulfillment!.state).toBe("FAILED");
    await db.service.updateMany({ data: { providerServiceId: "ok" } });
    const results = await Promise.all([1, 2, 3].map(() => dispatch(o.id, "FAILED")));
    expect(results.filter((r) => r === "sent")).toHaveLength(1);
    expect((await reload(o.id)).fulfillment).toMatchObject({ state: "SENT", attempts: 2 });
  });
  it("never resends after a timeout until someone confirms", async () => {
    const o = await paid("timeout");
    expect((await reload(o.id)).fulfillment!.state).toBe("UNKNOWN");
    await db.service.updateMany({ data: { providerServiceId: "ok" } });
    expect(await dispatch(o.id, "FAILED")).toBe("skipped");
    await syncAll();
    expect((await reload(o.id)).fulfillment!.attempts).toBe(1);
    expect(await confirmNotSent(o.id, "staff")).toBe(true);
    expect(await dispatch(o.id, "FAILED")).toBe("sent");
  });
  it("treats an interrupted send as unknown", async () => {
    const o = await paid("refuse");
    await db.fulfillment.updateMany({ data: { state: "SENDING", claimedAt: new Date(Date.now() - 10 * 60_000) } });
    await syncAll();
    expect((await reload(o.id)).fulfillment!.state).toBe("UNKNOWN");
  });
  it("completes the order when the provider reports it done", async () => {
    const o = await paid("ok");
    await syncAll();
    expect((await reload(o.id)).status).toBe("COMPLETED");
  });
});

describe("TikTok Ads", () => {
  async function linked() {
    const o = await order({ provider: "tiktok_ads" });
    await capture((await addPayment(o.id, "chg_1")).id);
    expect(await reload(o.id)).toMatchObject({ status: "PAID", fulfillment: { state: "QUEUED" } });
    expect(await linkExternal(o.id, "1790000000000001", "staff")).toBe(true);
    await saveSetting("tiktokAdsToken", "ads-secret", true);
    await saveSetting("tiktokAdsAdvertiserId", "7000000000000000001");
    return o;
  }
  it("reads campaign status and numbers with the documented header", async () => {
    const o = await linked();
    respond = (c) =>
      c.url.includes("/campaign/get/")
        ? { code: 0, message: "OK", data: { list: [{ campaign_id: "1790000000000001", operation_status: "ENABLE", secondary_status: "CAMPAIGN_STATUS_ENABLE" }] } }
        : { code: 0, message: "OK", data: { list: [{ metrics: { spend: "12.5", impressions: "4000" } }] } };
    expect(await syncOrder(o.id)).toBe(true);
    expect(calls[0]!.headers["Access-Token"]).toBe("ads-secret");
    expect((await reload(o.id)).fulfillment).toMatchObject({ externalStatus: "CAMPAIGN_STATUS_ENABLE", metrics: { spend: "12.5", impressions: "4000" } });
    expect(JSON.stringify(await db.apiLog.findMany())).not.toContain("ads-secret");
  });
  it("treats HTTP 200 with an error code as a failure", async () => {
    const o = await linked();
    respond = () => ({ code: 40105, message: "Access token is incorrect" });
    expect(await syncOrder(o.id)).toBe(false);
    expect((await reload(o.id)).fulfillment!.lastError).toContain("40105");
  });
});

describe("refunds and staff changes", () => {
  async function paid() {
    const o = await order({ provider: "manual" });
    const p = await addPayment(o.id, "chg_1");
    await capture(p.id);
    return { o, p };
  }
  it("refunds once, with an idempotency key, and closes the order", async () => {
    const { o, p } = await paid();
    respond = () => ({ id: "re_1", status: "REFUNDED", amount: 100, currency: "SAR", charge_id: "chg_1" });
    expect(await refund(p.id, "staff")).toBe("refunded");
    expect(await refund(p.id, "staff")).toBe("blocked");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.body).toMatchObject({ charge_id: "chg_1", amount: 100, reference: { idempotent: `refund-${p.id}` } });
    expect(await reload(o.id)).toMatchObject({ status: "REFUNDED", fulfillment: { state: "CANCELLED" } });
    expect(await linkExternal(o.id, "123", "staff")).toBe(false);
  });
  it("keeps an unclear refund pending and blocks further work on the order", async () => {
    const { o, p } = await paid();
    respond = () => new Http(502, {});
    expect(await refund(p.id, "staff")).toBe("pending");
    expect(await setStatusByStaff(o.id, "IN_PROGRESS", "staff")).toBe(false);
    respond = () => ({ id: "re_1", status: "REFUNDED", amount: 100, currency: "SAR", charge_id: "chg_1" });
    expect(await refund(p.id, "staff")).toBe("refunded");
    expect(calls[0]!.body.reference.idempotent).toBe(calls[1]!.body.reference.idempotent);
  });
  it("restores the payment when the gateway refuses", async () => {
    const { o, p } = await paid();
    respond = () => new Http(400, { errors: [{ code: "x" }] });
    expect(await refund(p.id, "staff")).toBe("refused");
    expect(await reload(o.id)).toMatchObject({ status: "PAUSED", payments: [{ status: "CAPTURED" }], fulfillment: { state: "FAILED" } });
  });
  it("does not let staff mark an order paid or refunded by hand", async () => {
    const o = await order();
    expect(await setStatusByStaff(o.id, "PAID", "staff")).toBe(false);
    expect(await setStatusByStaff(o.id, "IN_PROGRESS", "staff")).toBe(false);
    expect(await setStatusByStaff(o.id, "REFUNDED", "staff")).toBe(false);
    expect(await setStatusByStaff(o.id, "PAUSED", "staff")).toBe(true);
    expect(await setStatusByStaff(o.id, "IN_PROGRESS", "staff")).toBe(false);
  });
});
