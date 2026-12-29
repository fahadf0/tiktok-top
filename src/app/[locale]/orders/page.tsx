import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge, Empty, Table } from "@/components/ui/card";
import { asLocale, formatDate, href, translator } from "@/lib/i18n";
import { ORDER_STATUS } from "@/lib/labels";
import { formatMoney } from "@/lib/money";
import { db } from "@/server/db";
import { requireUser } from "@/server/session";

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: translator(asLocale((await params).locale))("طلباتي", "My orders") };
}

export default async function Orders({ params }: Props) {
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  const user = await requireUser(locale, href(locale, "/orders"));
  const orders = await db.order.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 100 });
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">{t("طلباتي", "My orders")}</h1>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm"><Link href={href(locale, "/connect")}>{t("حساب TikTok", "TikTok account")}</Link></Button>
          <Button asChild size="sm"><Link href={href(locale, "/order")}>{t("طلب جديد", "New order")}</Link></Button>
        </div>
      </div>
      {orders.length === 0 ? (
        <Empty>{t("لا توجد طلبات بعد. ابحث عن حسابك من الصفحة الرئيسية، أو ابدأ طلباً جديداً.", "No orders yet. Search for your account on the home page, or start a new order.")}</Empty>
      ) : (
        <Table head={[t("الطلب", "Order"), t("الخدمة", "Service"), t("الحساب", "Account"), t("الإجمالي", "Total"), t("الحالة", "Status"), t("التاريخ", "Date")]}>
          {orders.map((o) => (
            <tr key={o.id}>
              <td><Link className="font-medium text-teal underline" href={href(locale, `/orders/${o.number}`)} dir="ltr">{o.number}</Link></td>
              <td>{t(o.serviceNameAr, o.serviceNameEn)}</td>
              <td><bdi dir="ltr">@{o.tiktokUsername}</bdi></td>
              <td className="whitespace-nowrap">{formatMoney(o.total, o.currency, locale)}</td>
              <td><Badge tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status][locale]}</Badge></td>
              <td className="whitespace-nowrap">{formatDate(o.createdAt, locale)}</td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
