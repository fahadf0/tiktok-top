import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { Service } from "@/generated/prisma/client";
import { formatNumber, href, translator, type Locale } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";

export function ServiceCard({ service: s, locale, currency, query = "" }: { service: Service; locale: Locale; currency: string; query?: string }) {
  const t = translator(locale);
  const money = (n: number) => formatMoney(n, currency, locale);
  return (
    <article className="flex flex-col rounded-xl border bg-surface p-5">
      <h3 className="text-lg font-semibold">{t(s.nameAr, s.nameEn)}</h3>
      <p className="mt-2 flex-1 leading-relaxed text-muted">{t(s.descriptionAr, s.descriptionEn)}</p>
      <p className="mt-5">
        <span className="font-display text-2xl font-bold">{money(s.unitPrice)}</span>
        <span className="text-sm text-muted"> / {t(s.unitAr, s.unitEn)}</span>
      </p>
      <dl className="mt-3 space-y-1 text-sm text-muted">
        <div className="flex justify-between gap-3">
          <dt>{t("الكمية", "Quantity")}</dt>
          <dd>{t(`من ${formatNumber(s.minQuantity, locale)} إلى ${formatNumber(s.maxQuantity, locale)}`, `${formatNumber(s.minQuantity, locale)} to ${formatNumber(s.maxQuantity, locale)}`)}</dd>
        </div>
        {s.usesBudget && (
          <>
            <div className="flex justify-between gap-3">
              <dt>{t("ميزانية الإعلان", "Ad budget")}</dt>
              <dd>{t(`من ${money(s.minBudget)} إلى ${money(s.maxBudget)}`, `${money(s.minBudget)} to ${money(s.maxBudget)}`)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>{t("رسوم الإدارة", "Management fee")}</dt>
              <dd>{t(`${s.budgetFeeBps / 100}% من الميزانية`, `${s.budgetFeeBps / 100}% of the budget`)}</dd>
            </div>
          </>
        )}
      </dl>
      <Button asChild className="mt-5"><Link href={href(locale, `/order?service=${s.slug}${query}`)}>{t("اطلب الخدمة", "Order this service")}</Link></Button>
    </article>
  );
}
