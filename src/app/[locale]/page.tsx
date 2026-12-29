import Link from "next/link";
import { SearchBox } from "@/components/search-box";
import { ServiceCard } from "@/components/service-card";
import { Button } from "@/components/ui/button";
import { asLocale, href, translator } from "@/lib/i18n";
import { db } from "@/server/db";
import { env } from "@/server/env";

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  const services = await db.service.findMany({ where: { active: true, deletedAt: null }, orderBy: { sortOrder: "asc" }, take: 3 });

  const steps = [
    [t("ابحث عن حسابك", "Find your account"), t("اكتب اسم المستخدم لترى بطاقة الحساب الرسمية من TikTok.", "Enter the username to see the account's official TikTok card.")],
    [t("اختر المنشور والخدمة", "Pick a post and a service"), t("حدد الكمية والميزانية، ويظهر لك الإجمالي قبل الدفع.", "Set the quantity and budget; the total shows before you pay.")],
    [t("ادفع وتابع", "Pay and follow along"), t("نبدأ بعد تأكيد الدفع، وترى حالة الطلب وأرقام حملته في حسابك.", "We start once payment is confirmed, and your account shows the order's status and campaign numbers.")],
  ];
  const faq = [
    [t("هل تبيعون متابعين أو إعجابات؟", "Do you sell followers or likes?"), t("لا. TikTok تمنع بيع التفاعل، وقد تحذفه. نروّج لمنشورك بإعلانات رسمية تصل إلى أشخاص حقيقيين.", "No. TikTok bans selling engagement and may remove it. We promote your post with official ads that reach real people.")],
    [t("هل تضمنون عدد مشاهدات؟", "Do you guarantee a number of views?"), t("لا. النتيجة تعتمد على المحتوى والجمهور والمنافسة. ما نلتزم به هو صرف الميزانية المتفق عليها وإطلاعك على الأرقام.", "No. Results depend on the content, audience and competition. We commit to spending the agreed budget and showing you the numbers.")],
    [t("ما هو رمز الإعلان؟", "What is an ad code?"), t("رمز تنشئه من إعدادات الإعلان في منشورك داخل تطبيق TikTok، ويسمح لنا بالإعلان بالمنشور نفسه دون كلمة مرورك.", "A code you create in your post's ad settings in the TikTok app. It lets us advertise that post without your password.")],
  ];

  return (
    <>
      <section className="on-ink bg-ink text-white">
        <div className="rise mx-auto max-w-3xl px-4 pt-14 pb-16 sm:pt-20 sm:pb-20">
          <h1 className="text-3xl leading-snug font-bold sm:text-5xl sm:leading-tight">{t("روّج لمنشورك على TikTok بإعلانات رسمية", "Promote your TikTok post with official ads")}</h1>
          <p className="mt-4 max-w-xl text-lg leading-relaxed text-white/75">{t("ابدأ بالبحث عن حسابك، ثم اختر المنشور والميزانية.", "Start by finding your account, then choose a post and a budget.")}</p>
          <div className="mt-9"><SearchBox locale={locale} /></div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-20 px-4 pt-14">
        <section>
          <h2 className="text-2xl font-bold">{t("كيف تعمل الخدمة", "How it works")}</h2>
          <ol className="mt-6 grid gap-8 md:grid-cols-3">
            {steps.map(([title, body], i) => (
              <li key={i} className="border-t-2 border-ink pt-4">
                <h3 className="font-semibold"><span className="text-rose">{i + 1}.</span> {title}</h3>
                <p className="mt-2 leading-relaxed text-muted">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        {services.length > 0 && (
          <section>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-bold">{t("خدمات مختارة", "Featured services")}</h2>
              <Button asChild variant="outline" size="sm"><Link href={href(locale, "/services")}>{t("كل الخدمات", "All services")}</Link></Button>
            </div>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {services.map((s) => <ServiceCard key={s.id} service={s} locale={locale} currency={env().CURRENCY} />)}
            </div>
          </section>
        )}

        <section className="max-w-3xl">
          <h2 className="text-2xl font-bold">{t("أسئلة شائعة", "Common questions")}</h2>
          <div className="mt-4 divide-y border-y">
            {faq.map(([q, a]) => (
              <details key={q} className="py-4">
                <summary className="font-medium">{q}</summary>
                <p className="mt-2 leading-relaxed text-muted">{a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
