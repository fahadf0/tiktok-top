"use server";

import { notFound, redirect } from "next/navigation";
import { asLocale, href } from "@/lib/i18n";
import { db } from "@/server/db";
import { env, sandboxAllowed } from "@/server/env";
import { capture } from "@/server/payments";
import { currentUser } from "@/server/session";

export async function finishSandboxPayment(d: FormData) {
  const user = await currentUser();
  if (!user || env().PAYMENT_PROVIDER !== "sandbox" || !sandboxAllowed()) notFound();
  const payment = await db.payment.findFirst({
    where: { id: String(d.get("id")), provider: "sandbox", order: { userId: user.id } },
    include: { order: true },
  });
  if (!payment) notFound();
  const approve = d.get("result") === "approve";
  if (approve) await capture(payment.id);
  else await db.payment.updateMany({ where: { id: payment.id, status: "INITIATED" }, data: { status: "FAILED" } });
  redirect(href(asLocale(String(d.get("locale"))), `/orders/${payment.order.number}${approve ? "" : "?payment=failed"}`));
}
