import type { OrderStatus, Prisma } from "@/generated/prisma/client";
import { OrderStatus as Statuses } from "@/generated/prisma/enums";
import { db } from "./db";

export const PENDING: OrderStatus[] = ["PENDING_PAYMENT", "PAID"];

/** Sales count money received and kept: paid orders that were not refunded. */
export async function overview() {
  const earned: Prisma.OrderWhereInput = { paidAt: { not: null }, status: { not: "REFUNDED" } };
  const [sums, customers, total, completed, pending, failed, surplus] = await Promise.all([
    db.order.aggregate({ where: earned, _sum: { total: true, cost: true } }),
    db.user.count({ where: { role: "CUSTOMER" } }),
    db.order.count(),
    db.order.count({ where: { status: "COMPLETED" } }),
    db.order.count({ where: { status: { in: PENDING } } }),
    db.fulfillment.count({ where: { state: { in: ["FAILED", "UNKNOWN"] } } }),
    db.payment.count({ where: { surplus: true, status: "CAPTURED" } }),
  ]);
  const sales = sums._sum.total ?? 0;
  return { sales, profit: sales - (sums._sum.cost ?? 0), customers, total, completed, pending, failed, surplus };
}

export type OrderFilter = { q?: string; status?: string; failed?: string };

export function orderWhere(f: OrderFilter): Prisma.OrderWhereInput {
  const q = f.q?.trim().slice(0, 100);
  const status = f.status === "PENDING" ? { in: PENDING } : f.status && f.status in Statuses ? (f.status as OrderStatus) : undefined;
  return {
    ...(status ? { status } : {}),
    ...(f.failed === "1" ? { fulfillment: { state: { in: ["FAILED", "UNKNOWN"] } } } : {}),
    ...(q
      ? {
          OR: [
            { number: { contains: q, mode: "insensitive" } },
            { user: { name: { contains: q, mode: "insensitive" } } },
            { user: { email: { contains: q, mode: "insensitive" } } },
            { fulfillment: { externalId: q } },
          ],
        }
      : {}),
  };
}
