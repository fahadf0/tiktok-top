import type { Metadata } from "next";
import { Legal } from "@/components/legal";
import { asLocale, translator } from "@/lib/i18n";

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: translator(asLocale((await params).locale))("سياسة الخصوصية", "Privacy policy") };
}

export default async function Page({ params }: Props) {
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  return (
    <Legal
      locale={locale}
      title={t("سياسة الخصوصية", "Privacy policy")}
      sections={[
        { title: t("ما نجمعه", "What we collect"), body: t("الاسم والبريد وكلمة المرور بصيغة مشفرة باتجاه واحد، وبيانات الطلبات، وعنوان الشبكة لحماية الحساب. لا نستلم بيانات بطاقتك، فهي تُدخل في صفحة بوابة الدفع.", "Your name, email, a one-way hash of your password, your orders, and your network address to protect the account. We never receive your card details; you enter them on the payment gateway's page.") },
        { title: t("بيانات TikTok", "TikTok data"), body: t("إذا ربطت حسابك نقرأ ملفك وإحصاءاته ومنشوراتك العامة لعرضها لك واختيار ما تروّج له. نحفظ رمز الوصول مشفراً، ونحذفه عند إلغاء الربط. بطاقات TikTok المضمنة تُحمّل من TikTok مباشرة وتخضع لسياستها.", "If you connect your account, we read your profile, its statistics and your public posts to show them to you and let you choose what to promote. The access token is stored encrypted and deleted when you disconnect. Embedded TikTok cards load directly from TikTok under its own policy.") },
        { title: t("المشاركة", "Sharing"), body: t("نشارك ما يلزم فقط مع بوابة الدفع لإتمام الدفع، ومع TikTok لتشغيل الإعلان. لا نبيع بياناتك.", "We share only what is needed with the payment gateway to take payment, and with TikTok to run the ad. We do not sell your data.") },
        { title: t("حقوقك", "Your rights"), body: t("يمكنك طلب نسخة من بياناتك أو تصحيحها أو حذفها بالتواصل مع الدعم. قد نحتفظ بسجلات المدفوعات للمدة التي يفرضها القانون.", "Contact support to get a copy of your data, correct it or delete it. We may keep payment records for as long as the law requires.") },
      ]}
    />
  );
}
