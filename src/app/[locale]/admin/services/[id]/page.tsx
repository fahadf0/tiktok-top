import { notFound } from "next/navigation";
import { ServiceForm } from "@/components/service-form";
import { asLocale, translator } from "@/lib/i18n";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { providerChoices } from "@/server/providers";
import { requireStaff } from "@/server/session";

export default async function EditService({ params }: { params: Promise<{ locale: string; id: string }> }) {
  await requireStaff("ADMIN");
  const p = await params;
  const locale = asLocale(p.locale);
  const t = translator(locale);
  const service = p.id === "new" ? null : await db.service.findFirst({ where: { id: p.id, deletedAt: null } });
  if (p.id !== "new" && !service) notFound();
  return (
    <>
      <h1 className="text-2xl font-bold">{service ? t("تعديل الخدمة", "Edit service") : t("إضافة خدمة", "Add service")}</h1>
      <ServiceForm locale={locale} currency={env().CURRENCY} service={service} providers={providerChoices().map((x) => ({ id: x.id, name: t(x.nameAr, x.nameEn) }))} />
    </>
  );
}
