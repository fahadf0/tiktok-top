import Link from "next/link";
import { Pager, PAGE_SIZE, pageOf } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { Badge, Empty, Table } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { asLocale, formatDate, formatNumber, href, translator } from "@/lib/i18n";
import { ROLE } from "@/lib/labels";
import { db } from "@/server/db";
import { requireStaff } from "@/server/session";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string; page?: string }> };

export default async function Customers({ params, searchParams }: Props) {
  await requireStaff();
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  const query = await searchParams;
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  const page = pageOf(query.page);
  const where = q ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { email: { contains: q, mode: "insensitive" as const } }] } : {};
  const [users, total] = await Promise.all([
    db.user.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: { _count: { select: { orders: true } } } }),
    db.user.count({ where }),
  ]);
  const path = href(locale, "/admin/customers");
  return (
    <>
      <h1 className="text-2xl font-bold">{t("العملاء", "Customers")}</h1>
      <form action={path} className="flex gap-2"><Input name="q" type="search" defaultValue={q} aria-label={t("بحث", "Search")} placeholder={t("الاسم أو البريد", "Name or email")} /><Button>{t("بحث", "Search")}</Button></form>
      {users.length === 0 ? <Empty>{t("لا يوجد عملاء يطابقون البحث.", "No customers match.")}</Empty> : (
        <Table head={[t("الاسم", "Name"), t("البريد", "Email"), t("الطلبات", "Orders"), t("الصلاحية", "Role"), t("تاريخ التسجيل", "Joined")]}>
          {users.map((u) => (
            <tr key={u.id}>
              <td><Link className="font-medium text-teal underline" href={`${path}/${u.id}`}>{u.name}</Link></td>
              <td><span dir="ltr">{u.email}</span></td>
              <td>{formatNumber(u._count.orders, locale)}</td>
              <td>{ROLE[u.role][locale]} {u.disabled && <Badge tone="bad">{t("موقوف", "Disabled")}</Badge>}</td>
              <td className="whitespace-nowrap">{formatDate(u.createdAt, locale)}</td>
            </tr>
          ))}
        </Table>
      )}
      <Pager page={page} total={total} path={path} query={{ q }} locale={locale} />
    </>
  );
}
