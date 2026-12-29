import type { Prisma } from "@/generated/prisma/client";
import { ApiError } from "./api-log";
import { db } from "./db";
import { moveOrder } from "./orders";
import { provider } from "./providers";

/** A crashed worker leaves SENDING behind; after this long the outcome counts as unknown. */
const STALE_CLAIM_MS = 5 * 60_000;

export type DispatchResult = "sent" | "failed" | "unknown" | "manual" | "skipped";

/**
 * Sends a paid order to its provider at most once.
 *
 * The claim is one UPDATE that matches only a paid order in an allowed state,
 * so of any number of concurrent callers exactly one gets to call the provider.
 */
export async function dispatch(orderId: string, from: "QUEUED" | "FAILED" = "QUEUED"): Promise<DispatchResult> {
  const row = await db.fulfillment.findUnique({ where: { orderId }, include: { order: { include: { service: true } } } });
  if (!row) return "skipped";
  const channel = provider(row.provider);
  if (!channel.submit) return "manual";

  const claim = await db.fulfillment.updateMany({
    where: { orderId, state: from, order: { status: { in: ["PAID", "IN_PROGRESS"] }, paidAt: { not: null } } },
    data: { state: "SENDING", claimedAt: new Date(), attempts: { increment: 1 }, lastError: null },
  });
  if (claim.count !== 1) return "skipped";

  try {
    const { order } = row;
    const result = await channel.submit({
      orderId,
      orderNumber: order.number,
      providerServiceId: order.service.providerServiceId,
      username: order.tiktokUsername,
      postUrl: order.postUrl,
      quantity: order.quantity,
      budget: order.budget,
      currency: order.currency,
    });
    await db.$transaction(async (tx) => {
      await tx.fulfillment.update({
        where: { orderId },
        data: {
          state: "SENT",
          externalId: result.externalId,
          externalStatus: result.status,
          lastResponse: result.raw as Prisma.InputJsonValue,
          sentAt: new Date(),
        },
      });
      await moveOrder(tx, orderId, "PAID", "IN_PROGRESS", "system");
    });
    return "sent";
  } catch (e) {
    // Only a clear refusal is safe to retry. Everything else might have gone through.
    const refused = e instanceof ApiError && !e.ambiguous;
    await db.fulfillment.updateMany({
      where: { orderId, state: "SENDING" },
      data: { state: refused ? "FAILED" : "UNKNOWN", lastError: e instanceof Error ? e.message.slice(0, 1000) : "Unknown error" },
    });
    return refused ? "failed" : "unknown";
  }
}

/** Staff checked at the provider that the order never arrived, which makes a retry safe. */
export async function confirmNotSent(orderId: string, actor: string): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const { count } = await tx.fulfillment.updateMany({ where: { orderId, state: "UNKNOWN" }, data: { state: "FAILED" } });
    if (count) await tx.orderEvent.create({ data: { orderId, actor, note: "تأكيد أن الطلب لم يصل إلى المزود" } });
    return count === 1;
  });
}

/** Records the campaign (or other reference) that staff created by hand. */
export async function linkExternal(orderId: string, externalId: string, actor: string): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const { count } = await tx.fulfillment.updateMany({
      where: { orderId, state: { in: ["QUEUED", "UNKNOWN", "FAILED", "SENT"] }, order: { paidAt: { not: null }, status: { not: "REFUNDED" } } },
      data: { state: "SENT", externalId, externalStatus: null, sentAt: new Date(), lastError: null },
    });
    if (!count) return false;
    await tx.orderEvent.create({ data: { orderId, actor, note: `ربط الرقم الخارجي ${externalId}` } });
    await moveOrder(tx, orderId, "PAID", "IN_PROGRESS", actor);
    return true;
  });
}

export async function syncOrder(orderId: string): Promise<boolean> {
  const row = await db.fulfillment.findUnique({ where: { orderId }, include: { order: true } });
  if (!row?.externalId || row.state !== "SENT") return false;
  const channel = provider(row.provider);
  if (!channel.sync) return false;
  try {
    const result = await channel.sync({ externalId: row.externalId, orderId, since: row.order.paidAt ?? row.createdAt });
    await db.$transaction(async (tx) => {
      await tx.fulfillment.update({
        where: { orderId },
        data: {
          externalStatus: result.status,
          metrics: result.metrics as Prisma.InputJsonValue | undefined,
          syncedAt: new Date(),
          lastError: null,
        },
      });
      if (result.completed) await moveOrder(tx, orderId, "IN_PROGRESS", "COMPLETED", "system");
    });
    return true;
  } catch (e) {
    await db.fulfillment.update({
      where: { orderId },
      data: { lastError: e instanceof Error ? e.message.slice(0, 1000) : "Sync failed" },
    });
    return false;
  }
}

/** Runs from cron and from the dashboard button. Never resends anything ambiguous. */
export async function syncAll(limit = 50) {
  await db.fulfillment.updateMany({
    where: { state: "SENDING", claimedAt: { lt: new Date(Date.now() - STALE_CLAIM_MS) } },
    data: { state: "UNKNOWN", lastError: "Interrupted while sending" },
  });
  const queued = await db.fulfillment.findMany({
    where: { state: "QUEUED", order: { status: "PAID" } },
    orderBy: { createdAt: "asc" },
    take: limit,
  });
  let sent = 0;
  for (const f of queued) if ((await dispatch(f.orderId)) === "sent") sent++;

  const open = await db.fulfillment.findMany({
    where: { state: "SENT", externalId: { not: null }, order: { status: { in: ["IN_PROGRESS", "PAUSED"] } } },
    orderBy: { syncedAt: { sort: "asc", nulls: "first" } },
    take: limit,
  });
  let synced = 0;
  let errors = 0;
  for (const f of open) {
    if (!provider(f.provider).sync) continue;
    if (await syncOrder(f.orderId)) synced++;
    else errors++;
  }
  return { sent, synced, errors };
}
