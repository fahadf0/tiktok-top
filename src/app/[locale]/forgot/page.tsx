import type { Metadata } from "next";
import { forgotPassword } from "@/app/actions/account";
import { AuthPage } from "@/components/auth-page";
import { asLocale, href, translator } from "@/lib/i18n";

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: translator(asLocale((await params).locale))("استعادة كلمة المرور", "Reset password") };
}

export default async function Forgot({ params }: Props) {
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  return (
    <AuthPage
      locale={locale}
      title={t("استعادة كلمة المرور", "Reset your password")}
      submit={t("أرسل الرابط", "Send link")}
      action={forgotPassword}
      fields={[{ name: "email", label: t("البريد الإلكتروني", "Email"), type: "email", autoComplete: "email" }]}
      links={[{ href: href(locale, "/login"), label: t("العودة لتسجيل الدخول", "Back to sign in") }]}
    />
  );
}
