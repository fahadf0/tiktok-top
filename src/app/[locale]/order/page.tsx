import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { OrderForm } from "@/components/order-form";
import { Empty } from "@/components/ui/card";
import { asLocale, href, translator } from "@/lib/i18n";
import { parsePost, parseUsername } from "@/lib/tiktok-url";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { requireUser } from "@/server/session";

type Query = { service?: string; u?: string; post?: string };
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Query> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: translator(asLocale((await params).locale))("طلب جديد", "New order") };
}

export default async function OrderPage({ params, searchParams }: Props) {
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  const q = await searchParams;
  const query = new URLSearchParams(Object.entries(q).filter((e): e is [string, string] => typeof e[1] === "string"));
  await requireUser(locale, href(locale, `/order${query.size ? `?${query}` : ""}`));
  const services = await db.service.findMany({ where: { active: true, deletedAt: null }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  const post = parsePost(q.post ?? "");
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="mb-6 text-3xl font-bold">{t("طلب جديد", "New order")}</h1>
      {services.length === 0 ? (
        <Empty>{t("لا توجد خدمات متاحة حالياً.", "No services are available right now.")}</Empty>
      ) : (
        <OrderForm
          locale={locale}
          currency={env().CURRENCY}
          submissionKey={randomUUID()}
          initial={{
            service: services.find((s) => s.slug === q.service)?.slug ?? services[0]!.slug,
            username: post?.username ?? parseUsername(q.u ?? "") ?? "",
            post: post?.url ?? "",
          }}
          services={services.map((s) => ({
            slug: s.slug,
            name: t(s.nameAr, s.nameEn),
            unit: t(s.unitAr, s.unitEn),
            unitCost: 0, // Our cost never reaches the browser.
            unitPrice: s.unitPrice,
            minQuantity: s.minQuantity,
            maxQuantity: s.maxQuantity,
            usesBudget: s.usesBudget,
            minBudget: s.minBudget,
            maxBudget: s.maxBudget,
            budgetFeeBps: s.budgetFeeBps,
            requiresPost: s.requiresPost,
            requiresAdCode: s.requiresAdCode,
          }))}
        />
      )}
    </div>
  );
}
