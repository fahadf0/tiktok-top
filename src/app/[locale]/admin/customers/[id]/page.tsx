import Link from "next/link";
import { notFound } from "next/navigation";
import { updateCustomer } from "@/app/actions/admin";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { OrdersTable } from "@/components/orders-table";
import { Badge, Card, Empty, Table } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/form";
import { asLocale, formatDate, href, translator } from "@/lib/i18n";
import { PAYMENT, ROLE } from "@/lib/labels";
import { formatMoney } from "@/lib/money";
import { db } from "@/server/db";
import { requireStaff } from "@/server/session";

export default async function Customer({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const staff = await requireStaff();
  const p = await params;
  const locale = asLocale(p.locale);
  const t = translator(locale);
  const user = await db.user.findUnique({ where: { id: p.id } });
  if (!user) notFound();
  const [orders, payments] = await Promise.all([
    db.order.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 50, include: { user: true, fulfillment: true } }),
    db.payment.findMany({ where: { order: { userId: user.id } }, orderBy: { createdAt: "desc" }, take: 50, include: { order: { select: { number: true } } } }),
  ]);
  return (
    <>
      <div>
        <h1 className="text-2xl font-bold">{user.name}</h1>
        <p className="text-muted"><span dir="ltr">{user.email}</span>, {t("انضم في", "joined")} {formatDate(user.createdAt, locale)}</p>
      </div>
      {staff.role === "ADMIN" && staff.id !== user.id && (
        <Card>
          <ActionForm action={updateCustomer} locale={locale} className="space-y-4">
            <input type="hidden" name="id" value={user.id} />
            <Field label={t("الصلاحية", "Role")} hint={t("الدعم يدير الطلبات ويرى العملاء. المدير يصل إلى كل شيء.", "Support manages orders and sees customers. Admin can do everything.")}>
              <Select name="role" defaultValue={user.role} className="max-w-xs">{Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v[locale]}</option>)}</Select>
            </Field>
            <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" name="disabled" defaultChecked={user.disabled} className="size-4 accent-ink" />{t("إيقاف الحساب وتسجيل خروجه فوراً", "Disable this account and sign it out now")}</label>
            <SubmitButton size="sm">{t("حفظ", "Save")}</SubmitButton>
          </ActionForm>
        </Card>
      )}
      <h2 className="font-semibold">{t("سجل الطلبات", "Orders")}</h2>
      {orders.length ? <OrdersTable orders={orders} locale={locale} /> : <Empty>{t("لا توجد طلبات.", "No orders.")}</Empty>}
      <h2 className="font-semibold">{t("سجل المدفوعات", "Payments")}</h2>
      {payments.length === 0 ? <Empty>{t("لا توجد مدفوعات.", "No payments.")}</Empty> : (
        <Table head={[t("الطلب", "Order"), t("المبلغ", "Amount"), t("الحالة", "Status"), t("المرجع", "Reference"), t("التاريخ", "Date")]}>
          {payments.map((x) => (
            <tr key={x.id}>
              <td><Link className="text-teal underline" dir="ltr" href={href(locale, `/admin/orders/${x.order.number}`)}>{x.order.number}</Link></td>
              <td>{formatMoney(x.amount, x.currency, locale)}</td>
              <td><Badge tone={PAYMENT[x.status].tone}>{PAYMENT[x.status][locale]}</Badge></td>
              <td><code className="break-all" dir="ltr">{x.providerRef ?? "–"}</code></td>
              <td className="whitespace-nowrap">{formatDate(x.createdAt, locale, true)}</td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
