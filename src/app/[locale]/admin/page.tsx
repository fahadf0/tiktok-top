import Link from "next/link";
import { OrdersTable } from "@/components/orders-table";
import { Card, Empty, Notice } from "@/components/ui/card";
import { asLocale, formatNumber, href, translator } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { overview } from "@/server/reports";
import { requireStaff } from "@/server/session";

export default async function Overview({ params }: { params: Promise<{ locale: string }> }) {
  await requireStaff();
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  const [o, recent] = await Promise.all([
    overview(),
    db.order.findMany({ orderBy: { createdAt: "desc" }, take: 8, include: { user: true, fulfillment: true } }),
  ]);
  const currency = env().CURRENCY;
  const n = (v: number) => formatNumber(v, locale);
  const counts = [
    [t("العملاء", "Customers"), o.customers, "/admin/customers"],
    [t("إجمالي الطلبات", "All orders"), o.total, "/admin/orders"],
    [t("المكتملة", "Completed"), o.completed, "/admin/orders?status=COMPLETED"],
    [t("المعلقة", "Pending"), o.pending, "/admin/orders?status=PENDING"],
    [t("الفاشلة", "Failed"), o.failed, "/admin/orders?failed=1"],
  ] as const;
  return (
    <>
      <h1 className="text-2xl font-bold">{t("نظرة عامة", "Overview")}</h1>
      {env().PAYMENT_PROVIDER === "sandbox" && <Notice tone="warn">{t("الدفع في الوضع التجريبي، ولا تُحصّل أي مبالغ حقيقية.", "Payments are in test mode. No real money is collected.")}</Notice>}
      {o.surplus > 0 && <Notice tone="bad">{t(`توجد ${n(o.surplus)} دفعة زائدة تحتاج استرداداً. تجدها في صفحة الطلب.`, `${n(o.surplus)} extra payment(s) need a refund. Open the order to see them.`)}</Notice>}
      <Card className="grid gap-6 sm:grid-cols-2">
        <Figure label={t("إجمالي المبيعات", "Total sales")} value={formatMoney(o.sales, currency, locale)} />
        <Figure label={t("إجمالي الأرباح", "Total profit")} value={formatMoney(o.profit, currency, locale)} />
      </Card>
      <dl className="grid grid-cols-2 overflow-hidden rounded-xl border bg-surface sm:grid-cols-5">
        {counts.map(([label, value, to]) => (
          <Link key={to} href={href(locale, to)} className="p-4 hover:bg-paper">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="font-display text-xl font-bold">{n(value)}</dd>
          </Link>
        ))}
      </dl>
      <h2 className="text-lg font-semibold">{t("أحدث الطلبات", "Latest orders")}</h2>
      {recent.length ? <OrdersTable orders={recent} locale={locale} /> : <Empty>{t("لا توجد طلبات بعد.", "No orders yet.")}</Empty>}
    </>
  );
}

const Figure = ({ label, value }: { label: string; value: string }) => (
  <div><p className="text-sm text-muted">{label}</p><p className="font-display text-3xl font-bold">{value}</p></div>
);
