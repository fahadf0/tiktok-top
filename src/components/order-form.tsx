"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { placeOrder } from "@/app/actions/account";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, Notice } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { formatNumber, href, translator, type Locale } from "@/lib/i18n";
import { formatMoney, toMajorString, toMinor } from "@/lib/money";
import { quote, type Priceable } from "@/lib/pricing";

export type OrderService = Priceable & {
  slug: string;
  name: string;
  unit: string;
  requiresPost: boolean;
  requiresAdCode: boolean;
};

export function OrderForm(p: {
  locale: Locale;
  currency: string;
  services: OrderService[];
  initial: { service: string; username: string; post: string };
  submissionKey: string;
}) {
  const { locale, currency } = p;
  const t = translator(locale);
  const [slug, setSlug] = useState(p.initial.service);
  const service = p.services.find((s) => s.slug === slug) ?? p.services[0]!;
  const [quantity, setQuantity] = useState(String(service.minQuantity));
  const [budget, setBudget] = useState(toMajorString(service.minBudget, currency));

  const result = useMemo(() => {
    const minor = service.usesBudget ? toMinor(budget, currency) : 0;
    return minor === null ? ({ ok: false, error: "budget" } as const) : quote(service, Number(quantity), minor);
  }, [service, quantity, budget, currency]);

  const money = (n: number) => formatMoney(n, currency, locale);
  const num = (n: number) => formatNumber(n, locale);

  function choose(next: string) {
    const s = p.services.find((x) => x.slug === next)!;
    setSlug(next);
    setQuantity(String(s.minQuantity));
    setBudget(toMajorString(s.minBudget, currency));
  }

  return (
    <ActionForm action={placeOrder} locale={locale} className="grid items-start gap-6 lg:grid-cols-[1fr_21rem]">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="submissionKey" value={p.submissionKey} />
      <input type="hidden" name="expectedTotal" value={result.ok ? result.quote.total : ""} />

      <Card className="space-y-5">
        <Field label={t("الخدمة", "Service")}>
          <Select name="service" value={slug} onChange={(e) => choose(e.target.value)}>
            {p.services.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
          </Select>
        </Field>
        <Field label={t("اسم المستخدم في TikTok", "TikTok username")}>
          <Input name="username" required dir="ltr" defaultValue={p.initial.username} autoCapitalize="none" spellCheck={false} placeholder="@name" />
        </Field>
        <Field label={service.requiresPost ? t("رابط المنشور", "Post link") : t("رابط المنشور (اختياري)", "Post link (optional)")}>
          <Input name="post" required={service.requiresPost} dir="ltr" defaultValue={p.initial.post} placeholder="https://www.tiktok.com/@…/video/…" />
        </Field>
        {service.requiresAdCode && (
          <Field
            label={t("رمز الإعلان للمنشور", "Ad code for the post")}
            hint={t("في تطبيق TikTok: افتح المنشور، ثم النقاط الثلاث، ثم إعدادات الإعلان، ثم أنشئ الرمز وانسخه.", "In the TikTok app: open the post, tap the three dots, then Ad settings, then generate and copy the code.")}
          >
            <Input name="adCode" required dir="ltr" autoComplete="off" />
          </Field>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={`${t("الكمية", "Quantity")} (${service.unit})`} hint={t(`من ${num(service.minQuantity)} إلى ${num(service.maxQuantity)}`, `${num(service.minQuantity)} to ${num(service.maxQuantity)}`)}>
            <Input name="quantity" type="number" required inputMode="numeric" dir="ltr" min={service.minQuantity} max={service.maxQuantity} step={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          </Field>
          {service.usesBudget && (
            <Field label={`${t("ميزانية الإعلان", "Ad budget")} (${currency})`} hint={t(`من ${money(service.minBudget)} إلى ${money(service.maxBudget)}`, `${money(service.minBudget)} to ${money(service.maxBudget)}`)}>
              <Input name="budget" required inputMode="decimal" dir="ltr" value={budget} onChange={(e) => setBudget(e.target.value)} />
            </Field>
          )}
        </div>
        <Field label={t("ملاحظات للفريق (اختياري)", "Notes for the team (optional)")}><Textarea name="notes" maxLength={1000} /></Field>
      </Card>

      <Card className="space-y-4 lg:sticky lg:top-6">
        <h2 className="text-lg font-semibold">{t("ملخص الطلب", "Order summary")}</h2>
        {result.ok ? (
          <dl className="space-y-2 text-sm" aria-live="polite">
            <Row k={t("سعر الخدمة", "Service price")} v={money(result.quote.subtotal)} />
            {service.usesBudget && <Row k={t("ميزانية الإعلان", "Ad budget")} v={money(result.quote.budget)} />}
            {service.usesBudget && <Row k={t(`رسوم الإدارة ${service.budgetFeeBps / 100}%`, `Management fee ${service.budgetFeeBps / 100}%`)} v={money(result.quote.budgetFee)} />}
            <div className="flex items-baseline justify-between border-t pt-3 text-base font-semibold">
              <dt>{t("الإجمالي", "Total")}</dt>
              <dd className="font-display text-2xl" data-testid="total">{money(result.quote.total)}</dd>
            </div>
          </dl>
        ) : (
          <Notice tone="warn">{result.error === "budget" ? t("أدخل ميزانية ضمن الحدود لعرض الإجمالي.", "Enter a budget within the limits to see the total.") : t("أدخل كمية ضمن الحدود لعرض الإجمالي.", "Enter a quantity within the limits to see the total.")}</Notice>
        )}
        <label className="flex items-start gap-2.5 text-sm leading-relaxed">
          <input type="checkbox" name="agree" required className="mt-1 size-4 accent-ink" />
          <span>
            {t("أوافق على", "I agree to the")} <Link className="text-teal underline" target="_blank" href={href(locale, "/terms")}>{t("الشروط", "terms")}</Link>
            {t("، وأفهم أن نتائج الإعلان غير مضمونة.", ", and understand that ad results are not guaranteed.")}
          </span>
        </label>
        <SubmitButton variant="accent" className="w-full" disabled={!result.ok}>{t("تأكيد الطلب والمتابعة للدفع", "Confirm and continue to payment")}</SubmitButton>
      </Card>
    </ActionForm>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>
);
