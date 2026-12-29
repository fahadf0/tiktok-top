import type { Metadata } from "next";
import { resetPassword } from "@/app/actions/account";
import { AuthPage } from "@/components/auth-page";
import { asLocale, href, translator } from "@/lib/i18n";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ token?: string }> };
export const metadata: Metadata = { referrer: "no-referrer", robots: { index: false } };

export default async function Reset({ params, searchParams }: Props) {
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  return (
    <AuthPage
      locale={locale}
      title={t("كلمة مرور جديدة", "Choose a new password")}
      submit={t("حفظ كلمة المرور", "Save password")}
      action={resetPassword}
      hidden={{ token: String((await searchParams).token ?? "") }}
      fields={[{ name: "password", label: t("كلمة المرور الجديدة", "New password"), type: "password", autoComplete: "new-password", minLength: 10, hint: t("10 أحرف على الأقل", "At least 10 characters") }]}
      links={[{ href: href(locale, "/forgot"), label: t("اطلب رابطاً جديداً", "Request a new link") }]}
    />
  );
}
