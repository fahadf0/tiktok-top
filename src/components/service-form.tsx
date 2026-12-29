"use client";

import { useState } from "react";
import { saveService } from "@/app/actions/admin";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import type { Service } from "@/generated/prisma/client";
import { translator, type Locale } from "@/lib/i18n";
import { CATEGORY } from "@/lib/labels";
import { toMajorString, toMinor } from "@/lib/money";
import { marginPercent, priceFromMargin } from "@/lib/pricing";

type Props = { locale: Locale; currency: string; service: Service | null; providers: { id: string; name: string }[] };

export function ServiceForm({ locale, currency, service: s, providers }: Props) {
  const t = translator(locale);
  const major = (n?: number) => (n == null ? "" : toMajorString(n, currency));
  const [cost, setCost] = useState(major(s?.unitCost ?? 0));
  const [price, setPrice] = useState(major(s?.unitPrice));
  const [margin, setMargin] = useState(String((s && marginPercent(s.unitCost, s.unitPrice)) ?? ""));
  const [usesBudget, setUsesBudget] = useState(s?.usesBudget ?? false);

  // Cost and margin give the price; typing a price gives the margin back.
  function reprice(nextCost: string, nextMargin: string) {
    const c = toMinor(nextCost, currency);
    if (c && nextMargin !== "" && Number.isFinite(Number(nextMargin))) setPrice(major(Math.max(0, priceFromMargin(c, Number(nextMargin)))));
  }
  function remargin(nextPrice: string) {
    const c = toMinor(cost, currency);
    const p = toMinor(nextPrice, currency);
    setMargin(c && p != null ? String(marginPercent(c, p) ?? "") : "");
  }

  const check = (name: string, label: string, value: boolean, onChange?: (v: boolean) => void) => (
    <label className="flex items-center gap-2.5 text-sm">
      <input type="checkbox" name={name} className="size-4 accent-ink" {...(onChange ? { checked: value, onChange: (e) => onChange(e.target.checked) } : { defaultChecked: value })} />
      {label}
    </label>
  );

  return (
    <ActionForm action={saveService} locale={locale} className="space-y-6">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={s?.id ?? ""} />
      <Card className="grid gap-5 sm:grid-cols-2">
        <Field label={t("الاسم بالعربية", "Arabic name")}><Input name="nameAr" dir="rtl" required minLength={2} maxLength={100} defaultValue={s?.nameAr} /></Field>
        <Field label={t("الاسم بالإنجليزية", "English name")}><Input name="nameEn" dir="ltr" required minLength={2} maxLength={100} defaultValue={s?.nameEn} /></Field>
        <Field label={t("الوصف بالعربية", "Arabic description")}><Textarea name="descriptionAr" dir="rtl" required maxLength={500} defaultValue={s?.descriptionAr} /></Field>
        <Field label={t("الوصف بالإنجليزية", "English description")}><Textarea name="descriptionEn" dir="ltr" required maxLength={500} defaultValue={s?.descriptionEn} /></Field>
        <Field label={t("الوحدة بالعربية", "Arabic unit")} hint={t("مثل: يوم، تقرير", "e.g. يوم")}><Input name="unitAr" dir="rtl" required maxLength={30} defaultValue={s?.unitAr} /></Field>
        <Field label={t("الوحدة بالإنجليزية", "English unit")} hint="e.g. day, report"><Input name="unitEn" dir="ltr" required maxLength={30} defaultValue={s?.unitEn} /></Field>
        <Field label={t("التصنيف", "Category")}><Select name="category" defaultValue={s?.category ?? "VIEWS"}>{Object.entries(CATEGORY).map(([k, v]) => <option key={k} value={k}>{v[locale]}</option>)}</Select></Field>
        <Field label={t("المعرّف في الرابط", "Link name")} hint={t("أحرف إنجليزية صغيرة وأرقام وشرطات", "Lowercase letters, digits and dashes")}><Input name="slug" dir="ltr" required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={60} defaultValue={s?.slug} /></Field>
      </Card>

      <Card className="grid gap-5 sm:grid-cols-3">
        <Field label={`${t("تكلفة الوحدة", "Unit cost")} (${currency})`}><Input name="unitCost" dir="ltr" inputMode="decimal" value={cost} onChange={(e) => { setCost(e.target.value); reprice(e.target.value, margin); }} /></Field>
        <Field label={t("هامش الربح فوق التكلفة %", "Margin over cost %")}><Input dir="ltr" inputMode="decimal" value={margin} onChange={(e) => { setMargin(e.target.value); reprice(cost, e.target.value); }} /></Field>
        <Field label={`${t("سعر البيع للوحدة", "Unit price")} (${currency})`}><Input name="unitPrice" dir="ltr" inputMode="decimal" required value={price} onChange={(e) => { setPrice(e.target.value); remargin(e.target.value); }} /></Field>
        <Field label={t("أقل كمية", "Minimum quantity")}><Input name="minQuantity" type="number" dir="ltr" min={1} required defaultValue={s?.minQuantity ?? 1} /></Field>
        <Field label={t("أكبر كمية", "Maximum quantity")}><Input name="maxQuantity" type="number" dir="ltr" min={1} required defaultValue={s?.maxQuantity ?? 1} /></Field>
        <Field label={t("ترتيب العرض", "Display order")}><Input name="sortOrder" type="number" dir="ltr" required defaultValue={s?.sortOrder ?? 0} /></Field>
        <div className="sm:col-span-3">{check("usesBudget", t("يحدد العميل ميزانية إعلانية", "The customer sets an ad budget"), usesBudget, setUsesBudget)}</div>
        {usesBudget && (
          <>
            <Field label={`${t("أقل ميزانية", "Minimum budget")} (${currency})`}><Input name="minBudget" dir="ltr" inputMode="decimal" required defaultValue={major(s?.minBudget)} /></Field>
            <Field label={`${t("أكبر ميزانية", "Maximum budget")} (${currency})`}><Input name="maxBudget" dir="ltr" inputMode="decimal" required defaultValue={major(s?.maxBudget)} /></Field>
            <Field label={t("رسوم الإدارة % من الميزانية", "Management fee, % of budget")}><Input name="budgetFee" type="number" dir="ltr" min={0} max={100} step="0.01" required defaultValue={(s?.budgetFeeBps ?? 1500) / 100} /></Field>
          </>
        )}
      </Card>

      <Card className="grid gap-5 sm:grid-cols-2">
        <Field label={t("قناة التنفيذ", "Fulfilment channel")}><Select name="provider" defaultValue={s?.provider ?? "tiktok_ads"}>{providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        <Field label={t("معرّف الخدمة لدى المزود", "Service ID at the provider")} hint={t("للمزودين ذوي الإرسال الآلي فقط", "Only for providers with automatic sending")}><Input name="providerServiceId" dir="ltr" maxLength={100} defaultValue={s?.providerServiceId ?? ""} /></Field>
        {check("requiresPost", t("يتطلب رابط منشور", "Needs a post link"), s?.requiresPost ?? true)}
        {check("requiresAdCode", t("يتطلب رمز إعلان", "Needs an ad code"), s?.requiresAdCode ?? false)}
        {check("active", t("مفعلة للعملاء", "Available to customers"), s?.active ?? true)}
      </Card>
      <SubmitButton>{t("حفظ الخدمة", "Save service")}</SubmitButton>
    </ActionForm>
  );
}
