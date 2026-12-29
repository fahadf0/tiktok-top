import type { NextRequest } from "next/server";
import { toCsv } from "@/lib/csv";
import { asLocale, translator } from "@/lib/i18n";
import { ORDER_STATUS } from "@/lib/labels";
import { toMajorString } from "@/lib/money";
import { db } from "@/server/db";
import { orderWhere } from "@/server/reports";
import { requireStaff } from "@/server/session";

const MAX_ROWS = 20_000;

export async function GET(request: NextRequest) {
  await requireStaff();
  const q = Object.fromEntries(request.nextUrl.searchParams);
  const locale = asLocale(q.locale ?? "ar");
  const t = translator(locale);
  const orders = await db.order.findMany({ where: orderWhere(q), orderBy: { createdAt: "desc" }, take: MAX_ROWS, include: { user: true, fulfillment: true } });
  const head = [
    t("رقم الطلب", "Order"), t("التاريخ", "Date"), t("الحالة", "Status"), t("العميل", "Customer"), t("البريد", "Email"), t("الخدمة", "Service"), t("الحساب", "Account"),
    t("المنشور", "Post"), t("الكمية", "Quantity"), t("الميزانية", "Budget"), t("الإجمالي", "Total"), t("التكلفة", "Cost"), t("العملة", "Currency"), t("الرقم الخارجي", "External ID"),
  ];
  const rows = orders.map((o) => {
    const major = (n: number) => Number(toMajorString(n, o.currency));
    return [
      o.number, o.createdAt.toISOString(), ORDER_STATUS[o.status][locale], o.user.name, o.user.email, t(o.serviceNameAr, o.serviceNameEn), o.tiktokUsername,
      o.postUrl, o.quantity, major(o.budget), major(o.total), major(o.cost), o.currency,
      // Long numeric IDs lose digits in Excel unless they are text.
      o.fulfillment?.externalId ? `\u200E${o.fulfillment.externalId}` : "",
    ];
  });
  return new Response(toCsv([head, ...rows]), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="orders-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}
