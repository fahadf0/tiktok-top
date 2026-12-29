import Link from "next/link";
import { notFound } from "next/navigation";
import { changeStatus, linkCampaign, markNotSent, refundPayment, retryDispatch, syncOne } from "@/app/actions/admin";
import { ActionForm, ConfirmButton, SubmitButton } from "@/components/action-form";
import { ApiLogTable } from "@/components/api-log-table";
import { Metrics } from "@/components/metrics";
import { Badge, Card, Notice, Table } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { asLocale, formatDate, formatNumber, href, translator } from "@/lib/i18n";
import { FULFILLMENT, ORDER_STATUS, PAYMENT } from "@/lib/labels";
import { formatMoney } from "@/lib/money";
import { db } from "@/server/db";
import { manualTransitions } from "@/server/orders";
import { provider } from "@/server/providers";
import { requireStaff } from "@/server/session";

export default async function AdminOrder({ params }: { params: Promise<{ locale: string; number: string }> }) {
  const staff = await requireStaff();
  const p = await params;
  const locale = asLocale(p.locale);
  const t = translator(locale);
  const order = await db.order.findUnique({
    where: { number: p.number },
    include: { user: true, service: true, fulfillment: true, payments: { orderBy: { createdAt: "desc" } }, events: { orderBy: { createdAt: "desc" } } },
  });
  if (!order) notFound();
  const [logs, actors] = await Promise.all([
    db.apiLog.findMany({ where: { orderId: order.id }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.user.findMany({ where: { id: { in: order.events.map((e) => e.actor) } }, select: { id: true, name: true } }),
  ]);
  const money = (n: number) => formatMoney(n, order.currency, locale);
  const f = order.fulfillment;
  const channel = provider(f?.provider ?? order.service.provider);
  const refunding = order.payments.some((x) => x.status === "REFUND_PENDING" && !x.surplus);
  const next = refunding ? [] : manualTransitions(order);
  const actor = (id: string) =>
    id === "system" ? t("النظام", "System") : id === "customer" ? t("العميل", "Customer") : (actors.find((a) => a.id === id)?.name ?? t("موظف سابق", "Former staff"));
  const id = <input type="hidden" name="orderId" value={order.id} />;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold" dir="ltr">{order.number}</h1>
        <Badge tone={ORDER_STATUS[order.status].tone}>{ORDER_STATUS[order.status][locale]}</Badge>
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card>
          <h2 className="mb-4 font-semibold">{t("التفاصيل", "Details")}</h2>
          <dl className="space-y-2.5 text-sm">
            <Row k={t("العميل", "Customer")}><Link className="text-teal underline" href={href(locale, `/admin/customers/${order.userId}`)}>{order.user.name}</Link></Row>
            <Row k={t("الخدمة", "Service")}>{t(order.serviceNameAr, order.serviceNameEn)}</Row>
            <Row k={t("الحساب", "Account")}><a className="text-teal underline" dir="ltr" href={`https://www.tiktok.com/@${order.tiktokUsername}`} target="_blank" rel="noreferrer">@{order.tiktokUsername}</a></Row>
            {order.postUrl && <Row k={t("المنشور", "Post")}><a className="text-teal underline" href={order.postUrl} target="_blank" rel="noreferrer">{t("عرض في TikTok", "View on TikTok")}</a></Row>}
            {order.adCode && <Row k={t("رمز الإعلان", "Ad code")}><code className="break-all select-all" dir="ltr">{order.adCode}</code></Row>}
            {order.notes && <Row k={t("ملاحظات العميل", "Customer notes")}><span className="whitespace-pre-line">{order.notes}</span></Row>}
            <Row k={t("الكمية", "Quantity")}>{formatNumber(order.quantity, locale)} × {money(order.unitPrice)}</Row>
            {order.budget > 0 && <Row k={t("ميزانية الإعلان", "Ad budget")}>{money(order.budget)}</Row>}
            {order.budgetFee > 0 && <Row k={t("رسوم الإدارة", "Management fee")}>{money(order.budgetFee)}</Row>}
            <Row k={t("الإجمالي", "Total")}><strong>{money(order.total)}</strong></Row>
            <Row k={t("التكلفة", "Cost")}>{money(order.cost)}</Row>
            <Row k={t("الربح", "Profit")}>{money(order.total - order.cost)}</Row>
          </dl>
        </Card>

        <div className="space-y-6">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">{t("التنفيذ", "Fulfilment")}: {t(channel.nameAr, channel.nameEn)}</h2>
              {f && <Badge tone={FULFILLMENT[f.state].tone}>{FULFILLMENT[f.state][locale]}</Badge>}
            </div>
            {!f && <p className="text-sm text-muted">{t("يبدأ التنفيذ بعد تأكيد الدفع.", "Fulfilment starts after payment is confirmed.")}</p>}
            {f && (
              <>
                <dl className="space-y-2 text-sm">
                  {f.externalId && <Row k={t("الرقم الخارجي", "External ID")}><code dir="ltr">{f.externalId}</code></Row>}
                  {f.externalStatus && <Row k={t("الحالة لدى المزود", "Provider status")}><code dir="ltr">{f.externalStatus}</code></Row>}
                  {channel.submit && <Row k={t("محاولات الإرسال", "Send attempts")}>{formatNumber(f.attempts, locale)}</Row>}
                  {f.syncedAt && <Row k={t("آخر مزامنة", "Last sync")}>{formatDate(f.syncedAt, locale, true)}</Row>}
                </dl>
                <Metrics data={f.metrics} locale={locale} />
                {f.lastError && <Notice tone="bad" dir="auto">{f.lastError}</Notice>}
                {f.state === "UNKNOWN" && (
                  <ActionForm action={markNotSent} locale={locale} className="space-y-2">
                    {id}
                    <p className="text-sm">{t("قد يكون الطلب وصل للمزود. ابحث عنه لديه: إن وجدته فاربط رقمه، وإن لم تجده فأكد ذلك لتتمكن من إعادة الإرسال.", "The order may have reached the provider. Look for it there: if you find it, link its ID; if not, confirm that so you can retry.")}</p>
                    <ConfirmButton size="sm" variant="outline" confirm={t("نعم، لم يصل", "Yes, it never arrived")}>{t("لم يصل إلى المزود", "It never arrived")}</ConfirmButton>
                  </ActionForm>
                )}
                {f.state === "FAILED" && channel.submit && <ActionForm action={retryDispatch} locale={locale}>{id}<SubmitButton size="sm">{t("إعادة الإرسال", "Retry")}</SubmitButton></ActionForm>}
                {f.state === "SENT" && channel.sync && <ActionForm action={syncOne} locale={locale}>{id}<SubmitButton size="sm" variant="outline">{t("مزامنة الآن", "Sync now")}</SubmitButton></ActionForm>}
                {f.state !== "CANCELLED" && f.state !== "SENDING" && order.status !== "REFUNDED" && (
                  <ActionForm action={linkCampaign} locale={locale} className="border-t pt-4">
                    {id}
                    <Field label={t("رقم الحملة أو المرجع الخارجي", "Campaign ID or external reference")} hint={!f.externalId ? t("أنشئ الحملة لدى المزود ثم الصق رقمها هنا. ينتقل الطلب إلى قيد التنفيذ.", "Create the campaign with the provider, then paste its ID here. The order moves to In progress.") : undefined}>
                      <div className="flex gap-2"><Input name="externalId" dir="ltr" required defaultValue={f.externalId ?? ""} /><SubmitButton variant="outline">{t("ربط", "Link")}</SubmitButton></div>
                    </Field>
                  </ActionForm>
                )}
              </>
            )}
          </Card>

          <Card>
            <h2 className="mb-4 font-semibold">{t("تغيير الحالة", "Change status")}</h2>
            {refunding ? (
              <p className="text-sm text-muted">{t("الاسترداد قيد المعالجة.", "A refund is in progress.")}</p>
            ) : next.length === 0 ? (
              <p className="text-sm text-muted">{t("هذه حالة نهائية.", "This status is final.")}</p>
            ) : (
              <ActionForm action={changeStatus} locale={locale} className="space-y-3">
                {id}
                <Select name="to" key={order.status} aria-label={t("الحالة الجديدة", "New status")}>{next.map((s) => <option key={s} value={s}>{ORDER_STATUS[s][locale]}</option>)}</Select>
                <Input name="note" maxLength={500} placeholder={t("ملاحظة داخلية (اختياري)", "Internal note (optional)")} aria-label={t("ملاحظة داخلية", "Internal note")} />
                <SubmitButton>{t("حفظ الحالة", "Save status")}</SubmitButton>
              </ActionForm>
            )}
          </Card>
        </div>
      </div>

      <h2 className="font-semibold">{t("المدفوعات", "Payments")}</h2>
      {order.payments.length === 0 ? <p className="text-sm text-muted">{t("لا توجد محاولات دفع.", "No payment attempts.")}</p> : (
        <Table head={[t("المرجع", "Reference"), t("المبلغ", "Amount"), t("الحالة", "Status"), t("التاريخ", "Date"), ""]}>
          {order.payments.map((x) => (
            <tr key={x.id}>
              <td><code className="break-all" dir="ltr">{x.providerRef ?? "–"}</code></td>
              <td>{formatMoney(x.amount, x.currency, locale)}</td>
              <td><Badge tone={PAYMENT[x.status].tone}>{PAYMENT[x.status][locale]}</Badge> {x.surplus && <Badge tone="bad">{t("دفعة زائدة", "Extra payment")}</Badge>}</td>
              <td className="whitespace-nowrap">{formatDate(x.createdAt, locale, true)}</td>
              <td>
                {staff.role === "ADMIN" && (x.status === "CAPTURED" || x.status === "REFUND_PENDING") && (
                  <ActionForm action={refundPayment} locale={locale}>
                    <input type="hidden" name="paymentId" value={x.id} />
                    <ConfirmButton size="sm" variant="danger" confirm={t(`أعد ${formatMoney(x.amount, x.currency, locale)}`, `Refund ${formatMoney(x.amount, x.currency, locale)}`)}>{t("استرداد كامل", "Refund in full")}</ConfirmButton>
                  </ActionForm>
                )}
              </td>
            </tr>
          ))}
        </Table>
      )}

      <h2 className="font-semibold">{t("السجل", "History")}</h2>
      <Card>
        <ol className="space-y-3 text-sm">
          {order.events.map((e) => (
            <li key={e.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1">
              <span>{e.to && <strong className="me-2">{ORDER_STATUS[e.to][locale]}</strong>}<span dir="auto">{e.note}</span></span>
              <span className="text-muted"><bdi>{actor(e.actor)}</bdi> · <bdi>{formatDate(e.createdAt, locale, true)}</bdi></span>
            </li>
          ))}
        </ol>
      </Card>

      <h2 className="font-semibold">{t("ردود API", "API responses")}</h2>
      <ApiLogTable logs={logs} locale={locale} />
    </>
  );
}

const Row = ({ k, children }: { k: string; children: React.ReactNode }) => (
  <div className="flex justify-between gap-4"><dt className="shrink-0 text-muted">{k}</dt><dd className="min-w-0 text-end">{children}</dd></div>
);
