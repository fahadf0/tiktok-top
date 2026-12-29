import { createHmac } from "node:crypto";
import { decimalsOf, toMajorString, toMinor } from "@/lib/money";
import type { Payment } from "@/generated/prisma/client";
import { ApiError, callApi, logApi } from "./api-log";
import { safeEqual } from "./crypto";
import { db } from "./db";
import { env, sandboxAllowed } from "./env";
import { dispatch } from "./fulfillment";
import { moveOrder } from "./orders";

const TAP = "https://api.tap.company/v2";
const REUSE_CHECKOUT_MS = 15 * 60_000;

export type TapCharge = {
  id: string;
  status: string;
  amount: number;
  currency: string;
  reference?: { gateway?: string; payment?: string; transaction?: string };
  transaction?: { created?: string; url?: string };
};
type TapRefund = { id: string; status: string; amount: number; currency: string; charge_id: string };

const TAP_FAILED = new Set(["ABANDONED", "CANCELLED", "FAILED", "DECLINED", "RESTRICTED", "VOID", "TIMEDOUT"]);

function tapKey(): string {
  const key = env().TAP_SECRET_KEY;
  if (!key) throw new Error("TAP_SECRET_KEY is not set");
  return key;
}

const tapHeaders = () => ({ authorization: `Bearer ${tapKey()}` });

/** https://developers.tap.company/docs/webhook: HMAC-SHA256 over x_-prefixed fields, keyed with the secret key. */
export function tapHash(c: TapCharge, secret: string): string {
  const text =
    `x_id${c.id}x_amount${Number(c.amount).toFixed(decimalsOf(c.currency))}x_currency${c.currency}` +
    `x_gateway_reference${c.reference?.gateway ?? ""}x_payment_reference${c.reference?.payment ?? ""}` +
    `x_status${c.status}x_created${c.transaction?.created ?? ""}`;
  return createHmac("sha256", secret).update(text).digest("hex");
}

export type CheckoutResult = { ok: true; url: string } | { ok: false; error: "notPayable" | "gateway" };

export async function startCheckout(number: string, userId: string, localePrefix: "" | "/en"): Promise<CheckoutResult> {
  const order = await db.order.findFirst({ where: { number, userId }, include: { user: true } });
  if (!order || order.status !== "PENDING_PAYMENT") return { ok: false, error: "notPayable" };
  const e = env();
  if (e.PAYMENT_PROVIDER === "sandbox" && !sandboxAllowed()) return { ok: false, error: "gateway" };

  const open = await db.payment.findFirst({
    where: {
      orderId: order.id,
      status: "INITIATED",
      provider: e.PAYMENT_PROVIDER,
      checkoutUrl: { not: null },
      createdAt: { gt: new Date(Date.now() - REUSE_CHECKOUT_MS) },
    },
    orderBy: { createdAt: "desc" },
  });
  if (open?.checkoutUrl) return { ok: true, url: open.checkoutUrl };

  const payment = await db.payment.create({
    data: { orderId: order.id, provider: e.PAYMENT_PROVIDER, amount: order.total, currency: order.currency },
  });

  if (e.PAYMENT_PROVIDER === "sandbox") {
    const url = `${e.APP_URL}${localePrefix}/pay/sandbox/${payment.id}`;
    await db.payment.update({ where: { id: payment.id }, data: { checkoutUrl: url, providerRef: `sbx_${payment.id}` } });
    return { ok: true, url };
  }

  try {
    const charge = await callApi<TapCharge>({
      provider: "tap",
      operation: "charge.create",
      method: "POST",
      url: `${TAP}/charges/`,
      headers: tapHeaders(),
      orderId: order.id,
      json: {
        amount: Number(toMajorString(order.total, order.currency)),
        currency: order.currency,
        customer_initiated: true,
        threeDSecure: true,
        save_card: false,
        description: order.serviceNameEn,
        metadata: { udf1: order.number },
        reference: { transaction: payment.id, order: order.number, idempotent: payment.id },
        customer: { first_name: order.user.name, email: order.user.email },
        source: { id: "src_all" },
        post: { url: `${e.APP_URL}/api/webhooks/tap` },
        redirect: { url: `${e.APP_URL}${localePrefix}/orders/${order.number}/return` },
      },
    });
    const url = charge.transaction?.url;
    if (!url || new URL(url).protocol !== "https:") throw new ApiError("Tap returned no payment page", false);
    await db.payment.update({ where: { id: payment.id }, data: { providerRef: charge.id, checkoutUrl: url } });
    return { ok: true, url };
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    // An ambiguous failure keeps INITIATED: a webhook may still confirm it.
    if (!err.ambiguous) await db.payment.update({ where: { id: payment.id }, data: { status: "FAILED" } });
    return { ok: false, error: "gateway" };
  }
}

