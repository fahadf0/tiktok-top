import Link from "next/link";
import { Badge, Table } from "@/components/ui/card";
import type { Fulfillment, Order, User } from "@/generated/prisma/client";
import { formatDate, href, translator, type Locale } from "@/lib/i18n";
import { FULFILLMENT, ORDER_STATUS } from "@/lib/labels";
import { formatMoney } from "@/lib/money";

type Row = Order & { user: Pick<User, "name" | "email">; fulfillment: Pick<Fulfillment, "state"> | null };

export function OrdersTable({ orders, locale }: { orders: Row[]; locale: Locale }) {
  const t = translator(locale);
  return (
    <Table head={[t("الطلب", "Order"), t("العميل", "Customer"), t("الخدمة", "Service"), t("الإجمالي", "Total"), t("الحالة", "Status"), t("التنفيذ", "Fulfilment"), t("التاريخ", "Date")]}>
      {orders.map((o) => (
        <tr key={o.id}>
          <td><Link className="font-medium whitespace-nowrap text-teal underline" dir="ltr" href={href(locale, `/admin/orders/${o.number}`)}>{o.number}</Link></td>
          <td>{o.user.name}<br /><span className="text-muted" dir="ltr">{o.user.email}</span></td>
          <td>{t(o.serviceNameAr, o.serviceNameEn)}</td>
          <td className="whitespace-nowrap">{formatMoney(o.total, o.currency, locale)}</td>
          <td><Badge tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status][locale]}</Badge></td>
          <td>{o.fulfillment ? <Badge tone={FULFILLMENT[o.fulfillment.state].tone}>{FULFILLMENT[o.fulfillment.state][locale]}</Badge> : "–"}</td>
          <td className="whitespace-nowrap">{formatDate(o.createdAt, locale)}</td>
        </tr>
      ))}
    </Table>
  );
}
