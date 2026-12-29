import type { Metadata } from "next";
import { Legal } from "@/components/legal";
import { asLocale, translator } from "@/lib/i18n";

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: translator(asLocale((await params).locale))("الشروط والأحكام", "Terms and conditions") };
}

export default async function Page({ params }: Props) {
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  return (
    <Legal
      locale={locale}
      title={t("الشروط والأحكام", "Terms and conditions")}
      sections={[
        { title: t("الخدمة", "The service"), body: t("نقدم خدمات تسويق لحسابات TikTok عبر إعلاناته الرسمية وعمل فريقنا. لا نبيع متابعين أو إعجابات أو مشاهدات مصطنعة، ولا نستخدم حسابات آلية.", "We provide marketing for TikTok accounts through its official ads and our team's work. We do not sell followers, likes or artificial views, and we do not use automated accounts.") },
        { title: t("مسؤولية العميل", "Your responsibilities"), body: t("تؤكد أنك تملك المحتوى أو لديك إذن بالترويج له، وأنه لا يخالف القانون أو سياسات TikTok. قد ترفض TikTok الإعلان، وعندها نتواصل معك للتعديل أو الاسترداد.", "You confirm that you own the content or may promote it, and that it breaks neither the law nor TikTok's policies. TikTok may reject an ad; if so, we contact you to change it or refund you.") },
        { title: t("النتائج", "Results"), body: t("لا نضمن عدداً محدداً من المشاهدات أو المتابعين أو المبيعات.", "We do not guarantee any number of views, followers or sales.") },
        { title: t("الأسعار والتنفيذ", "Prices and delivery"), body: t("السعر المعتمد هو الظاهر في ملخص الطلب. يبدأ التنفيذ بعد تأكيد الدفع.", "The price that applies is the one in the order summary. Work starts after payment is confirmed.") },
      ]}
    />
  );
}
