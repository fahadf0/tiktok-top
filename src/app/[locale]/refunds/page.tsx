import type { Metadata } from "next";
import { Legal } from "@/components/legal";
import { asLocale, translator } from "@/lib/i18n";

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: translator(asLocale((await params).locale))("سياسة الاسترداد", "Refund policy") };
}

export default async function Page({ params }: Props) {
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  return (
    <Legal
      locale={locale}
      title={t("سياسة الاسترداد", "Refund policy")}
      sections={[
        { title: t("قبل بدء التنفيذ", "Before work starts"), body: t("تسترد المبلغ كاملاً إذا طلبت الإلغاء قبل بدء التنفيذ.", "You get a full refund if you cancel before work starts.") },
        { title: t("بعد بدء التنفيذ", "After work starts"), body: t("ميزانية الإعلان التي صُرفت لدى TikTok لا تُسترد. تواصل مع الدعم لمراجعة المبلغ المتبقي.", "Ad budget already spent with TikTok cannot be refunded. Contact support to review what remains.") },
        { title: t("إذا تعذر التنفيذ", "If we cannot deliver"), body: t("إذا رفضت TikTok الإعلان أو تعذر علينا التنفيذ، نعيد ما لم يُصرف إلى وسيلة الدفع نفسها. تعتمد مدة ظهوره على البنك.", "If TikTok rejects the ad or we cannot deliver, we return what was not spent to the same payment method. How soon it shows depends on your bank.") },
      ]}
    />
  );
}
