import { OrdersTable } from "@/components/orders-table";
import { Pager, PAGE_SIZE, pageOf } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form";
import { asLocale, href, translator } from "@/lib/i18n";
import { ORDER_STATUS } from "@/lib/labels";
import { db } from "@/server/db";
import { orderWhere, type OrderFilter } from "@/server/reports";
import { requireStaff } from "@/server/session";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<OrderFilter & { page?: string }> };

export default async function AdminOrders({ params, searchParams }: Props) {
  await requireStaff();
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  const { page: rawPage, ...raw } = await searchParams;
  const filter = Object.fromEntries(Object.entries(raw).filter(([k, v]) => ["q", "status", "failed"].includes(k) && typeof v === "string")) as OrderFilter;
  const page = pageOf(rawPage);
  const where = orderWhere(filter);
  const [orders, total] = await Promise.all([
    db.order.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: { user: true, fulfillment: true } }),
    db.order.count({ where }),
  ]);
  const path = href(locale, "/admin/orders");
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("الطلبات", "Orders")}</h1>
        <Button asChild variant="outline" size="sm"><a href={`/api/admin/orders?${new URLSearchParams({ ...filter, locale } as Record<string, string>)}`} download>{t("تصدير CSV", "Export CSV")}</a></Button>
      </div>
      <form action={path} className="flex flex-wrap gap-2">
        <Input name="q" type="search" defaultValue={filter.q} className="min-w-52 flex-1" aria-label={t("بحث", "Search")} placeholder={t("رقم الطلب أو اسم العميل أو بريده", "Order number, customer name or email")} />
        <Select name="status" defaultValue={filter.status ?? ""} className="w-auto" aria-label={t("الحالة", "Status")}>
          <option value="">{t("كل الحالات", "All statuses")}</option>
          <option value="PENDING">{t("المعلقة", "Pending")}</option>
          {Object.entries(ORDER_STATUS).map(([k, v]) => <option key={k} value={k}>{v[locale]}</option>)}
        </Select>
        <Select name="failed" defaultValue={filter.failed ?? ""} className="w-auto" aria-label={t("التنفيذ", "Fulfilment")}>
          <option value="">{t("كل نتائج التنفيذ", "Any fulfilment")}</option>
          <option value="1">{t("الفاشلة فقط", "Failed only")}</option>
        </Select>
        <Button>{t("بحث", "Search")}</Button>
      </form>
      {orders.length ? <OrdersTable orders={orders} locale={locale} /> : <Empty>{t("لا توجد طلبات تطابق البحث.", "No orders match.")}</Empty>}
      <Pager page={page} total={total} path={path} query={filter} locale={locale} />
    </>
  );
}
