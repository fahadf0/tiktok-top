import { Check } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pay } from "@/app/actions/account";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Metrics } from "@/components/metrics";
import { Badge, Card, Notice } from "@/components/ui/card";
import { asLocale, formatDate, formatNumber, href, translator } from "@/lib/i18n";
import { ORDER_STATUS } from "@/lib/labels";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { db } from "@/server/db";
import { paymentProviderReady } from "@/server/payments";
import { requireUser } from "@/server/session";

type Props = { params: Promise<{ locale: string; number: string }>; searchParams: Promise<{ payment?: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await params).number };
}

const FLOW = ["PENDING_PAYMENT", "PAID", "IN_PROGRESS", "COMPLETED"] as const;

export default async function OrderView({ params, searchParams }: Props) {
  const p = await params;
  const locale = asLocale(p.locale);
  const t = translator(locale);
  const user = await requireUser(locale, href(locale, `/orders/${p.number}`));
  const order = await db.order.findFirst({
    where: { number: p.number, userId: user.id },
    include: { service: true, fulfillment: true, events: { where: { to: { not: null } }, orderBy: { createdAt: "asc" } } },
  });
  if (!order) notFound();
  const money = (n: number) => formatMoney(n, order.currency, locale);
  const status = ORDER_STATUS[order.status];
  const at = (FLOW as readonly string[]).indexOf(order.status);
  const returned = (await searchParams).payment;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold" dir="ltr">{order.number}</h1>
        <Badge tone={status.tone}>{status[locale]}</Badge>
      </div>

      {order.status === "PENDING_PAYMENT" && returned === "failed" && <Notice tone="bad">{t("لم تكتمل عملية الدفع، ولم يُنفّذ الطلب. يمكنك المحاولة مجدداً.", "The payment was not completed, so the order has not started. You can try again.")}</Notice>}
      {order.status === "PENDING_PAYMENT" && returned === "pending" && <Notice tone="warn">{t("ننتظر تأكيد الدفع من البنك. إن خُصم المبلغ فلا تدفع مرة أخرى، وحدّث الصفحة بعد دقائق.", "We are waiting for the bank to confirm. If you were charged, do not pay again; reload in a few minutes.")}</Notice>}

      {at >= 0 && (
        <ol className="grid grid-cols-4 gap-2">
          {FLOW.map((s, i) => (
            <li key={s} aria-current={i === at ? "step" : undefined} className={cn("border-t-4 pt-2 text-sm", i <= at ? "border-teal font-medium" : "border-line text-muted")}>
              {i < at && <Check className="me-1 inline size-4 text-teal" aria-hidden />}{ORDER_STATUS[s][locale]}
            </li>
          ))}
        </ol>
      )}

      {order.status === "PENDING_PAYMENT" && (
        <Card className="flex flex-wrap items-center justify-between gap-4 border-ink">
          <div>
            <p className="text-sm text-muted">{t("المبلغ المطلوب", "Amount due")}</p>
            <p className="font-display text-3xl font-bold">{money(order.total)}</p>
          </div>
          {paymentProviderReady() ? (
            <ActionForm action={pay} locale={locale}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="number" value={order.number} />
              <SubmitButton variant="accent" size="lg">{t("ادفع الآن", "Pay now")}</SubmitButton>
            </ActionForm>
          ) : (
            <Notice tone="warn">{t("الدفع غير متاح حالياً. طلبك محفوظ.", "Payment is not available right now. Your order is saved.")}</Notice>
          )}
        </Card>
      )}

      {order.fulfillment?.metrics && (
        <Card>
          <h2 className="mb-4 text-lg font-semibold">{t("أرقام الحملة", "Campaign numbers")}</h2>
          <Metrics data={order.fulfillment.metrics} locale={locale} />
          {order.fulfillment.syncedAt && <p className="mt-2 text-sm text-muted">{t("آخر تحديث", "Last updated")} {formatDate(order.fulfillment.syncedAt, locale, true)}</p>}
        </Card>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <h2 className="mb-4 text-lg font-semibold">{t("تفاصيل الطلب", "Order details")}</h2>
          <dl className="space-y-2.5 text-sm">
            <Row k={t("الخدمة", "Service")}>{t(order.serviceNameAr, order.serviceNameEn)}</Row>
            <Row k={t("الحساب", "Account")}><bdi dir="ltr">@{order.tiktokUsername}</bdi></Row>
            {order.postUrl && <Row k={t("المنشور", "Post")}><a className="text-teal underline" href={order.postUrl} target="_blank" rel="noreferrer">{t("عرض في TikTok", "View on TikTok")}</a></Row>}
            <Row k={t("الكمية", "Quantity")}>{formatNumber(order.quantity, locale)} × {money(order.unitPrice)}</Row>
            {order.budget > 0 && <Row k={t("ميزانية الإعلان", "Ad budget")}>{money(order.budget)}</Row>}
            {order.budgetFee > 0 && <Row k={t("رسوم الإدارة", "Management fee")}>{money(order.budgetFee)}</Row>}
            <Row k={t("الإجمالي", "Total")}><strong>{money(order.total)}</strong></Row>
          </dl>
        </Card>
        <Card>
          <h2 className="mb-4 text-lg font-semibold">{t("سجل الحالة", "Status history")}</h2>
          <ol className="space-y-3 text-sm">
            {order.events.map((e) => (
              <li key={e.id} className="flex justify-between gap-3"><span>{ORDER_STATUS[e.to!][locale]}</span><time className="text-muted">{formatDate(e.createdAt, locale, true)}</time></li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}

const Row = ({ k, children }: { k: string; children: React.ReactNode }) => (
  <div className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="text-end">{children}</dd></div>
);
