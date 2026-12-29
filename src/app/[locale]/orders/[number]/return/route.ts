import { NextResponse, type NextRequest } from "next/server";
import { asLocale, href } from "@/lib/i18n";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { refreshTapPayment } from "@/server/payments";
import { currentUser } from "@/server/session";

/** The customer comes back here from Tap. The URL proves nothing: we ask Tap. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ locale: string; number: string }> }) {
  const p = await params;
  const locale = asLocale(p.locale);
  const target = `${env().APP_URL}${href(locale, `/orders/${encodeURIComponent(p.number)}`)}`;
  const user = await currentUser();
  const ref = request.nextUrl.searchParams.get("tap_id");
  if (!user || !ref) return NextResponse.redirect(target);
  const where = { providerRef: ref, provider: "tap", order: { number: p.number, userId: user.id } };
  const payment = await db.payment.findFirst({ where });
  if (!payment) return NextResponse.redirect(target);
  await refreshTapPayment(payment).catch(() => undefined); // Webhook and cron still follow up.
  const after = await db.payment.findFirst({ where });
  const query = after?.status === "FAILED" ? "?payment=failed" : after?.status === "INITIATED" ? "?payment=pending" : "";
  return NextResponse.redirect(target + query);
}
