import { saveBrand } from "@/app/actions/admin";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { asLocale, translator } from "@/lib/i18n";
import { requireStaff } from "@/server/session";
import { publicSettings } from "@/server/settings";

export default async function Settings({ params }: { params: Promise<{ locale: string }> }) {
  await requireStaff("ADMIN");
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  const s = await publicSettings();
  return (
    <>
      <h1 className="text-2xl font-bold">{t("الإعدادات", "Settings")}</h1>
      <Card className="max-w-xl">
        <ActionForm action={saveBrand} locale={locale} className="space-y-4">
          <Field label={t("اسم العلامة بالعربية", "Brand name in Arabic")}><Input name="brandAr" dir="rtl" required maxLength={40} defaultValue={s.brandAr} /></Field>
          <Field label={t("اسم العلامة بالإنجليزية", "Brand name in English")}><Input name="brandEn" dir="ltr" required maxLength={40} defaultValue={s.brandEn} /></Field>
          <Field label={t("بريد الدعم", "Support email")} hint={t("يظهر للعملاء أسفل كل صفحة.", "Shown to customers at the bottom of every page.")}><Input name="supportEmail" type="email" dir="ltr" defaultValue={s.supportEmail} /></Field>
          <SubmitButton>{t("حفظ", "Save")}</SubmitButton>
        </ActionForm>
      </Card>
    </>
  );
}
