import { safeEqual } from "@/server/crypto";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { syncAll } from "@/server/fulfillment";
import { reconcilePayments } from "@/server/payments";

export const maxDuration = 60;
const LOG_DAYS = 90;

export async function GET(request: Request) {
  if (!safeEqual(request.headers.get("authorization") ?? "", `Bearer ${env().CRON_SECRET}`)) return new Response(null, { status: 401 });
  const payments = await reconcilePayments();
  const orders = await syncAll();
  await db.apiLog.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - LOG_DAYS * 86_400_000) } } });
  await db.rateLimit.deleteMany({ where: { lastRequest: { lt: Date.now() - 86_400_000 } } });
  return Response.json({ payments, orders });
}
