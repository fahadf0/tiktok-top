import type { Metadata } from "next";
import { AdminNav } from "@/components/admin-nav";
import { asLocale, href, translator } from "@/lib/i18n";
import { requireStaff } from "@/server/session";

export const metadata: Metadata = { robots: { index: false } };

export default async function AdminLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  const user = await requireStaff();
  const links = [
    ["/admin", t("الرئيسية", "Overview")],
    ["/admin/orders", t("الطلبات", "Orders")],
    ["/admin/customers", t("العملاء", "Customers")],
    ...(user.role === "ADMIN"
      ? [
          ["/admin/services", t("الخدمات", "Services")],
          ["/admin/api", t("التكامل وAPI", "API")],
          ["/admin/settings", t("الإعدادات", "Settings")],
        ]
      : []),
  ].map(([path, label]) => ({ href: href(locale, path!), label: label! }));
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 lg:grid lg:grid-cols-[12rem_1fr] lg:gap-8">
      <AdminNav links={links} label={t("لوحة التحكم", "Dashboard")} />
      <div className="mt-5 min-w-0 space-y-6 lg:mt-0">{children}</div>
    </div>
  );
}
