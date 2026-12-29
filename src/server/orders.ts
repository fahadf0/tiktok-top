import { randomInt } from "node:crypto";
import type { OrderStatus, Prisma } from "@/generated/prisma/client";
import { quote } from "@/lib/pricing";
import { parsePost } from "@/lib/tiktok-url";
import { db } from "./db";
import { env } from "./env";

// No 0/O/1/I/L, so a number can be read out over the phone.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export function newOrderNumber(now = new Date()): string {
  const day = now.toISOString().slice(2, 10).replaceAll("-", "");
  const tail = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `TT-${day}-${tail}`;
}

/** Statuses staff may set by hand. PAID and REFUNDED only ever come from the payment gateway. */
export function manualTransitions(order: { status: OrderStatus; paidAt: Date | null }): OrderStatus[] {
  switch (order.status) {
    case "PENDING_PAYMENT":
      return ["PAUSED"];
    case "PAID":
      return ["IN_PROGRESS", "PAUSED"];
    case "IN_PROGRESS":
      return ["COMPLETED", "PAUSED"];
    case "PAUSED":
      return order.paidAt ? ["IN_PROGRESS"] : ["PENDING_PAYMENT"];
    case "COMPLETED":
      return ["IN_PROGRESS"];
    case "REFUNDED":
      return [];
  }
}

export type NewOrder = {
  userId: string;
  submissionKey: string;
  serviceSlug: string;
  tiktokUsername: string;
  postUrl?: string;
  adCode?: string;
  notes?: string;
  quantity: number;
  /** Minor units. */
  budget: number;
  /** The total the customer saw. A price change in between must not pass silently. */
  expectedTotal: number;
};

export type OrderError = "service" | "quantity" | "budget" | "total" | "post" | "postOwner" | "adCode" | "priceChanged";

export async function createOrder(input: NewOrder): Promise<{ ok: true; number: string } | { ok: false; error: OrderError }> {
  const existing = await db.order.findUnique({ where: { submissionKey: input.submissionKey } });
  if (existing) return existing.userId === input.userId ? { ok: true, number: existing.number } : { ok: false, error: "service" };

  const service = await db.service.findFirst({ where: { slug: input.serviceSlug, active: true, deletedAt: null } });
  if (!service) return { ok: false, error: "service" };
  const priced = quote(service, input.quantity, input.budget);
  if (!priced.ok) return priced;
  if (priced.quote.total !== input.expectedTotal) return { ok: false, error: "priceChanged" };

  const post = input.postUrl ? parsePost(input.postUrl) : null;
  if (input.postUrl ? !post : service.requiresPost) return { ok: false, error: "post" };
  if (post && post.username !== input.tiktokUsername) return { ok: false, error: "postOwner" };
  if (service.requiresAdCode && !input.adCode) return { ok: false, error: "adCode" };

  const { quantity, budget, budgetFee, total, cost } = priced.quote;
  for (let attempt = 0; ; attempt++) {
    try {
      const order = await db.order.create({
        data: {
          number: newOrderNumber(),
          userId: input.userId,
          submissionKey: input.submissionKey,
          serviceId: service.id,
          tiktokUsername: input.tiktokUsername,
          postUrl: post?.url,
          adCode: input.adCode || null,
          notes: input.notes || null,
          serviceNameAr: service.nameAr,
          serviceNameEn: service.nameEn,
          currency: env().CURRENCY,
          unitPrice: service.unitPrice,
          quantity,
          budget,
          budgetFee,
          total,
          cost,
          events: { create: { to: "PENDING_PAYMENT", actor: "customer" } },
        },
      });
      return { ok: true, number: order.number };
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002" || attempt >= 3) throw e;
      // Either the number collided (try another) or the same form was sent twice.
      const twin = await db.order.findUnique({ where: { submissionKey: input.submissionKey } });
      if (twin && twin.userId === input.userId) return { ok: true, number: twin.number };
    }
  }
}

type Tx = Prisma.TransactionClient;

/** Compare-and-set, so two people (or a person and a webhook) cannot both move an order. */
export async function moveOrder(
  tx: Tx,
  orderId: string,
  from: OrderStatus,
  to: OrderStatus,
  actor: string,
  note?: string,
): Promise<boolean> {
  const { count } = await tx.order.updateMany({
    where: { id: orderId, status: from },
    data: { status: to, ...(to === "COMPLETED" ? { completedAt: new Date() } : from === "COMPLETED" ? { completedAt: null } : {}) },
  });
  if (count === 1) await tx.orderEvent.create({ data: { orderId, from, to, actor, note } });
  return count === 1;
}

export async function setStatusByStaff(orderId: string, to: OrderStatus, actor: string, note?: string): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { payments: { where: { status: "REFUND_PENDING", surplus: false }, take: 1 } },
    });
    if (!order || order.payments.length > 0 || !manualTransitions(order).includes(to)) return false;
    return moveOrder(tx, orderId, order.status, to, actor, note);
  });
}
