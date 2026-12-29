import { clearAdsKeys, saveAdsKeys, syncEverything, testConnection } from "@/app/actions/admin";
import { ActionForm, ConfirmButton, SubmitButton } from "@/components/action-form";
import { ApiLogTable } from "@/components/api-log-table";
import { OrdersTable } from "@/components/orders-table";
import { Pager, PAGE_SIZE, pageOf } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { Badge, Card, Empty } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { asLocale, href, translator } from "@/lib/i18n";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { paymentProviderReady } from "@/server/payments";
import { requireStaff } from "@/server/session";
import { adsCredentials, type Source } from "@/server/settings";
import { loginKitEnabled } from "@/server/tiktok";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ errors?: string; page?: string }> };

export default async function AdminApi({ params, searchParams }: Props) {
  await requireStaff("ADMIN");
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  const q = await searchParams;
  const page = pageOf(q.page);
  const where = q.errors === "1" ? { ok: false } : {};
  const [ads, logs, total, sent] = await Promise.all([
    adsCredentials(),
    db.apiLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.apiLog.count({ where }),
    db.order.findMany({ where: { fulfillment: { state: "SENT" } }, orderBy: { fulfillment: { sentAt: "desc" } }, take: 8, include: { user: true, fulfillment: true } }),
  ]);
  const source = (s: Source) =>
    s === "env" ? <Badge tone="good">{t("من متغيرات البيئة", "From environment")}</Badge> : s === "admin" ? <Badge tone="good">{t("محفوظ ومشفر", "Saved, encrypted")}</Badge> : <Badge tone="warn">{t("غير مضبوط", "Not set")}</Badge>;
  const ready = (ok: boolean) => <Badge tone={ok ? "good" : "warn"}>{ok ? t("مضبوط", "Set") : t("غير مضبوط", "Not set")}</Badge>;
  const path = href(locale, "/admin/api");
  return (
    <>
      <h1 className="text-2xl font-bold">{t("التكامل وAPI", "API")}</h1>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card className="space-y-4">
          <h2 className="font-semibold">{t("إعلانات TikTok", "TikTok Ads")}</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt>{t("مفتاح الوصول", "Access token")}</dt><dd>{source(ads.tokenSource)}</dd></div>
            <div className="flex justify-between"><dt>{t("معرّف المعلن", "Advertiser ID")}</dt><dd className="flex gap-2">{ads.advertiserId && <code dir="ltr">{ads.advertiserId}</code>}{source(ads.idSource)}</dd></div>
          </dl>
          <ActionForm action={saveAdsKeys} locale={locale} className="space-y-3 border-t pt-4">
            <Field label={t("مفتاح جديد", "New token")} hint={ads.tokenSource === "env" ? t("المفتاح مضبوط في متغيرات البيئة، وله الأولوية.", "The token is set in the environment, which takes priority.") : t("يُحفظ مشفراً ولا يُعرض مرة أخرى.", "Stored encrypted and never shown again.")}>
              <Input name="token" type="password" dir="ltr" autoComplete="off" disabled={ads.tokenSource === "env"} />
            </Field>
            <Field label={t("معرّف المعلن", "Advertiser ID")}><Input name="advertiserId" dir="ltr" inputMode="numeric" disabled={ads.idSource === "env"} defaultValue={ads.idSource === "admin" ? ads.advertiserId : ""} /></Field>
            <SubmitButton size="sm">{t("حفظ", "Save")}</SubmitButton>
          </ActionForm>
          <div className="flex flex-wrap gap-3 border-t pt-4">
            <ActionForm action={testConnection} locale={locale}><input type="hidden" name="provider" value="tiktok_ads" /><SubmitButton size="sm" variant="outline">{t("اختبار الاتصال وعرض الرصيد", "Test connection and show balance")}</SubmitButton></ActionForm>
            {(ads.tokenSource === "admin" || ads.idSource === "admin") && <ActionForm action={clearAdsKeys} locale={locale}><ConfirmButton size="sm" variant="danger" confirm={t("تأكيد الحذف", "Confirm removal")}>{t("حذف المفتاح المحفوظ", "Remove saved key")}</ConfirmButton></ActionForm>}
          </div>
        </Card>
        <Card className="space-y-4">
          <h2 className="font-semibold">{t("بقية الخدمات", "Other services")}</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt>{t("بوابة الدفع", "Payment gateway")}: {env().PAYMENT_PROVIDER === "tap" ? "Tap" : t("تجريبية", "Sandbox")}</dt><dd>{ready(paymentProviderReady())}</dd></div>
            <div className="flex justify-between"><dt>{t("ربط حسابات TikTok للعملاء", "Customer TikTok connection")}</dt><dd>{ready(loginKitEnabled())}</dd></div>
          </dl>
          <p className="text-sm text-muted">{t("تُضبط هذه المفاتيح في متغيرات البيئة فقط.", "These keys are set only in the environment.")}</p>
          <ActionForm action={syncEverything} locale={locale} className="border-t pt-4"><SubmitButton size="sm">{t("مزامنة كل الطلبات والمدفوعات", "Sync all orders and payments")}</SubmitButton></ActionForm>
        </Card>
      </div>

      <h2 className="font-semibold">{t("آخر الطلبات المرسلة", "Latest sent orders")}</h2>
      {sent.length ? <OrdersTable orders={sent} locale={locale} /> : <Empty>{t("لم يُرسل أي طلب بعد.", "Nothing has been sent yet.")}</Empty>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{t("سجل API", "API log")}</h2>
        <Button asChild size="sm" variant="outline"><a href={q.errors === "1" ? path : `${path}?errors=1`}>{q.errors === "1" ? t("عرض الكل", "Show all") : t("الأخطاء فقط", "Errors only")}</a></Button>
      </div>
      <ApiLogTable logs={logs} locale={locale} />
      <Pager page={page} total={total} path={path} query={{ errors: q.errors === "1" ? "1" : undefined }} locale={locale} />
    </>
  );
}