/** The single way money marks an order as paid. Safe to call any number of times. */
export async function capture(paymentId: string): Promise<void> {
  const orderId = await db.$transaction(async (tx) => {
    const claimed = await tx.payment.updateMany({
      where: { id: paymentId, status: { in: ["INITIATED", "FAILED"] } },
      data: { status: "CAPTURED" },
    });
    if (claimed.count !== 1) return null;
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { order: { include: { service: true } } } });
    const { order } = payment;
    // First capture wins. `paidAt: null` is the lock against a parallel second one.
    const first = await tx.order.updateMany({ where: { id: order.id, paidAt: null }, data: { paidAt: new Date() } });
    if (first.count !== 1) {
      await tx.payment.update({ where: { id: paymentId }, data: { surplus: true } });
      await tx.orderEvent.create({ data: { orderId: order.id, actor: "system", note: "وصلت دفعة ثانية وتحتاج استرداداً" } });
      return null;
    }
    const current = await tx.order.findUniqueOrThrow({ where: { id: order.id } });
    await moveOrder(tx, order.id, current.status, "PAID", "system");
    await tx.fulfillment.create({ data: { orderId: order.id, provider: order.service.provider } });
    return order.id;
  });
  if (orderId) await dispatch(orderId);
}

async function findPayment(ref: string, ours?: string) {
  return (
    (await db.payment.findUnique({ where: { providerRef: ref } })) ??
    // The charge exists but we lost the response that carried its ID.
    (ours ? await db.payment.findFirst({ where: { id: ours, provider: "tap", providerRef: null } }) : null)
  );
}

export async function applyTapCharge(charge: TapCharge): Promise<"applied" | "ignored" | "mismatch"> {
  const payment = await findPayment(charge.id, charge.reference?.transaction);
  if (!payment) return "ignored";
  if (!payment.providerRef) await db.payment.update({ where: { id: payment.id }, data: { providerRef: charge.id } });
  if (charge.status === "CAPTURED") {
    if (charge.currency !== payment.currency || toMinor(charge.amount, charge.currency) !== payment.amount) {
      await logApi({
        provider: "tap",
        operation: "charge.mismatch",
        ok: false,
        error: "Captured amount or currency differs from the order",
        response: { id: charge.id, amount: charge.amount, currency: charge.currency },
        orderId: payment.orderId,
      });
      return "mismatch";
    }
    await capture(payment.id);
    return "applied";
  }
  if (TAP_FAILED.has(charge.status)) {
    await db.payment.updateMany({ where: { id: payment.id, status: "INITIATED" }, data: { status: "FAILED" } });
    return "applied";
  }
  return "ignored";
}

/** Asks Tap directly, so a lost webhook or a forged redirect changes nothing. */
export async function refreshTapPayment(payment: Pick<Payment, "providerRef" | "orderId">): Promise<void> {
  if (!payment.providerRef) return;
  const charge = await callApi<TapCharge>({
    provider: "tap",
    operation: "charge.retrieve",
    url: `${TAP}/charges/${encodeURIComponent(payment.providerRef)}`,
    headers: tapHeaders(),
    orderId: payment.orderId,
  });
  if (charge.id === payment.providerRef) await applyTapCharge(charge);
}

export async function handleTapWebhook(raw: string, signature: string | null): Promise<number> {
  let body: TapCharge & { charge_id?: string };
  try {
    body = JSON.parse(raw);
  } catch {
    return 400;
  }
  if (!body || typeof body.id !== "string" || typeof body.currency !== "string") return 400;
  // Unsigned calls are dropped without a log row, so nobody can flood the table.
  if (!signature || !safeEqual(tapHash(body, tapKey()), signature)) return 401;
  const isRefund = typeof body.charge_id === "string";
  const outcome = isRefund ? await applyTapRefund(body as unknown as TapRefund) : await applyTapCharge(body);
  await logApi({
    provider: "tap",
    operation: isRefund ? "webhook.refund" : "webhook.charge",
    direction: "IN",
    method: "POST",
    ok: outcome !== "mismatch",
    response: { id: body.id, status: body.status, outcome },
  });
  return 200;
}

