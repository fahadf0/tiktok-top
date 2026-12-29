import type { Metadata } from "next";
import { ServiceCard } from "@/components/service-card";
import { Empty } from "@/components/ui/card";
import { asLocale, translator } from "@/lib/i18n";
import { CATEGORY } from "@/lib/labels";
import { db } from "@/server/db";
import { env } from "@/server/env";

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: translator(asLocale((await params).locale))("الخدمات", "Services") };
}

export default async function Services({ params }: Props) {
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  const services = await db.service.findMany({ where: { active: true, deletedAt: null }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  const groups = Object.entries(CATEGORY)
    .map(([key, label]) => ({ key, label, items: services.filter((s) => s.category === key) }))
    .filter((g) => g.items.length > 0);
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-bold">{t("الخدمات", "Services")}</h1>
      <p className="mt-3 max-w-2xl leading-relaxed text-muted">
        {t("كل خدماتنا تعمل عبر إعلانات TikTok الرسمية أو عمل فريقنا. لا نبيع متابعين أو إعجابات أو مشاهدات مصطنعة.", "Everything here runs on official TikTok ads or our team's own work. We do not sell followers, likes or artificial views.")}
      </p>
      {groups.length === 0 && <div className="mt-8"><Empty>{t("لا توجد خدمات متاحة حالياً.", "No services are available right now.")}</Empty></div>}
      {groups.map((g) => (
        <section key={g.key} className="mt-10">
          <h2 className="text-xl font-semibold">{g.label[locale]}</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {g.items.map((s) => <ServiceCard key={s.id} service={s} locale={locale} currency={env().CURRENCY} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
