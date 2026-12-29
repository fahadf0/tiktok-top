import Link from "next/link";
import { deleteService, toggleService } from "@/app/actions/admin";
import { ActionForm, ConfirmButton, SubmitButton } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Badge, Empty, Table } from "@/components/ui/card";
import { asLocale, href, translator } from "@/lib/i18n";
import { CATEGORY } from "@/lib/labels";
import { formatMoney } from "@/lib/money";
import { marginPercent } from "@/lib/pricing";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { provider } from "@/server/providers";
import { requireStaff } from "@/server/session";

export default async function AdminServices({ params }: { params: Promise<{ locale: string }> }) {
  await requireStaff("ADMIN");
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  const services = await db.service.findMany({ where: { deletedAt: null }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  const money = (n: number) => formatMoney(n, env().CURRENCY, locale);
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("الخدمات", "Services")}</h1>
        <Button asChild size="sm"><Link href={href(locale, "/admin/services/new")}>{t("إضافة خدمة", "Add service")}</Link></Button>
      </div>
      {services.length === 0 ? <Empty>{t("لا توجد خدمات. أضف أول خدمة ليتمكن العملاء من الطلب.", "No services. Add the first one so customers can order.")}</Empty> : (
        <Table head={[t("الخدمة", "Service"), t("السعر", "Price"), t("هامش الربح", "Margin"), t("القناة", "Channel"), t("الحالة", "Status"), ""]}>
          {services.map((s) => {
            const margin = marginPercent(s.unitCost, s.unitPrice);
            const channel = provider(s.provider);
            return (
              <tr key={s.id}>
                <td><Link className="font-medium text-teal underline" href={href(locale, `/admin/services/${s.id}`)}>{t(s.nameAr, s.nameEn)}</Link><br /><span className="text-muted">{CATEGORY[s.category][locale]}</span></td>
                <td className="whitespace-nowrap">{money(s.unitPrice)}{s.usesBudget && <><br /><span className="text-muted">+ {s.budgetFeeBps / 100}%</span></>}</td>
                <td>{margin == null ? "–" : `${margin}%`}</td>
                <td>{t(channel.nameAr, channel.nameEn)}{s.providerServiceId && <><br /><code className="text-muted" dir="ltr">{s.providerServiceId}</code></>}</td>
                <td><Badge tone={s.active ? "good" : "neutral"}>{s.active ? t("مفعلة", "On") : t("معطلة", "Off")}</Badge></td>
                <td>
                  <div className="flex flex-wrap gap-2">
                    <ActionForm action={toggleService} locale={locale}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="active" value={String(!s.active)} /><SubmitButton size="sm" variant="outline">{s.active ? t("تعطيل", "Disable") : t("تفعيل", "Enable")}</SubmitButton></ActionForm>
                    <ActionForm action={deleteService} locale={locale}><input type="hidden" name="id" value={s.id} /><ConfirmButton size="sm" variant="danger" confirm={t("تأكيد الحذف", "Confirm delete")}>{t("حذف", "Delete")}</ConfirmButton></ActionForm>
                  </div>
                </td>
              </tr>
            );
          })}
        </Table>
      )}
    </>
  );
}