export async function reconcilePayments(limit = 50) {
  if (env().PAYMENT_PROVIDER !== "tap") return { checked: 0 };
  const open = await db.payment.findMany({
    where: {
      provider: "tap",
      status: "INITIATED",
      providerRef: { not: null },
      createdAt: { lt: new Date(Date.now() - 5 * 60_000), gt: new Date(Date.now() - 7 * 86_400_000) },
    },
    orderBy: { updatedAt: "asc" },
    take: limit,
  });
  for (const p of open) {
    await refreshTapPayment(p).catch(() => undefined); // Already in the API log.
    await db.payment.updateMany({ where: { id: p.id, status: "INITIATED" }, data: { updatedAt: new Date() } });
  }
  return { checked: open.length };
}

async function applyTapRefund(refund: TapRefund): Promise<"applied" | "ignored"> {
  const payment = await db.payment.findUnique({ where: { providerRef: refund.charge_id } });
  if (!payment || toMinor(refund.amount, refund.currency) !== payment.amount) return "ignored";
  if (refund.status !== "REFUNDED") return "ignored";
  await finishRefund(payment.id, refund.id);
  return "applied";
}

async function finishRefund(paymentId: string, refundRef: string) {
  await db.$transaction(async (tx) => {
    const done = await tx.payment.updateMany({
      where: { id: paymentId, status: { in: ["CAPTURED", "REFUND_PENDING"] } },
      data: { status: "REFUNDED", refundRef },
    });
    if (done.count !== 1) return;
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { order: true } });
    if (!payment.surplus) await moveOrder(tx, payment.orderId, payment.order.status, "REFUNDED", "system");
  });
}

export type RefundResult = "refunded" | "pending" | "refused" | "blocked";

/** Full refund. The payment ID is the idempotency key, so repeating it cannot refund twice. */
export async function refund(paymentId: string, actor: string): Promise<RefundResult> {
  const payment = await db.$transaction(async (tx) => {
    const p = await tx.payment.findUnique({ where: { id: paymentId }, include: { order: { include: { fulfillment: true } } } });
    if (!p?.providerRef || (p.status !== "CAPTURED" && p.status !== "REFUND_PENDING")) return null;
    if (p.status === "CAPTURED") {
      const sending = { orderId: p.orderId, state: "SENDING" as const };
      // Stop the order first, so nothing is sent for money that is going back.
      if (!p.surplus) {
        if (p.order.status !== "PAUSED" && !(await moveOrder(tx, p.orderId, p.order.status, "PAUSED", actor, "بدأ الاسترداد"))) return null;
        // Taking the row out of QUEUED/FAILED is what a concurrent dispatch collides with.
        await tx.fulfillment.updateMany({
          where: { orderId: p.orderId, state: { in: ["QUEUED", "FAILED"] } },
          data: { state: "CANCELLED" },
        });
        if (await tx.fulfillment.count({ where: sending })) throw new Error("SENDING");
      }
      const claim = await tx.payment.updateMany({ where: { id: p.id, status: "CAPTURED" }, data: { status: "REFUND_PENDING" } });
      if (claim.count !== 1) return null;
    }
    return p;
  }).catch((e) => {
    if (e instanceof Error && e.message === "SENDING") return null;
    throw e;
  });
  if (!payment?.providerRef) return "blocked";

  if (payment.provider === "sandbox") {
    await logApi({ provider: "sandbox", operation: "refund", ok: true, orderId: payment.orderId, response: { status: "REFUNDED" } });
    await finishRefund(payment.id, `sbxr_${payment.id}`);
    return "refunded";
  }
  try {
    const result = await callApi<TapRefund>({
      provider: "tap",
      operation: "refund.create",
      method: "POST",
      url: `${TAP}/refunds`,
      headers: tapHeaders(),
      orderId: payment.orderId,
      json: {
        charge_id: payment.providerRef,
        amount: Number(toMajorString(payment.amount, payment.currency)),
        currency: payment.currency,
        reason: "requested_by_customer",
        reference: { merchant: payment.id, idempotent: `refund-${payment.id}` },
        post: { url: `${env().APP_URL}/api/webhooks/tap` },
      },
    });
    if (result.status === "REFUNDED") {
      await finishRefund(payment.id, result.id);
      return "refunded";
    }
    return "pending";
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    if (e.ambiguous) return "pending";
    await db.payment.updateMany({ where: { id: payment.id, status: "REFUND_PENDING" }, data: { status: "CAPTURED" } });
    if (!payment.surplus)
      await db.fulfillment.updateMany({ where: { orderId: payment.orderId, state: "CANCELLED" }, data: { state: "FAILED", lastError: "Refund refused" } });
    return "refused";
  }
}

export const paymentProviderReady = () =>
  env().PAYMENT_PROVIDER === "sandbox" ? sandboxAllowed() : Boolean(env().TAP_SECRET_KEY);
